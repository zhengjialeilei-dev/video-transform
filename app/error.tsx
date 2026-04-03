"use client";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-8">
      <div className="w-full max-w-xl rounded-[28px] border border-rose-200 bg-white p-6 shadow-[0_20px_60px_rgba(15,23,42,0.08)]">
        <p className="text-sm font-semibold tracking-[0.16em] text-rose-600 uppercase">
          App Error
        </p>
        <h1 className="mt-3 text-2xl font-semibold text-slate-950">
          页面加载失败
        </h1>
        <p className="mt-3 text-sm leading-7 text-slate-600">
          {error.message || "出现了未预期错误，请稍后重试。"}
        </p>
        <button
          className="mt-6 inline-flex min-h-12 items-center justify-center rounded-full bg-slate-950 px-5 py-3 text-base font-medium text-white transition hover:bg-slate-800"
          onClick={() => reset()}
          type="button"
        >
          重新加载
        </button>
      </div>
    </main>
  );
}

