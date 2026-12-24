"use client";

import {
  m,
  useReducedMotion,
  useScroll,
  useTransform,
} from "framer-motion";

type DashboardStageProps = {
  header: React.ReactNode;
  hero: React.ReactNode;
};

export function DashboardStage({ header, hero }: DashboardStageProps) {
  const prefersReducedMotion = useReducedMotion();
  const { scrollY } = useScroll();

  const headerY = useTransform(scrollY, [0, 140], [0, -5]);
  const headerOpacity = useTransform(scrollY, [0, 160], [1, 0.86]);

  const heroY = useTransform(scrollY, [0, 180], [0, -10]);
  const heroScale = useTransform(scrollY, [0, 180], [1, 0.982]);

  return (
    <>
      <m.div
        style={
          prefersReducedMotion
            ? undefined
            : { y: headerY, opacity: headerOpacity }
        }
        className="will-change-transform"
      >
        {header}
      </m.div>

      <m.div
        style={
          prefersReducedMotion ? undefined : { y: heroY, scale: heroScale }
        }
        className="will-change-transform"
      >
        {hero}
      </m.div>
    </>
  );
}
