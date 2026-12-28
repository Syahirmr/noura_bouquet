"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

type ModalRegistration = {
  id: number;
  release: () => void;
};

type DockVisibilityContextValue = {
  openSheetCount: number;
  activeModalCount: number;
  registerSheetOpen: () => () => void;
  registerModal: () => ModalRegistration;
  isTopModal: (id: number) => boolean;
};

const DockVisibilityContext = createContext<DockVisibilityContextValue>({
  openSheetCount: 0,
  activeModalCount: 0,
  registerSheetOpen: () => () => {},
  registerModal: () => ({ id: 0, release: () => {} }),
  isTopModal: () => true,
});

export function DockVisibilityProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [modalStack, setModalStack] = useState<number[]>([]);
  const stackRef = useRef<number[]>([]);
  const nextIdRef = useRef(1);

  const registerModal = useCallback((): ModalRegistration => {
    const id = nextIdRef.current++;
    stackRef.current = [...stackRef.current, id];
    setModalStack(stackRef.current);

    let released = false;
    return {
      id,
      release: () => {
        if (released) return;
        released = true;
        stackRef.current = stackRef.current.filter((item) => item !== id);
        setModalStack(stackRef.current);
      },
    };
  }, []);

  const registerSheetOpen = useCallback(() => {
    const { release } = registerModal();
    return release;
  }, [registerModal]);

  const isTopModal = useCallback((id: number) => {
    const stack = stackRef.current;
    return stack.length === 0 || stack[stack.length - 1] === id;
  }, []);

  const activeModalCount = modalStack.length;

  // Centralized reference-counted body scroll lock:
  // Closing a nested ConfirmActionModal decrements the count from 2 -> 1
  // so body scroll stays locked until ALL open modals/sheets have closed.
  useEffect(() => {
    if (activeModalCount > 0) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
  }, [activeModalCount]);

  useEffect(() => {
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  return (
    <DockVisibilityContext.Provider
      value={{
        openSheetCount: activeModalCount,
        activeModalCount,
        registerSheetOpen,
        registerModal,
        isTopModal,
      }}
    >
      {children}
    </DockVisibilityContext.Provider>
  );
}

export function useDockVisibility() {
  return useContext(DockVisibilityContext);
}
