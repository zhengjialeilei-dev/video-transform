import fs from "node:fs/promises";

import { NextResponse } from "next/server";

import { expireJobRecord, getJobRecord, toJobStatusResponse } from "@/lib/jobs/store";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  context: { params: Promise<{ jobId: string }> }
) {
  const { jobId } = await context.params;
  const record = await getJobRecord(jobId);

  if (!record) {
    return NextResponse.json({ error: "任务不存在。" }, { status: 404 });
  }

  if (record.status === "completed" && record.outputPath) {
    try {
      await fs.access(record.outputPath);
    } catch {
      await expireJobRecord(record.jobId);
      const refreshed = await getJobRecord(record.jobId);
      if (refreshed) {
        return NextResponse.json(toJobStatusResponse(refreshed));
      }
    }
  }

  return NextResponse.json(toJobStatusResponse(record));
}

