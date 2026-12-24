"use client";

import { m, useReducedMotion } from "framer-motion";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { getTabIndex, useNavDirection } from "@/components/NavDirectionContext";

export default function AppTemplate({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { direction } = useNavDirection();
  const prefersReducedMotion = useReducedMotion();

  const isTabRoute = getTabIndex(pathname) !== -1;
  const shouldSlide = !prefersReducedMotion && isTabRoute && direction !== 0;

  const [settled, setSettled] = useState(!shouldSlide);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!window.location.hash) {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
  }, [pathname]);

  useEffect(() => {
    if (settled && wrapperRef.current) {
      wrapperRef.current.style.transform = "";
    }
  }, [settled]);

  if (!shouldSlide) {
    return <div>{children}</div>;
  }

  return (
    <m.div
      ref={wrapperRef}
      initial={{ opacity: 0, x: direction * 22 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
      onAnimationComplete={() => {
        setSettled(true);
      }}
      className={settled ? undefined : "will-change-transform"}
    >
      {children}
    </m.div>
  );
}
