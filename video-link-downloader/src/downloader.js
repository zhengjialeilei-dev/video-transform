const fs = require("node:fs");
const https = require("node:https");
const path = require("node:path");
const os = require("node:os");
const { spawnSync } = require("node:child_process");

const ffmpegStaticPath = require("ffmpeg-static");
const YTDlpWrap = require("yt-dlp-wrap").default;

const PROJECT_ROOT = path.resolve(__dirname, "..");
const BIN_DIR = path.join(PROJECT_ROOT, "bin");
const DOWNLOADS_DIR = path.join(PROJECT_ROOT, "downloads");
const YT_DLP_BINARY = path.join(
  BIN_DIR,
  process.platform === "win32" ? "yt-dlp.exe" : "yt-dlp"
);

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

async function ensureYtDlpBinary() {
  const systemBinary = findBinaryInPath("yt-dlp");
  if (systemBinary && (await canRunBinary(systemBinary))) {
    return systemBinary;
  }

  ensureDir(BIN_DIR);

  if (fs.existsSync(YT_DLP_BINARY) && (await canRunBinary(YT_DLP_BINARY))) {
    return YT_DLP_BINARY;
  }

  process.stdout.write("正在下载原生 yt-dlp 二进制...\n");
  await downloadNativeYtDlpBinary(YT_DLP_BINARY);

  if (process.platform !== "win32") {
    fs.chmodSync(YT_DLP_BINARY, 0o755);
  }

  if (!(await canRunBinary(YT_DLP_BINARY))) {
    throw new Error("yt-dlp 已下载，但无法在当前环境执行。");
  }

  return YT_DLP_BINARY;
}

function findBinaryInPath(command) {
  const result = spawnSync("which", [command], {
    encoding: "utf8",
  });

  if (result.status === 0) {
    const resolved = result.stdout.trim();
    return resolved || null;
  }

  return null;
}

function getYtDlpAssetName() {
  if (process.platform === "darwin") {
    return "yt-dlp_macos";
  }

  if (process.platform === "linux") {
    return os.arch() === "arm64" ? "yt-dlp_linux_aarch64" : "yt-dlp_linux";
  }

  if (process.platform === "win32") {
    if (os.arch() === "arm64") {
      return "yt-dlp_arm64.exe";
    }

    return "yt-dlp.exe";
  }

  return "yt-dlp";
}

function downloadFile(url, destination) {
  return new Promise((resolve, reject) => {
    const request = https.get(
      url,
      {
        headers: {
          "user-agent": "video-link-downloader",
        },
      },
      (response) => {
        if (
          response.statusCode &&
          response.statusCode >= 300 &&
          response.statusCode < 400 &&
          response.headers.location
        ) {
          response.resume();
          downloadFile(response.headers.location, destination)
            .then(resolve)
            .catch(reject);
          return;
        }

        if (response.statusCode !== 200) {
          response.resume();
          reject(
            new Error(`下载 yt-dlp 失败，HTTP 状态码: ${response.statusCode}`)
          );
          return;
        }

        const writer = fs.createWriteStream(destination);
        response.pipe(writer);

        writer.on("finish", () => {
          writer.close(resolve);
        });

        writer.on("error", (error) => {
          writer.close(() => reject(error));
        });
      }
    );

    request.on("error", reject);
  });
}

async function downloadNativeYtDlpBinary(destination) {
  const releaseInfo = await YTDlpWrap.getGithubReleases(1, 1);
  const version = releaseInfo?.[0]?.tag_name;

  if (!version) {
    throw new Error("无法获取 yt-dlp 最新版本信息。");
  }

  const assetName = getYtDlpAssetName();
  const url = `https://github.com/yt-dlp/yt-dlp/releases/download/${version}/${assetName}`;

  await downloadFile(url, destination);
}

async function canRunBinary(binaryPath) {
  try {
    const ytDlp = new YTDlpWrap(binaryPath);
    await ytDlp.getVersion();
    return true;
  } catch {
    return false;
  }
}

