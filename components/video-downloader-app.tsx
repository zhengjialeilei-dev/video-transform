"use client";

import { startTransition, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import type {
  CreateJobResponse,
  JobStatus,
  JobStatusResponse,
} from "@/lib/jobs/types";

const SAMPLE_URL = "https://www.youtube.com/watch?v=BaW_jenozKc";

const STATUS_META: Record<
  JobStatus,
  { label: string; tone: string; hint: string }
> = {
  queued: {
    label: "排队中",
    tone: "text-amber-900 bg-amber-100 border-amber-200",
    hint: "任务已进入队列，正在等待可用处理槽位。",
  },
  extracting: {
    label: "解析中",
    tone: "text-sky-900 bg-sky-100 border-sky-200",
    hint: "正在解析页面信息并检查视频元数据。",
  },
  downloading: {
    label: "下载中",
    tone: "text-indigo-900 bg-indigo-100 border-indigo-200",
    hint: "正在抓取视频与音频流。",
  },
  transcoding: {
    label: "转码中",
    tone: "text-fuchsia-900 bg-fuchsia-100 border-fuchsia-200",
    hint: "正在将内容整理并输出为 MP4。",
  },
  completed: {
    label: "已完成",
    tone: "text-emerald-900 bg-emerald-100 border-emerald-200",
    hint: "文件已就绪。下载后将立即删除服务端副本。",
  },
  failed: {
    label: "失败",
    tone: "text-rose-900 bg-rose-100 border-rose-200",
    hint: "本次处理未完成，你可以更换链接后重新提交。",
  },
  cancelled: {
    label: "已取消",
    tone: "text-stone-900 bg-stone-200 border-stone-300",
    hint: "任务已停止，不会继续下载或转码。",
  },
  expired: {
    label: "已失效",
    tone: "text-stone-900 bg-stone-200 border-stone-300",
    hint: "文件已被删除，如需下载请重新发起任务。",
  },
};

function formatBytes(value?: number) {
  if (!value || value <= 0) return "大小待定";

  const units = ["B", "KB", "MB", "GB"];
  let current = value;
  let index = 0;

  while (current >= 1024 && index < units.length - 1) {
    current /= 1024;
    index += 1;
  }

  return `${current.toFixed(current >= 100 ? 0 : 1)} ${units[index]}`;
}

export function VideoDownloaderApp() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [url, setUrl] = useState("");
  const [job, setJob] = useState<JobStatusResponse | null>(null);
  const [busy, setBusy] = useState<"idle" | "submitting" | "cancelling">("idle");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const activeJobId = searchParams.get("job");

  useEffect(() => {
    if (!activeJobId) {
      setJob(null);
      return;
    }

    let ignore = false;

    async function loadJob() {
      try {
        const response = await fetch(`/api/jobs/${activeJobId}`, {
          cache: "no-store",
        });
        const data = (await response.json()) as JobStatusResponse & {
          error?: string;
        };

        if (!response.ok) {
          throw new Error(data.error || "任务读取失败。");
        }

        if (!ignore) {
          setJob(data);
        }
      } catch (fetchError) {
        if (!ignore) {
          setError(
            fetchError instanceof Error ? fetchError.message : "任务读取失败。"
          );
        }
      }
    }

    void loadJob();

    const timer = window.setInterval(() => {
      void loadJob();
    }, 2500);

    return () => {
      ignore = true;
      window.clearInterval(timer);
    };
  }, [activeJobId]);

  function setJobSearchParam(jobId: string) {
    startTransition(() => {
      router.replace(`/?job=${encodeURIComponent(jobId)}`, { scroll: false });
    });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setBusy("submitting");
    setError("");
    setNotice("");

    try {
      const response = await fetch("/api/jobs", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ url }),
      });

      const data = (await response.json()) as CreateJobResponse & { error?: string };

      if (!response.ok) {
        throw new Error(data.error || "任务创建失败。");
      }

      setJob(null);
      setJobSearchParam(data.jobId);
      setNotice("任务已创建，正在开始处理。");
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "任务创建失败。"
      );
    } finally {
      setBusy("idle");
    }
  }

  async function handleCancel() {
    if (!job) return;

    setBusy("cancelling");
    setError("");
    setNotice("");

    try {
      const response = await fetch(`/api/jobs/${job.jobId}/cancel`, {
        method: "POST",
      });

      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error || "取消失败。");
      }

      setNotice("任务取消请求已提交。");
      const refreshed = await fetch(`/api/jobs/${job.jobId}`, { cache: "no-store" });
      const refreshedData = (await refreshed.json()) as JobStatusResponse;
      setJob(refreshedData);
    } catch (cancelError) {
      setError(
        cancelError instanceof Error ? cancelError.message : "取消失败。"
      );
    } finally {
      setBusy("idle");
    }
  }

  function fillSample() {
    setUrl(SAMPLE_URL);
    setNotice("已填入示例链接。");
    setError("");
  }

  const statusMeta = job ? STATUS_META[job.status] : null;
  const canCancel =
    job && !["completed", "failed", "cancelled", "expired"].includes(job.status);

  return (
    <main className="min-h-screen px-4 py-4 sm:px-6 sm:py-6">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 sm:gap-5">
        <section className="overflow-hidden rounded-[28px] border border-white/60 bg-white/70 p-5 shadow-[0_20px_70px_rgba(15,23,42,0.10)] backdrop-blur sm:p-7">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <p className="inline-flex rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold tracking-[0.18em] text-sky-700 uppercase">
                Public Video To MP4
              </p>
              <h1 className="mt-4 max-w-3xl text-[2rem] font-semibold leading-tight text-slate-950 sm:text-[3.25rem]">
                粘贴公开视频链接，异步下载并输出为 MP4
              </h1>
              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-600 sm:text-base">
                支持手机和电脑使用。匿名提交任务、后台排队处理、状态可恢复查看，文件下载完成后立即从服务端删除。
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm text-slate-600 sm:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3">
                <div className="text-lg font-semibold text-slate-950">MP4</div>
                <div className="mt-1">统一输出格式</div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3">
                <div className="text-lg font-semibold text-slate-950">Queue</div>
                <div className="mt-1">异步任务处理</div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3">
                <div className="text-lg font-semibold text-slate-950">Mobile</div>
                <div className="mt-1">移动端优先适配</div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3">
                <div className="text-lg font-semibold text-slate-950">Ephemeral</div>
                <div className="mt-1">下载后即删</div>
              </div>
            </div>
          </div>
        </section>

        {(notice || error) && (
          <section
            className={`rounded-[22px] border px-4 py-3 text-sm leading-7 sm:px-5 ${
              error
                ? "border-rose-200 bg-rose-50 text-rose-700"
                : "border-emerald-200 bg-emerald-50 text-emerald-700"
            }`}
          >
            {error || notice}
          </section>
        )}

        <section className="grid gap-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(330px,0.95fr)]">
          <section className="rounded-[28px] border border-slate-200 bg-white/78 p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] backdrop-blur sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold text-slate-950 sm:text-2xl">
                  提交下载任务
                </h2>
                <p className="mt-2 text-sm leading-7 text-slate-500 sm:text-base">
                  v1 仅处理单个公开视频链接，不支持播放列表、登录态或私有内容。
                </p>
              </div>
              <button
                className="rounded-full px-3 py-2 text-sm text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                onClick={fillSample}
                type="button"
              >
                示例链接
              </button>
            </div>

            <form className="mt-5" onSubmit={handleSubmit}>
              <label className="text-sm font-medium text-slate-700" htmlFor="video-url">
                视频链接
              </label>
              <textarea
                id="video-url"
                className="mt-2 min-h-32 w-full rounded-[22px] border border-slate-300 bg-slate-50/70 px-4 py-4 text-base leading-7 text-slate-950 outline-none transition focus:border-sky-500 focus:bg-white focus:ring-4 focus:ring-sky-500/10"
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://example.com/watch?v=..."
                value={url}
              />

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-[22px] border border-slate-200 bg-slate-50/80 p-4 text-sm leading-7 text-slate-600">
                  当前默认策略：匿名可用、队列处理、单文件任务、成功下载后即刻删除服务端副本。
                </div>
                <div className="rounded-[22px] border border-slate-200 bg-slate-50/80 p-4 text-sm leading-7 text-slate-600">
                  若链接平台不受支持、文件过大或需要登录，任务会失败并返回可读错误信息。
                </div>
              </div>

              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <button
                  className="inline-flex min-h-14 flex-1 items-center justify-center rounded-full bg-slate-950 px-5 py-3 text-base font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
                  disabled={busy !== "idle" || !url.trim()}
                  type="submit"
                >
                  {busy === "submitting" ? "提交中..." : "创建任务"}
                </button>
                <button
                  className="inline-flex min-h-14 items-center justify-center rounded-full border border-slate-300 bg-white px-5 py-3 text-base font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
                  disabled={!canCancel || busy !== "idle"}
                  onClick={handleCancel}
                  type="button"
                >
                  {busy === "cancelling" ? "取消中..." : "取消任务"}
                </button>
              </div>
            </form>
          </section>

          <section className="rounded-[28px] border border-slate-200 bg-slate-950 p-5 text-white shadow-[0_18px_50px_rgba(15,23,42,0.18)] sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold sm:text-2xl">任务状态</h2>
                <p className="mt-2 text-sm leading-7 text-slate-300 sm:text-base">
                  刷新页面后仍可通过任务 ID 恢复当前状态。
                </p>
              </div>
              {job && (
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs tracking-[0.16em] text-slate-300 uppercase">
                  {job.jobId.slice(0, 8)}
                </span>
              )}
            </div>

            {!job ? (
              <div className="mt-6 rounded-[24px] border border-white/10 bg-white/5 p-5 text-sm leading-7 text-slate-300">
                还没有活动任务。提交链接后，这里会显示排队、解析、下载、转码和完成状态。
              </div>
            ) : (
              <div className="mt-6 space-y-4">
                <div className="rounded-[24px] border border-white/10 bg-white/5 p-5">
                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${statusMeta?.tone}`}
                    >
                      {statusMeta?.label}
                    </span>
                    <span className="text-sm text-slate-400">
                      进度 {job.progress}%
                    </span>
                  </div>

                  <p className="mt-3 text-sm leading-7 text-slate-300">
                    {statusMeta?.hint}
                  </p>

                  <div className="mt-4 h-3 rounded-full bg-white/10">
                    <div
                      className="h-3 rounded-full bg-[linear-gradient(90deg,#38bdf8,#34d399)] transition-[width]"
                      style={{ width: `${Math.max(job.progress, 4)}%` }}
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-[22px] border border-white/10 bg-white/5 p-4">
                    <div className="text-xs uppercase tracking-[0.16em] text-slate-400">
                      标题
                    </div>
                    <div className="mt-2 text-sm leading-7 text-white">
                      {job.title || "等待解析"}
                    </div>
                  </div>
                  <div className="rounded-[22px] border border-white/10 bg-white/5 p-4">
                    <div className="text-xs uppercase tracking-[0.16em] text-slate-400">
                      文件大小
                    </div>
                    <div className="mt-2 text-sm leading-7 text-white">
                      {formatBytes(job.fileSizeBytes)}
                    </div>
                  </div>
                </div>

                <div className="rounded-[22px] border border-white/10 bg-white/5 p-4">
                  <div className="text-xs uppercase tracking-[0.16em] text-slate-400">
                    结果
                  </div>
                  <div className="mt-2 text-sm leading-7 text-slate-200">
                    {job.error
                      ? job.error
                      : job.status === "completed"
                        ? "文件已准备完成，点击下方按钮开始下载。"
                        : "当前任务仍在处理中，请稍候自动刷新。"}
                  </div>

                  <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                    <a
                      className={`inline-flex min-h-12 items-center justify-center rounded-full px-5 py-3 text-base font-medium transition ${
                        job.downloadUrl
                          ? "bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                          : "cursor-not-allowed bg-white/10 text-slate-500"
                      }`}
                      href={job.downloadUrl || undefined}
                    >
                      下载 MP4
                    </a>
                    <button
                      className="inline-flex min-h-12 items-center justify-center rounded-full border border-white/10 bg-white/5 px-5 py-3 text-base text-white transition hover:bg-white/10"
                      onClick={() => {
                        setUrl("");
                        setJob(null);
                        setError("");
                        setNotice("");
                        startTransition(() => {
                          router.replace("/", { scroll: false });
                        });
                      }}
                      type="button"
                    >
                      新建任务
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          <div className="rounded-[24px] border border-slate-200 bg-white/70 p-5 text-sm leading-7 text-slate-600 shadow-[0_16px_40px_rgba(15,23,42,0.06)]">
            <h3 className="text-base font-semibold text-slate-950">适合的场景</h3>
            <p className="mt-2">
              公开演示视频、公开视频页面、常见短视频/长视频链接，适合快速转为 MP4 下载归档。
            </p>
          </div>
          <div className="rounded-[24px] border border-slate-200 bg-white/70 p-5 text-sm leading-7 text-slate-600 shadow-[0_16px_40px_rgba(15,23,42,0.06)]">
            <h3 className="text-base font-semibold text-slate-950">默认限制</h3>
            <p className="mt-2">
              单任务单链接、匿名限流、大小与时长受服务端约束，不处理需要登录、会员或私有内容。
            </p>
          </div>
          <div className="rounded-[24px] border border-slate-200 bg-white/70 p-5 text-sm leading-7 text-slate-600 shadow-[0_16px_40px_rgba(15,23,42,0.06)]">
            <h3 className="text-base font-semibold text-slate-950">上线方式</h3>
            <p className="mt-2">
              自有服务器部署 `web + worker + redis`，适合后续接对象存储、配额体系和更多格式输出。
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
