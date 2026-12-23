"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2, Lock } from "lucide-react";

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
    <button
      type="button"
      onClick={handleLogout}
      disabled={isLoading}
      aria-label="Kunci aplikasi"
      title="Kunci aplikasi"
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-pale-pink bg-card-white text-burgundy shadow-bento transition-colors active:bg-pale-pink/40 disabled:opacity-60"
    >
      {isLoading ? (
        <Loader2 className="h-[18px] w-[18px] animate-spin" strokeWidth={1.9} />
      ) : (
        <Lock className="h-[18px] w-[18px]" strokeWidth={1.9} />
      )}
    </button>
  );
}
