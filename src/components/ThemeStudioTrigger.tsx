"use client";

import { m } from "framer-motion";
import { Palette } from "lucide-react";
import { useTheme } from "./ThemeProvider";

export function ThemeStudioTrigger() {
  const { openThemeStudio } = useTheme();

  return (
    <m.button
      type="button"
      whileTap={{ scale: 0.95 }}
      transition={{ type: "spring", stiffness: 420, damping: 30 }}
      onClick={openThemeStudio}
      aria-label="Atur Tema"
      title="Atur Tema & Background"
      className="surface-card flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-burgundy transition-colors"
    >
      <Palette className="h-[18px] w-[18px]" strokeWidth={1.9} />
    </m.button>
  );
}
