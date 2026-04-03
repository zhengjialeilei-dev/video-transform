export default function Loading() {
  return (
    <main className="min-h-screen px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-6xl animate-pulse space-y-4">
        <div className="h-48 rounded-[28px] bg-slate-200/80" />
        <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="h-[420px] rounded-[28px] bg-slate-200/80" />
          <div className="h-[420px] rounded-[28px] bg-slate-300/70" />
        </div>
      </div>
    </main>
  );
}

