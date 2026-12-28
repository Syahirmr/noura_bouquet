"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { getTabIndex, useNavDirection } from "@/components/NavDirectionContext";

export default function AppTemplate({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { direction } = useNavDirection();

  useEffect(() => {
    if (!window.location.hash) {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
  }, [pathname]);

  const isTabRoute = getTabIndex(pathname) !== -1;

  // Directional tab glide when switching main tabs; crisp subtle vertical fade-in on other route entries.
  // Pure CSS animations with `backwards` fill ensure zero hydration mismatch and zero lingering `transform`.
  const enterClass =
    isTabRoute && direction !== 0
      ? direction > 0
        ? "animate-route-right"
        : "animate-route-left"
      : "animate-route-enter";

  return <div className={enterClass}>{children}</div>;
}
