const fs = require("node:fs");
const fsPromises = require("node:fs/promises");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");

const { Worker } = require("bullmq");
const IORedis = require("ioredis");

const REDIS_URL = process.env.REDIS_URL || "redis://127.0.0.1:6379";
const JOB_QUEUE_NAME = "video-download-jobs";
const WORKER_HEARTBEAT_KEY = "video-job:worker-heartbeat";
const DOWNLOAD_TMP_DIR =
  process.env.DOWNLOAD_TMP_DIR || path.join(process.cwd(), ".downloads");
const JOB_FILE_TTL_SECONDS = Number(process.env.JOB_FILE_TTL_SECONDS || 900);
const JOB_TIMEOUT_SECONDS = Number(process.env.JOB_TIMEOUT_SECONDS || 900);
const MAX_FILE_SIZE_MB = Number(process.env.MAX_FILE_SIZE_MB || 250);
const CLEANUP_INTERVAL_MS = Number(process.env.CLEANUP_INTERVAL_MS || 60000);
const WORKER_CONCURRENCY = Number(process.env.WORKER_CONCURRENCY || 1);
const YT_DLP_BIN = process.env.YT_DLP_BIN || "yt-dlp";
const FFMPEG_BIN = process.env.FFMPEG_BIN || "ffmpeg";

const redis = new IORedis(REDIS_URL, { maxRetriesPerRequest: null });
const activeProcesses = new Map();

function jobKey(jobId) {
  return `video-job:${jobId}`;
}

function nowIso() {
  return new Date().toISOString();
}

function resolveBinaryPath(command) {
  const result = spawnSync("which", [command], {
    encoding: "utf8",
  });

  if (result.status === 0) {
    const resolved = result.stdout.trim();
    if (resolved) return resolved;
  }

  return command;
}

function sanitizeFileName(value) {
  return value
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
}

async function updateJobRecord(jobId, patch) {
  const payload = { updatedAt: nowIso() };

  if (patch.status) payload.status = patch.status;
  if (typeof patch.progress === "number") payload.progress = String(patch.progress);
  if (typeof patch.title === "string") payload.title = patch.title;
  if (typeof patch.outputFilename === "string") {
    payload.outputFilename = patch.outputFilename;
  }
  if (typeof patch.outputPath === "string") payload.outputPath = patch.outputPath;
  if (typeof patch.fileSizeBytes === "number") {
    payload.fileSizeBytes = String(patch.fileSizeBytes);
  }
  if (typeof patch.errorMessage === "string") {
    payload.errorMessage = patch.errorMessage;
  }
  if (typeof patch.cancelRequested === "boolean") {
    payload.cancelRequested = String(patch.cancelRequested);
  }
  if (typeof patch.expiresAt === "string") payload.expiresAt = patch.expiresAt;

  await redis.hset(jobKey(jobId), payload);
}

async function getJobRecord(jobId) {
  const data = await redis.hgetall(jobKey(jobId));
  if (!data.jobId) return null;
  return data;
}

async function isCancelRequested(jobId) {
  const value = await redis.hget(jobKey(jobId), "cancelRequested");
  return value === "true";
}

async function runCommand(jobId, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(YT_DLP_BIN, args, {
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
      ...options,
    });

    const timeoutId = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("任务处理超时，请稍后重试。"));
    }, JOB_TIMEOUT_SECONDS * 1000);

    activeProcesses.set(jobId, child);

    let stdout = "";
    let stderr = "";

    const cancelChecker = setInterval(async () => {
      if (await isCancelRequested(jobId)) {
        child.kill("SIGTERM");
      }
    }, 1000);

    child.stdout.on("data", (chunk) => {
      const text = chunk.toString();
      stdout += text;
      if (options.onStdout) options.onStdout(text);
    });

    child.stderr.on("data", (chunk) => {
      const text = chunk.toString();
      stderr += text;
      if (options.onStderr) options.onStderr(text);
    });

    child.on("error", (error) => {
      clearInterval(cancelChecker);
      clearTimeout(timeoutId);
      activeProcesses.delete(jobId);
      reject(error);
    });

    child.on("close", async (code, signal) => {
      clearInterval(cancelChecker);
      clearTimeout(timeoutId);
      activeProcesses.delete(jobId);

      if (await isCancelRequested(jobId)) {
        reject(new Error("任务已取消。"));
        return;
      }

      if (code === 0) {
        resolve({ stdout, stderr });
        return;
      }

      reject(
        new Error(
          stderr.trim() ||
            stdout.trim() ||
            `yt-dlp 执行失败，退出码 ${code || signal || "unknown"}`
        )
      );
    });
  });
}

async function inspectVideo(jobId, url) {
  await updateJobRecord(jobId, { status: "extracting", progress: 5 });
  const { stdout } = await runCommand(jobId, [
    url,
    "--dump-json",
    "--no-playlist",
    "--no-warnings",
  ]);

  const line = stdout
    .trim()
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean)
    .pop();

  if (!line) {
    throw new Error("无法解析视频信息。");
  }

  return JSON.parse(line);
}

