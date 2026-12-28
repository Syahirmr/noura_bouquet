export default function MaterialsLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat halaman stok bahan"
      className="animate-skeleton-delayed mx-auto min-h-[100dvh] w-full max-w-md px-4 pb-28 pt-3.5"
    >
      {/* Page Header */}
      <div className="mb-3.5 space-y-1.5">
        <div className="h-6 w-32 animate-pulse rounded-full bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
        <div className="h-3 w-48 animate-pulse rounded-full bg-[var(--theme-soft-bg)]/75 motion-reduce:animate-none" />
      </div>

      {/* Velvet Inventory Summary Bar Skeleton */}
      <div className="surface-ceramic mb-4 rounded-[28px] p-4.5">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-2">
            <div className="h-3 w-28 animate-pulse rounded-full bg-[var(--theme-soft-bg)]/80 motion-reduce:animate-none" />
            <div className="h-8 w-28 animate-pulse rounded-2xl bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
          </div>
          <div className="flex items-center gap-1.5">
            <div className="h-11 w-24 animate-pulse rounded-full bg-[var(--theme-soft-bg)]/80 motion-reduce:animate-none" />
            <div className="h-11 w-18 animate-pulse rounded-full bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
          </div>
        </div>
      </div>

      {/* 2-Tab Switcher Skeleton */}
      <div className="surface-ceramic mb-3 grid grid-cols-2 gap-1.5 rounded-2xl p-1.5">
        <div className="h-9 animate-pulse rounded-xl bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
        <div className="h-9 animate-pulse rounded-xl bg-[var(--theme-soft-bg)]/50 motion-reduce:animate-none" />
      </div>

      {/* Search + Category Pills Skeleton */}
      <div className="surface-ceramic mb-3 h-11 animate-pulse rounded-[22px] motion-reduce:animate-none" />
      <div className="mb-3 flex items-center gap-1.5 overflow-hidden">
        {[64, 72, 68, 76, 84].map((w, idx) => (
          <div
            key={idx}
            style={{ width: `${w}px` }}
            className="surface-ceramic h-9 shrink-0 animate-pulse rounded-full motion-reduce:animate-none"
          />
        ))}
      </div>

      {/* Table Rows Skeleton */}
      <div className="surface-ceramic divide-y divide-burgundy/[0.06] overflow-hidden rounded-[24px]">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="flex items-center justify-between gap-3 px-4 py-3.5"
          >
            <div className="space-y-1.5">
              <div className="h-3.5 w-36 animate-pulse rounded-full bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
              <div className="h-3 w-24 animate-pulse rounded-full bg-[var(--theme-soft-bg)]/70 motion-reduce:animate-none" />
            </div>
            <div className="flex items-center gap-3">
              <div className="h-4 w-12 animate-pulse rounded-full bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
              <div className="h-4 w-16 animate-pulse rounded-full bg-[var(--theme-soft-bg)]/80 motion-reduce:animate-none" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
