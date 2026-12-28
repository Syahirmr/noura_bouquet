export default function Loading() {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat beranda"
      className="animate-skeleton-delayed mx-auto min-h-[100dvh] w-full max-w-md px-4 pb-28 pt-3.5"
    >
      {/* Top Bar Skeleton */}
      <div className="mb-3.5 flex items-center justify-between gap-3">
        <div className="space-y-2">
          <div className="h-6 w-36 animate-pulse rounded-full bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
          <div className="h-3 w-24 animate-pulse rounded-full bg-[var(--theme-soft-bg)]/80 motion-reduce:animate-none" />
        </div>
        <div className="flex items-center gap-2">
          <div className="surface-ceramic h-11 w-11 animate-pulse rounded-2xl motion-reduce:animate-none" />
          <div className="surface-ceramic h-11 w-11 animate-pulse rounded-2xl motion-reduce:animate-none" />
        </div>
      </div>

      {/* Personal Hero Card Skeleton */}
      <div className="surface-ceramic mb-4 rounded-[28px] p-5">
        <div className="flex items-center gap-3">
          <div className="h-14 w-14 shrink-0 animate-pulse rounded-full bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-32 animate-pulse rounded-full bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
            <div className="h-3 w-44 animate-pulse rounded-full bg-[var(--theme-soft-bg)]/75 motion-reduce:animate-none" />
          </div>
        </div>
        <div className="mt-4 h-9 w-44 animate-pulse rounded-2xl bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
        <div className="mt-3 h-10 w-full animate-pulse rounded-2xl bg-[var(--theme-soft-bg)]/70 motion-reduce:animate-none" />
      </div>

      {/* 2-Column Bento Skeleton */}
      <div className="mb-5 grid grid-cols-2 gap-3">
        {[0, 1].map((idx) => (
          <div key={idx} className="surface-ceramic h-28 rounded-[26px] p-4">
            <div className="h-7 w-7 animate-pulse rounded-xl bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
            <div className="mt-4 h-3 w-20 animate-pulse rounded-full bg-[var(--theme-soft-bg)]/75 motion-reduce:animate-none" />
            <div className="mt-2 h-5 w-24 animate-pulse rounded-full bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
          </div>
        ))}
      </div>

      {/* Collapsible Archive Stack Skeleton */}
      <div className="mb-5 space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <div className="h-5 w-32 animate-pulse rounded-full bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
          <div className="h-3.5 w-20 animate-pulse rounded-full bg-[var(--theme-soft-bg)]/75 motion-reduce:animate-none" />
        </div>
        <div className="surface-ceramic rounded-[26px] p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-2">
              <div className="h-3.5 w-36 animate-pulse rounded-full bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
              <div className="h-3 w-28 animate-pulse rounded-full bg-[var(--theme-soft-bg)]/70 motion-reduce:animate-none" />
            </div>
            <div className="h-4 w-20 animate-pulse rounded-full bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
          </div>
        </div>
      </div>

      {/* Second Archive Card Skeleton */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <div className="h-5 w-28 animate-pulse rounded-full bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
          <div className="h-3.5 w-16 animate-pulse rounded-full bg-[var(--theme-soft-bg)]/75 motion-reduce:animate-none" />
        </div>
        <div className="surface-ceramic rounded-[26px] p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 animate-pulse rounded-2xl bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
              <div className="space-y-2">
                <div className="h-3.5 w-32 animate-pulse rounded-full bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
                <div className="h-3 w-20 animate-pulse rounded-full bg-[var(--theme-soft-bg)]/70 motion-reduce:animate-none" />
              </div>
            </div>
            <div className="h-5 w-16 animate-pulse rounded-full bg-[var(--theme-soft-bg)] motion-reduce:animate-none" />
          </div>
        </div>
      </div>
    </div>
  );
}
