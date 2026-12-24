import { BottomNav } from "./BottomNav";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto min-h-[100dvh] w-full max-w-md px-4 pb-28 pt-3.5">
      {children}
      <BottomNav />
    </div>
  );
}
