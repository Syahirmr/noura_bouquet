"use client";

import { useEffect, useState } from "react";

const NON_TEXT_INPUT_TYPES = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "hidden",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
]);

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target.tagName === "TEXTAREA" || target.tagName === "SELECT") {
    return true;
  }
  if (target.tagName === "INPUT") {
    const input = target as HTMLInputElement;
    return !NON_TEXT_INPUT_TYPES.has((input.type || "text").toLowerCase());
  }
  return false;
}

export function useKeyboardOpen(): boolean {
  const [viewportShrunk, setViewportShrunk] = useState(false);
  const [editableFocused, setEditableFocused] = useState(false);

  useEffect(() => {
    let blurTimer: ReturnType<typeof setTimeout> | null = null;

    const handleFocusIn = (event: FocusEvent) => {
      if (blurTimer) {
        clearTimeout(blurTimer);
        blurTimer = null;
      }
      if (isEditableTarget(event.target)) {
        setEditableFocused(true);
      }
    };

    const handleFocusOut = () => {
      if (blurTimer) {
        clearTimeout(blurTimer);
      }
      blurTimer = setTimeout(() => {
        setEditableFocused(isEditableTarget(document.activeElement));
      }, 120);
    };

    document.addEventListener("focusin", handleFocusIn);
    document.addEventListener("focusout", handleFocusOut);

    const vv = window.visualViewport;
    let baselineHeight = vv ? Math.max(window.innerHeight, vv.height) : window.innerHeight;

    const handleViewportChange = () => {
      if (!vv) return;
      if (vv.height > baselineHeight) {
        baselineHeight = vv.height;
      }
      const referenceHeight = Math.max(window.innerHeight, baselineHeight);
      const delta = referenceHeight - vv.height;
      setViewportShrunk(delta > 130);
    };

    const handleOrientation = () => {
      baselineHeight = vv ? Math.max(window.innerHeight, vv.height) : window.innerHeight;
      handleViewportChange();
    };

    if (vv) {
      vv.addEventListener("resize", handleViewportChange);
      vv.addEventListener("scroll", handleViewportChange);
    }
    window.addEventListener("orientationchange", handleOrientation);

    return () => {
      if (blurTimer) clearTimeout(blurTimer);
      document.removeEventListener("focusin", handleFocusIn);
      document.removeEventListener("focusout", handleFocusOut);
      if (vv) {
        vv.removeEventListener("resize", handleViewportChange);
        vv.removeEventListener("scroll", handleViewportChange);
      }
      window.removeEventListener("orientationchange", handleOrientation);
    };
  }, []);

  return viewportShrunk || editableFocused;
}
