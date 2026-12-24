"use client";

import { createContext, useCallback, useContext, useState } from "react";

type DockVisibilityContextValue = {
  openSheetCount: number;
  registerSheetOpen: () => () => void;
};

const DockVisibilityContext = createContext<DockVisibilityContextValue>({
  openSheetCount: 0,
  registerSheetOpen: () => () => {},
});

export function DockVisibilityProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [openSheetCount, setOpenSheetCount] = useState(0);

  const registerSheetOpen = useCallback(() => {
    setOpenSheetCount((count) => count + 1);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      setOpenSheetCount((count) => Math.max(0, count - 1));
    };
  }, []);

  return (
    <DockVisibilityContext.Provider
      value={{ openSheetCount, registerSheetOpen }}
    >
      {children}
    </DockVisibilityContext.Provider>
  );
}

export function useDockVisibility() {
  return useContext(DockVisibilityContext);
}
