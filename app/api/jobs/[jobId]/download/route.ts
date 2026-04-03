import fs from "node:fs";
import { Readable } from "node:stream";

import { NextResponse } from "next/server";

import { deleteJobOutputIfPresent, expireJobRecord, getJobRecord } from "@/lib/jobs/store";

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

  if (record.status !== "completed" || !record.outputPath || !record.outputFilename) {
    return NextResponse.json({ error: "文件不可下载或已失效。" }, { status: 410 });
  }

  try {
    await fs.promises.access(record.outputPath);
  } catch {
    await expireJobRecord(jobId);
    return NextResponse.json({ error: "文件已过期，请重新发起任务。" }, { status: 410 });
  }

  const nodeStream = fs.createReadStream(record.outputPath);
  nodeStream.on("close", async () => {
    await deleteJobOutputIfPresent(record);
    await expireJobRecord(jobId);
  });

  return new Response(Readable.toWeb(nodeStream) as ReadableStream, {
    headers: {
      "Content-Type": "video/mp4",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(
        record.outputFilename
      )}`,
      "Cache-Control": "no-store",
    },
  });
}