function sanitizeFileName(value) {
  return value
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
}

function formatProgress(progress) {
  const parts = [];

  if (progress.percent != null) {
    parts.push(`${progress.percent.toFixed(1)}%`);
  }

  if (progress.totalSize) {
    parts.push(progress.totalSize);
  }

  if (progress.currentSpeed) {
    parts.push(progress.currentSpeed);
  }

  if (progress.eta) {
    parts.push(`ETA ${progress.eta}`);
  }

  return parts.join(" | ");
}

function parseCliArgs(argv) {
  const args = {
    url: "",
    outputDir: DOWNLOADS_DIR,
    fileName: "",
  };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];

    if (!token.startsWith("--") && !args.url) {
      args.url = token;
      continue;
    }

    if (token === "--help" || token === "-h") {
      args.help = true;
      continue;
    }

    if (token === "--output-dir" || token === "-o") {
      args.outputDir = argv[index + 1] || args.outputDir;
      index += 1;
      continue;
    }

    if (token === "--name" || token === "-n") {
      args.fileName = argv[index + 1] || "";
      index += 1;
      continue;
    }
  }

  return args;
}

function createOutputTemplate(outputDir, fileName) {
  const baseName = fileName
    ? sanitizeFileName(fileName)
    : "%(title).180B [%(id)s]";

  return path.join(outputDir, `${baseName}.%(ext)s`);
}

async function inspectVideo(url, ytDlpBinary) {
  const ytDlp = new YTDlpWrap(ytDlpBinary);
  return ytDlp.getVideoInfo([url, "--no-playlist"]);
}

async function downloadVideo({ url, outputDir, fileName }) {
  ensureDir(outputDir);

  const ffmpegPath = findBinaryInPath("ffmpeg") || ffmpegStaticPath;

  if (!ffmpegPath) {
    throw new Error(
      "未找到 ffmpeg，可安装系统 ffmpeg，或执行 npm install 以使用 ffmpeg-static。"
    );
  }

  const ytDlpBinary = await ensureYtDlpBinary();
  const ytDlp = new YTDlpWrap(ytDlpBinary);
  const metadata = await inspectVideo(url, ytDlpBinary);

  process.stdout.write(`标题: ${metadata.title || "未知标题"}\n`);
  process.stdout.write(`来源: ${metadata.extractor || "未知平台"}\n`);

  const outputTemplate = createOutputTemplate(outputDir, fileName);

  const args = [
    url,
    "--no-playlist",
    "--ffmpeg-location",
    ffmpegPath,
    "--format",
    "bv*+ba/b",
    "--recode-video",
    "mp4",
    "--output",
    outputTemplate,
    "--newline",
    "--progress",
  ];

  return new Promise((resolve, reject) => {
    let lastProgressLine = "";
    let finalPath = "";

    ytDlp
      .exec(args)
      .on("progress", (progress) => {
        const line = formatProgress(progress);
        if (line && line !== lastProgressLine) {
          lastProgressLine = line;
          process.stdout.write(`下载进度: ${line}\n`);
        }
      })
      .on("ytDlpEvent", (eventType, eventData) => {
        if (eventType === "download" && eventData.startsWith("Destination:")) {
          finalPath = eventData.replace("Destination:", "").trim();
          process.stdout.write(`输出文件: ${finalPath}\n`);
        }

        if (eventType === "download" && eventData.startsWith("100%")) {
          process.stdout.write(`${eventData}\n`);
        }
      })
      .on("error", (error) => {
        reject(error);
      })
      .on("close", (code) => {
        if (code === 0) {
          resolve({
            title: metadata.title || "",
            extractor: metadata.extractor || "",
            outputPath: finalPath || outputDir,
          });
          return;
        }

        reject(new Error(`yt-dlp 退出码异常: ${code}`));
      });
  });
}

module.exports = {
  DOWNLOADS_DIR,
  downloadVideo,
  parseCliArgs,
};
