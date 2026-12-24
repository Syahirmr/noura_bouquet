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

  // On SSR and initial hard load, direction is always 0 -> renders plain <div> (zero hydration mismatch)
  if (!isTabRoute || direction === 0) {
    return <div>{children}</div>;
  }

  const enterClass =
    direction > 0 ? "animate-route-right" : "animate-route-left";

  return <div className={enterClass}>{children}</div>;
}
