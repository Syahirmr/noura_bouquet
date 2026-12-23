"use client";

import { m } from "framer-motion";
import { Loader2, Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function LogoutButton() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);

  const handleLogout = async () => {
    if (isLoading) return;
    setIsLoading(true);
    try {
      await fetch("/api/auth/pin", { method: "DELETE" });
    } finally {
      router.replace("/pin");
      router.refresh();
    }
  };

  return (
    <m.button
      type="button"
      whileTap={{ scale: 0.95 }}
      transition={{ type: "spring", stiffness: 420, damping: 30 }}
      onClick={handleLogout}
      disabled={isLoading}
      aria-label="Kunci aplikasi"
      title="Kunci aplikasi"
      className="surface-card flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-burgundy transition-colors disabled:opacity-60"
    >
      {isLoading ? (
        <Loader2 className="h-[18px] w-[18px] animate-spin" strokeWidth={1.9} />
      ) : (
        <Lock className="h-[18px] w-[18px]" strokeWidth={1.9} />
      )}
    </m.button>
  );
}