async function processDownload(job) {
  const { jobId, url } = job.data;
  fs.mkdirSync(DOWNLOAD_TMP_DIR, { recursive: true });

  const metadata = await inspectVideo(jobId, url);
  const title = typeof metadata.title === "string" ? metadata.title : "video";
  const fileSize = Number(metadata.filesize || metadata.filesize_approx || 0);
  const maxBytes = MAX_FILE_SIZE_MB * 1024 * 1024;

  await updateJobRecord(jobId, {
    title,
    progress: 10,
  });

  if (fileSize > maxBytes) {
    throw new Error(`文件过大，超过 ${MAX_FILE_SIZE_MB} MB 限制。`);
  }

  const baseName = `${sanitizeFileName(title) || "video"}-${jobId.slice(0, 8)}`;
  const outputTemplate = path.join(DOWNLOAD_TMP_DIR, `${baseName}.%(ext)s`);
  const finalPath = path.join(DOWNLOAD_TMP_DIR, `${baseName}.mp4`);
  const ffmpegLocation = resolveBinaryPath(FFMPEG_BIN);

  try {
    await updateJobRecord(jobId, { status: "downloading", progress: 15 });

    let lastProgress = 15;

    await runCommand(jobId, [
      url,
      "--no-playlist",
      "--newline",
      "--progress",
      "--format",
      "bv*+ba/b",
      "--recode-video",
      "mp4",
      "--ffmpeg-location",
      ffmpegLocation,
      "--max-filesize",
      `${MAX_FILE_SIZE_MB}M`,
      "--output",
      outputTemplate,
    ], {
      onStdout: async (text) => {
        const lines = text.split("\n");
        for (const line of lines) {
          const trimmed = line.trim();
          const percentMatch = trimmed.match(/(\d{1,3}(?:\.\d+)?)%/);
          if (percentMatch) {
            const nextValue = Math.min(
              95,
              Math.max(15, Math.round(Number(percentMatch[1])))
            );
            if (nextValue !== lastProgress) {
              lastProgress = nextValue;
              await updateJobRecord(jobId, {
                status: "downloading",
                progress: nextValue,
              });
            }
          }

          if (
            trimmed.includes("[VideoConvertor]") ||
            trimmed.includes("Invoking ffmpeg")
          ) {
            await updateJobRecord(jobId, {
              status: "transcoding",
              progress: Math.max(lastProgress, 96),
            });
          }
        }
      },
      onStderr: async (text) => {
        if (text.includes("ffmpeg")) {
          await updateJobRecord(jobId, {
            status: "transcoding",
            progress: Math.max(lastProgress, 96),
          });
        }
      },
    });

    const stat = await fsPromises.stat(finalPath);
    const expiresAt = new Date(
      Date.now() + JOB_FILE_TTL_SECONDS * 1000
    ).toISOString();

    await updateJobRecord(jobId, {
      status: "completed",
      progress: 100,
      title,
      outputFilename: `${baseName}.mp4`,
      outputPath: finalPath,
      fileSizeBytes: stat.size,
      expiresAt,
      errorMessage: "",
    });
  } catch (error) {
    const files = await fsPromises.readdir(DOWNLOAD_TMP_DIR).catch(() => []);
    await Promise.all(
      files
        .filter((file) => file.startsWith(baseName))
        .map((file) =>
          fsPromises.unlink(path.join(DOWNLOAD_TMP_DIR, file)).catch(() => {})
        )
    );
    throw error;
  }
}

async function cleanupExpiredJobs() {
  const stream = redis.scanStream({
    match: "video-job:*",
    count: 100,
  });
  const now = Date.now();

  for await (const keys of stream) {
    for (const key of keys) {
      if (key === WORKER_HEARTBEAT_KEY) {
        continue;
      }

      const [jobId, status, expiresAt, outputPath] = await redis.hmget(
        key,
        "jobId",
        "status",
        "expiresAt",
        "outputPath"
      );

      if (
        jobId &&
        status === "completed" &&
        expiresAt &&
        new Date(expiresAt).getTime() <= now
      ) {
        if (outputPath) {
          try {
            await fsPromises.unlink(outputPath);
          } catch {}
        }

        await updateJobRecord(jobId, {
          status: "expired",
          outputPath: "",
        });
      }
    }
  }
}

const worker = new Worker(
  JOB_QUEUE_NAME,
  async (job) => {
    const { jobId } = job.data;

    try {
      await processDownload(job);
    } catch (error) {
      if (await isCancelRequested(jobId)) {
        await updateJobRecord(jobId, {
          status: "cancelled",
          errorMessage: "任务已取消。",
          outputPath: "",
        });
        return;
      }

      await updateJobRecord(jobId, {
        status: "failed",
        errorMessage:
          error instanceof Error ? error.message : "任务执行失败，请稍后重试。",
        outputPath: "",
      });

      throw error;
    }
  },
  {
    connection: redis,
    concurrency: WORKER_CONCURRENCY,
  }
);

setInterval(() => {
  redis
    .set(WORKER_HEARTBEAT_KEY, String(Date.now()), "EX", 15)
    .catch((error) => {
      console.error("[worker] heartbeat failed", error.message);
    });
}, 5000);

worker.on("completed", (job) => {
  console.log(`[worker] completed ${job.id}`);
});

worker.on("failed", (job, error) => {
  console.error(`[worker] failed ${job?.id}`, error.message);
});

setInterval(() => {
  cleanupExpiredJobs().catch((error) => {
    console.error("[worker] cleanup failed", error);
  });
}, CLEANUP_INTERVAL_MS);

console.log("[worker] started");
