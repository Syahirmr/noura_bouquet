import { BottomNav } from "./BottomNav";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto min-h-[100dvh] w-full max-w-md bg-blush-canvas px-4 pb-28 pt-5">
      {children}
      <BottomNav />
    </div>
  );
}
