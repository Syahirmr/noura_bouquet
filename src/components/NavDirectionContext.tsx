"use client";

import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

export const TAB_ROUTES = ["/", "/expenses", "/materials", "/orders"] as const;

export function getTabIndex(pathname: string): number {
  if (pathname === "/") return 0;
  if (pathname.startsWith("/expenses")) return 1;
  if (pathname.startsWith("/materials")) return 2;
  if (pathname.startsWith("/orders")) return 3;
  return -1;
}

type NavDirectionContextValue = {
  direction: number;
  prepareNavigation: (targetHref: string) => void;
};

const NavDirectionContext = createContext<NavDirectionContextValue>({
  direction: 0,
  prepareNavigation: () => {},
});

export function NavDirectionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [direction, setDirection] = useState(0);
  const lastIndexRef = useRef<number>(getTabIndex(pathname));

  const prepareNavigation = useCallback(
    (targetHref: string) => {
      const cleanPath = targetHref.split("?")[0] || "/";
      const currentIdx = getTabIndex(pathname);
      const nextIdx = getTabIndex(cleanPath);

      if (currentIdx !== -1 && nextIdx !== -1 && nextIdx !== currentIdx) {
        setDirection(nextIdx > currentIdx ? 1 : -1);
      } else {
        setDirection(0);
      }
    },
    [pathname],
  );

  useEffect(() => {
    const nextIdx = getTabIndex(pathname);
    const prevIdx = lastIndexRef.current;

    if (prevIdx !== -1 && nextIdx !== -1 && nextIdx !== prevIdx) {
      setDirection(nextIdx > prevIdx ? 1 : -1);
    } else if (nextIdx === -1) {
      setDirection(0);
    }
    lastIndexRef.current = nextIdx;
  }, [pathname]);

  return (
    <NavDirectionContext.Provider value={{ direction, prepareNavigation }}>
      {children}
    </NavDirectionContext.Provider>
  );
}

export function useNavDirection() {
  return useContext(NavDirectionContext);
}
