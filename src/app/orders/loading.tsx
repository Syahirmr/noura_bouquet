export default function OrdersLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat halaman order"
      className="animate-skeleton-delayed mx-auto min-h-[100dvh] w-full max-w-md px-4 pb-28 pt-3.5"
    >
      {/* Page Header */}
      <div className="mb-3.5 space-y-1.5">
        <div className="h-6 w-36 animate-pulse rounded-full bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
        <div className="h-3 w-48 animate-pulse rounded-full bg-[var(--theme-soft-bg)]/75 motion-reduce:animate-none" />
      </div>

      {/* Velvet Orders Summary Bar Skeleton */}
      <div className="surface-ceramic mb-4 rounded-[28px] p-4.5">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-2">
            <div className="h-3 w-24 animate-pulse rounded-full bg-[var(--theme-soft-bg)]/80 motion-reduce:animate-none" />
            <div className="h-8 w-40 animate-pulse rounded-2xl bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
          </div>
          <div className="h-11 w-22 animate-pulse rounded-full bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
        </div>
        <div className="mt-3.5 grid grid-cols-2 gap-2.5">
          <div className="h-12 animate-pulse rounded-2xl bg-[var(--theme-soft-bg)]/65 motion-reduce:animate-none" />
          <div className="h-12 animate-pulse rounded-2xl bg-[var(--theme-soft-bg)]/65 motion-reduce:animate-none" />
        </div>
      </div>

      {/* Status Filter Pills Skeleton */}
      <div className="mb-3.5 flex items-center gap-2 overflow-hidden">
        {[72, 102, 88, 76].map((w, idx) => (
          <div
            key={idx}
            style={{ width: `${w}px` }}
            className="surface-ceramic h-9 shrink-0 animate-pulse rounded-full motion-reduce:animate-none"
          />
        ))}
      </div>

      {/* 3 Order Card Skeletons */}
      <div className="space-y-3">
        {[0, 1, 2].map((idx) => (
          <div key={idx} className="surface-ceramic rounded-[24px] p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2">
                <div className="h-4 w-36 animate-pulse rounded-full bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
                <div className="h-3 w-28 animate-pulse rounded-full bg-[var(--theme-soft-bg)]/75 motion-reduce:animate-none" />
              </div>
              <div className="h-5 w-20 animate-pulse rounded-full bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
            </div>
            <div className="mt-3 grid grid-cols-3 gap-1.5 border-t border-burgundy/[0.06] pt-3">
              <div className="h-8 animate-pulse rounded-xl bg-[var(--theme-soft-bg)]/70 motion-reduce:animate-none" />
              <div className="h-8 animate-pulse rounded-xl bg-[var(--theme-soft-bg)]/55 motion-reduce:animate-none" />
              <div className="h-8 animate-pulse rounded-xl bg-[var(--theme-soft-bg)]/55 motion-reduce:animate-none" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
