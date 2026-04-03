import IORedis from "ioredis";

import { REDIS_URL } from "@/lib/jobs/config";

declare global {
  var __videoDownloadRedis__: IORedis | undefined;
  var __videoDownloadBullRedis__: IORedis | undefined;
}

export function getRedis() {
  if (!globalThis.__videoDownloadRedis__) {
    globalThis.__videoDownloadRedis__ = new IORedis(REDIS_URL, {
      maxRetriesPerRequest: 1,
      connectTimeout: 1000,
    });
  }

  return globalThis.__videoDownloadRedis__;
}

export function getBullRedis() {
  if (!globalThis.__videoDownloadBullRedis__) {
    globalThis.__videoDownloadBullRedis__ = new IORedis(REDIS_URL, {
      maxRetriesPerRequest: null,
      connectTimeout: 1000,
    });
  }

  return globalThis.__videoDownloadBullRedis__;
}
