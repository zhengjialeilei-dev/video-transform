import { RATE_LIMIT_MAX_REQUESTS, RATE_LIMIT_WINDOW_SECONDS } from "@/lib/jobs/config";
import { getRedis } from "@/lib/jobs/redis";

export async function enforceIpRateLimit(ip: string) {
  const redis = getRedis();
  const key = `video-job:ratelimit:${ip}`;
  const current = await redis.incr(key);

  if (current === 1) {
    await redis.expire(key, RATE_LIMIT_WINDOW_SECONDS);
  }

  if (current > RATE_LIMIT_MAX_REQUESTS) {
    throw new Error("请求过于频繁，请稍后再试。");
  }
}

