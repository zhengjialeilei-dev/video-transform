import { spawnSync } from "node:child_process";

import {
  FFMPEG_BIN,
  WORKER_HEARTBEAT_KEY,
  YT_DLP_BIN,
} from "@/lib/jobs/config";
import { getRedis } from "@/lib/jobs/redis";

function hasBinary(command: string) {
  const result = spawnSync("which", [command], {
    encoding: "utf8",
  });

  return result.status === 0 && Boolean(result.stdout.trim());
}

function isRedisError(error: unknown) {
  if (!(error instanceof Error)) return false;

  return (
    error.message.includes("max retries per request") ||
    error.message.includes("ECONNREFUSED") ||
    error.message.includes("Connection is closed") ||
    error.message.includes("connect ECONNREFUSED")
  );
}

export async function assertRuntimeReadyForNewJob() {
  if (!hasBinary(YT_DLP_BIN)) {
    throw new Error(
      `本地缺少 yt-dlp。请先执行: brew install yt-dlp`
    );
  }

  if (!hasBinary(FFMPEG_BIN)) {
    throw new Error(
      `本地缺少 ffmpeg。请先执行: brew install ffmpeg`
    );
  }

  try {
    const redis = getRedis();
    await redis.ping();

    const workerHeartbeat = await redis.get(WORKER_HEARTBEAT_KEY);
    if (!workerHeartbeat) {
      throw new Error(
        "worker 未运行。请另开一个终端执行: npm run worker"
      );
    }
  } catch (error) {
    if (isRedisError(error)) {
      throw new Error(
        "Redis 未连接。请先安装并启动 Redis，例如执行: brew install redis && brew services start redis"
      );
    }

    throw error;
  }
}
