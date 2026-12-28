export default function ExpensesLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat halaman belanja"
      className="animate-skeleton-delayed mx-auto min-h-[100dvh] w-full max-w-md px-4 pb-28 pt-3.5"
    >
      {/* Page Header */}
      <div className="mb-3.5 flex items-center justify-between">
        <div className="space-y-1.5">
          <div className="h-6 w-36 animate-pulse rounded-full bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
          <div className="h-3 w-44 animate-pulse rounded-full bg-[var(--theme-soft-bg)]/75 motion-reduce:animate-none" />
        </div>
      </div>

      {/* Velvet Summary Bar Skeleton */}
      <div className="surface-ceramic mb-4 rounded-[28px] p-4.5">
        <div className="h-3 w-28 animate-pulse rounded-full bg-[var(--theme-soft-bg)]/80 motion-reduce:animate-none" />
        <div className="mt-2.5 h-8 w-44 animate-pulse rounded-2xl bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="h-11 animate-pulse rounded-full bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
          <div className="h-11 animate-pulse rounded-full bg-[var(--theme-soft-bg)]/75 motion-reduce:animate-none" />
        </div>
      </div>

      {/* Filter Pill Rail Skeleton */}
      <div className="mb-3.5 flex items-center gap-2 overflow-hidden">
        {[68, 86, 62, 78].map((w, idx) => (
          <div
            key={idx}
            style={{ width: `${w}px` }}
            className="surface-ceramic h-9 shrink-0 animate-pulse rounded-full motion-reduce:animate-none"
          />
        ))}
      </div>

      {/* 4 Receipt Row Skeletons */}
      <div className="space-y-2.5">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="surface-ceramic flex items-center justify-between gap-3 rounded-[24px] px-4 py-3.5"
          >
            <div className="space-y-2">
              <div className="h-4 w-36 animate-pulse rounded-full bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
              <div className="h-3 w-28 animate-pulse rounded-full bg-[var(--theme-soft-bg)]/70 motion-reduce:animate-none" />
            </div>
            <div className="space-y-1.5 text-right">
              <div className="ml-auto h-4 w-20 animate-pulse rounded-full bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
              <div className="ml-auto h-3 w-12 animate-pulse rounded-full bg-[var(--theme-soft-bg)]/70 motion-reduce:animate-none" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
