import { NextResponse } from "next/server";

import { getJobQueue } from "@/lib/jobs/queue";
import { cancelJobRecord, getJobRecord, markCancelRequested } from "@/lib/jobs/store";

export const runtime = "nodejs";

export async function POST(
  _req: Request,
  context: { params: Promise<{ jobId: string }> }
) {
  const { jobId } = await context.params;
  const record = await getJobRecord(jobId);

  if (!record) {
    return NextResponse.json({ error: "任务不存在。" }, { status: 404 });
  }

  if (["completed", "failed", "expired", "cancelled"].includes(record.status)) {
    return NextResponse.json({
      jobId,
      status: record.status,
    });
  }

  const queue = getJobQueue();
  const job = await queue.getJob(jobId);

  if (job) {
    const state = await job.getState();

    if (state === "waiting" || state === "delayed") {
      await job.remove();
      await cancelJobRecord(jobId);
      return NextResponse.json({ jobId, status: "cancelled" });
    }
  }

  await markCancelRequested(jobId);
  return NextResponse.json({ jobId, status: "cancelled" });
}

