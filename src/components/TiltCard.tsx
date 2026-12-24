"use client";

import {
  m,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "framer-motion";
import { useRef } from "react";

type TiltCardProps = {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
};

const TILT_SPRING = { stiffness: 220, damping: 22, mass: 0.6 };

export function TiltCard({
  children,
  className = "",
  maxTilt = 5.5,
}: TiltCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const rawGlareX = useMotionValue(50);
  const rawGlareY = useMotionValue(20);
  const rawGlareOpacity = useMotionValue(0);

  const rotateX = useSpring(rawRotateX, TILT_SPRING);
  const rotateY = useSpring(rawRotateY, TILT_SPRING);
  const glareX = useSpring(rawGlareX, TILT_SPRING);
  const glareY = useSpring(rawGlareY, TILT_SPRING);
  const glareOpacity = useSpring(rawGlareOpacity, {
    stiffness: 180,
    damping: 26,
  });

  const glareBackground = useMotionTemplate`radial-gradient(280px circle at ${glareX}% ${glareY}%, rgba(252, 232, 236, 0.24), rgba(217, 141, 154, 0.08) 42%, rgba(255, 255, 255, 0) 70%)`;

  const updatePointer = (clientX: number, clientY: number) => {
    if (prefersReducedMotion || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const px = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));

    rawRotateY.set((px - 0.5) * 2 * maxTilt);
    rawRotateX.set((0.5 - py) * 2 * (maxTilt * 0.85));
    rawGlareX.set(px * 100);
    rawGlareY.set(py * 100);
    rawGlareOpacity.set(1);
  };

  const resetPointer = () => {
    rawRotateX.set(0);
    rawRotateY.set(0);
    rawGlareOpacity.set(0);
  };

  return (
    <div style={{ perspective: 1000 }}>
      <m.div
        ref={cardRef}
        onPointerMove={(event) => updatePointer(event.clientX, event.clientY)}
        onPointerDown={(event) => updatePointer(event.clientX, event.clientY)}
        onPointerLeave={resetPointer}
        onPointerUp={resetPointer}
        onPointerCancel={resetPointer}
        style={
          prefersReducedMotion
            ? undefined
            : {
                rotateX,
                rotateY,
                transformStyle: "preserve-3d",
              }
        }
        className={`relative will-change-transform ${className}`}
      >
        {children}

        {!prefersReducedMotion && (
          <m.div
            aria-hidden="true"
            style={{
              backgroundImage: glareBackground,
              opacity: glareOpacity,
            }}
            className="pointer-events-none absolute inset-0 z-30 rounded-[inherit]"
          />
        )}
      </m.div>
    </div>
  );
}
