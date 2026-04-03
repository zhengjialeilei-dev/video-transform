import fs from "node:fs/promises";

import { JOB_FILE_TTL_SECONDS } from "@/lib/jobs/config";
import { getRedis } from "@/lib/jobs/redis";
import type { JobRecord, JobStatus, JobStatusResponse } from "@/lib/jobs/types";

function jobKey(jobId: string) {
  return `video-job:${jobId}`;
}

function parseNumber(value?: string) {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function mapRecord(record: Record<string, string> | null): JobRecord | null {
  if (!record || !record.jobId) return null;

  return {
    jobId: record.jobId,
    url: record.url,
    status: (record.status as JobStatus) || "queued",
    progress: parseNumber(record.progress) ?? 0,
    title: record.title || undefined,
    outputFilename: record.outputFilename || undefined,
    outputPath: record.outputPath || undefined,
    fileSizeBytes: parseNumber(record.fileSizeBytes),
    errorMessage: record.errorMessage || undefined,
    cancelRequested: record.cancelRequested === "true",
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    expiresAt: record.expiresAt || undefined,
  };
}

export async function createJobRecord(input: {
  jobId: string;
  url: string;
  status?: JobStatus;
}) {
  const redis = getRedis();
  const now = new Date().toISOString();

  await redis.hset(jobKey(input.jobId), {
    jobId: input.jobId,
    url: input.url,
    status: input.status || "queued",
    progress: "0",
    createdAt: now,
    updatedAt: now,
    cancelRequested: "false",
  });
}

export async function getJobRecord(jobId: string) {
  const redis = getRedis();
  const data = await redis.hgetall(jobKey(jobId));
  return mapRecord(Object.keys(data).length ? data : null);
}

export async function updateJobRecord(
  jobId: string,
  patch: Partial<JobRecord> & { status?: JobStatus }
) {
  const redis = getRedis();
  const payload: Record<string, string> = {
    updatedAt: new Date().toISOString(),
  };

  if (patch.status) payload.status = patch.status;
  if (typeof patch.progress === "number") payload.progress = String(patch.progress);
  if (typeof patch.title === "string") payload.title = patch.title;
  if (typeof patch.outputFilename === "string") {
    payload.outputFilename = patch.outputFilename;
  }
  if (typeof patch.outputPath === "string") payload.outputPath = patch.outputPath;
  if (typeof patch.fileSizeBytes === "number") {
    payload.fileSizeBytes = String(patch.fileSizeBytes);
  }
  if (typeof patch.errorMessage === "string") {
    payload.errorMessage = patch.errorMessage;
  }
  if (typeof patch.cancelRequested === "boolean") {
    payload.cancelRequested = String(patch.cancelRequested);
  }
  if (typeof patch.expiresAt === "string") payload.expiresAt = patch.expiresAt;

  await redis.hset(jobKey(jobId), payload);
}

export async function completeJobRecord(input: {
  jobId: string;
  title?: string;
  outputFilename: string;
  outputPath: string;
  fileSizeBytes?: number;
}) {
  const expiresAt = new Date(
    Date.now() + JOB_FILE_TTL_SECONDS * 1000
  ).toISOString();

  await updateJobRecord(input.jobId, {
    status: "completed",
    progress: 100,
    title: input.title,
    outputFilename: input.outputFilename,
    outputPath: input.outputPath,
    fileSizeBytes: input.fileSizeBytes,
    expiresAt,
  });
}

export async function failJobRecord(jobId: string, errorMessage: string) {
  await updateJobRecord(jobId, {
    status: "failed",
    errorMessage,
    outputPath: "",
    outputFilename: "",
  });
}

export async function cancelJobRecord(jobId: string) {
  await updateJobRecord(jobId, {
    status: "cancelled",
    cancelRequested: true,
  });
}

export async function markCancelRequested(jobId: string) {
  await updateJobRecord(jobId, { cancelRequested: true });
}

export async function expireJobRecord(jobId: string) {
  await updateJobRecord(jobId, {
    status: "expired",
    outputPath: "",
    expiresAt: new Date().toISOString(),
  });
}

export async function listExpiredJobIds(nowIso: string) {
  const redis = getRedis();
  const stream = redis.scanStream({
    match: "video-job:*",
    count: 100,
  });
  const expiredIds: string[] = [];

  for await (const keys of stream) {
    for (const key of keys as string[]) {
      const [status, expiresAt, jobId] = await redis.hmget(
        key,
        "status",
        "expiresAt",
        "jobId"
      );

      if (
        jobId &&
        status === "completed" &&
        expiresAt &&
        new Date(expiresAt).getTime() <= new Date(nowIso).getTime()
      ) {
        expiredIds.push(jobId);
      }
    }
  }

  return expiredIds;
}

export async function deleteJobOutputIfPresent(job: JobRecord | null) {
  if (!job?.outputPath) return;

  try {
    await fs.unlink(job.outputPath);
  } catch {
    // Ignore missing files during cleanup.
  }
}

export function toJobStatusResponse(record: JobRecord): JobStatusResponse {
  return {
    jobId: record.jobId,
    status: record.status,
    progress: record.progress,
    title: record.title,
    fileName: record.outputFilename,
    fileSizeBytes: record.fileSizeBytes,
    error: record.errorMessage,
    downloadUrl:
      record.status === "completed" && record.outputPath
        ? `/api/jobs/${record.jobId}/download`
        : undefined,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

