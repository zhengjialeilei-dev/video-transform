import { Suspense } from "react";

import { VideoDownloaderApp } from "@/components/video-downloader-app";

export default function Home() {
  return (
    <Suspense>
      <VideoDownloaderApp />
    </Suspense>
  );
}
