export type JobStatus =
  | "queued"
  | "extracting"
  | "downloading"
  | "transcoding"
  | "completed"
  | "failed"
  | "cancelled"
  | "expired";

export type CreateJobRequest = {
  url: string;
};

export type CreateJobResponse = {
  jobId: string;
  status: JobStatus;
};

export type JobStatusResponse = {
  jobId: string;
  status: JobStatus;
  progress: number;
  title?: string;
  fileName?: string;
  fileSizeBytes?: number;
  error?: string;
  downloadUrl?: string;
  createdAt: string;
  updatedAt: string;
};

export type JobRecord = {
  jobId: string;
  url: string;
  status: JobStatus;
  progress: number;
  title?: string;
  outputFilename?: string;
  outputPath?: string;
  fileSizeBytes?: number;
  errorMessage?: string;
  cancelRequested?: boolean;
  createdAt: string;
  updatedAt: string;
  expiresAt?: string;
};

export type JobPayload = {
  jobId: string;
  url: string;
};

