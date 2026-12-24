"use client";

import { useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { formatIDR } from "@/lib/format";

type SpringNumberProps = {
  value: number;
  format?: (val: number) => string;
  className?: string;
};

export function SpringNumber({
  value,
  format = formatIDR,
  className = "",
}: SpringNumberProps) {
  const prefersReducedMotion = useReducedMotion();
  const [display, setDisplay] = useState<string>(() => format(value));
  const motionValue = useMotionValue(value);
  const springValue = useSpring(motionValue, {
    stiffness: 115,
    damping: 22,
    mass: 0.75,
  });
  const hasMountedRef = useRef(false);

  useEffect(() => {
    const unsubscribe = springValue.on("change", (latest) => {
      setDisplay(format(Math.round(latest)));
    });
    return unsubscribe;
  }, [springValue, format]);

  useEffect(() => {
    if (prefersReducedMotion) {
      motionValue.jump(value);
      setDisplay(format(value));
      return;
    }

    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      if (value !== 0) {
        motionValue.jump(Math.round(value * 0.82));
        motionValue.set(value);
      } else {
        setDisplay(format(0));
      }
      return;
    }

    motionValue.set(value);
  }, [value, prefersReducedMotion, motionValue, format]);

  return <span className={`tabular-nums ${className}`}>{display}</span>;
}
