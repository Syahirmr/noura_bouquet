export default function Loading() {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat halaman"
      className="animate-skeleton-delayed mx-auto min-h-[100dvh] w-full max-w-md px-4 pb-28 pt-3.5"
    >
      {/* Top Bar Skeleton */}
      <div className="mb-3.5 flex items-center justify-between gap-3">
        <div className="space-y-2">
          <div className="animate-shimmer-soft h-6 w-36 rounded-full bg-pale-pink/70" />
          <div className="animate-shimmer-soft h-3 w-24 rounded-full bg-pale-pink/45" />
        </div>
        <div className="animate-shimmer-soft surface-ceramic h-11 w-11 rounded-2xl" />
      </div>

      {/* Hero / Summary Card Skeleton */}
      <div className="surface-ceramic mb-4 rounded-[28px] p-5">
        <div className="animate-shimmer-soft h-3 w-28 rounded-full bg-pale-pink/60" />
        <div className="animate-shimmer-soft mt-3 h-9 w-44 rounded-2xl bg-pale-pink/75" />
        <div className="animate-shimmer-soft mt-4 h-10 w-full rounded-2xl bg-pale-pink/40" />
      </div>

      {/* 2-Column Bento Skeleton */}
      <div className="mb-5 grid grid-cols-2 gap-3">
        <div className="surface-ceramic h-28 rounded-[26px] p-4">
          <div className="animate-shimmer-soft h-7 w-7 rounded-xl bg-pale-pink/65" />
          <div className="animate-shimmer-soft mt-4 h-3 w-20 rounded-full bg-pale-pink/55" />
          <div className="animate-shimmer-soft mt-2 h-5 w-24 rounded-full bg-pale-pink/75" />
        </div>
        <div className="surface-ceramic h-28 rounded-[26px] p-4">
          <div className="animate-shimmer-soft h-7 w-7 rounded-xl bg-pale-pink/65" />
          <div className="animate-shimmer-soft mt-4 h-3 w-20 rounded-full bg-pale-pink/55" />
          <div className="animate-shimmer-soft mt-2 h-5 w-24 rounded-full bg-pale-pink/75" />
        </div>
      </div>

      {/* List Card Skeleton */}
      <div className="surface-ceramic space-y-3 rounded-[26px] p-4">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="flex items-center justify-between gap-3 py-1.5"
          >
            <div className="space-y-1.5">
              <div className="animate-shimmer-soft h-3.5 w-32 rounded-full bg-pale-pink/70" />
              <div className="animate-shimmer-soft h-3 w-24 rounded-full bg-pale-pink/45" />
            </div>
            <div className="animate-shimmer-soft h-4 w-20 rounded-full bg-pale-pink/70" />
          </div>
        ))}
      </div>
    </div>
  );
}
