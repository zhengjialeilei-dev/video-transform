import path from "node:path";

function readNumber(name: string, fallback: number) {
  const raw = process.env[name];
  if (!raw) return fallback;

  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const JOB_QUEUE_NAME = "video-download-jobs";
export const REDIS_URL = process.env.REDIS_URL || "redis://127.0.0.1:6379";
export const DOWNLOAD_TMP_DIR =
  process.env.DOWNLOAD_TMP_DIR || path.join(process.cwd(), ".downloads");

export const JOB_FILE_TTL_SECONDS = readNumber("JOB_FILE_TTL_SECONDS", 900);
export const JOB_TIMEOUT_SECONDS = readNumber("JOB_TIMEOUT_SECONDS", 900);
export const RATE_LIMIT_WINDOW_SECONDS = readNumber(
  "RATE_LIMIT_WINDOW_SECONDS",
  60
);
export const RATE_LIMIT_MAX_REQUESTS = readNumber(
  "RATE_LIMIT_MAX_REQUESTS",
  8
);
export const MAX_FILE_SIZE_MB = readNumber("MAX_FILE_SIZE_MB", 250);
export const WORKER_CONCURRENCY = readNumber("WORKER_CONCURRENCY", 1);
export const CLEANUP_INTERVAL_MS = readNumber("CLEANUP_INTERVAL_MS", 60000);

export const YT_DLP_BIN = process.env.YT_DLP_BIN || "yt-dlp";
export const FFMPEG_BIN = process.env.FFMPEG_BIN || "ffmpeg";
export const WORKER_HEARTBEAT_KEY = "video-job:worker-heartbeat";
