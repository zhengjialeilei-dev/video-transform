import { Queue } from "bullmq";

import { JOB_QUEUE_NAME } from "@/lib/jobs/config";
import { getBullRedis } from "@/lib/jobs/redis";
import type { JobPayload } from "@/lib/jobs/types";

declare global {
  var __videoDownloadQueue__: Queue | undefined;
}

export function getJobQueue() {
  if (!globalThis.__videoDownloadQueue__) {
    globalThis.__videoDownloadQueue__ = new Queue<JobPayload, void, string>(
      JOB_QUEUE_NAME,
      {
        connection: getBullRedis(),
        defaultJobOptions: {
          attempts: 1,
          removeOnComplete: 100,
          removeOnFail: 100,
        },
      }
    );
  }

  return globalThis.__videoDownloadQueue__ as Queue<JobPayload, void, string>;
}
