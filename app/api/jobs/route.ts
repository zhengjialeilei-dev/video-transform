import crypto from "node:crypto";

import { NextResponse } from "next/server";

import { getRequestIp } from "@/lib/jobs/request";
import { getJobQueue } from "@/lib/jobs/queue";
import { enforceIpRateLimit } from "@/lib/jobs/rate-limit";
import { assertRuntimeReadyForNewJob } from "@/lib/jobs/runtime";
import { createJobRecord } from "@/lib/jobs/store";
import type { CreateJobRequest, CreateJobResponse } from "@/lib/jobs/types";
import { isValidPublicHttpUrl, normalizeInputUrl } from "@/lib/jobs/url";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Partial<CreateJobRequest>;
    const url = normalizeInputUrl(body.url || "");

    if (!url) {
      return NextResponse.json({ error: "请先输入视频链接。" }, { status: 400 });
    }

    if (!isValidPublicHttpUrl(url)) {
      return NextResponse.json(
        { error: "仅支持 http 或 https 的公开链接。" },
        { status: 400 }
      );
    }

    const ip = await getRequestIp();
    await assertRuntimeReadyForNewJob();
    await enforceIpRateLimit(ip);

    const jobId = crypto.randomUUID();
    await createJobRecord({ jobId, url, status: "queued" });

    const queue = getJobQueue();
    await queue.add(
      "download",
      { jobId, url },
      {
        jobId,
      }
    );

    const response: CreateJobResponse = {
      jobId,
      status: "queued",
    };

    return NextResponse.json(response, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "任务创建失败，请稍后重试。";
    const status = message.includes("频繁") ? 429 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
