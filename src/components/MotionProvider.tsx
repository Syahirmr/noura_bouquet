"use client";

import { LazyMotion, MotionConfig, domMax } from "framer-motion";
import { DockVisibilityProvider } from "./DockVisibilityContext";
import { NavDirectionProvider } from "./NavDirectionContext";

export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion="user">
        <NavDirectionProvider>
          <DockVisibilityProvider>{children}</DockVisibilityProvider>
        </NavDirectionProvider>
      </MotionConfig>
    </LazyMotion>
  );
}
