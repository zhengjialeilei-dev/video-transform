import fs from "node:fs";

import { DOWNLOAD_TMP_DIR } from "@/lib/jobs/config";

export function ensureDownloadDir() {
  fs.mkdirSync(DOWNLOAD_TMP_DIR, { recursive: true });
  return DOWNLOAD_TMP_DIR;
}

