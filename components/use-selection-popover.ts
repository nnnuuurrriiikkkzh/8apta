"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export function useSelectionPopover() {
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0, width: 360, maxHeight: 480 });
  const place = useCallback(() => {
    if (!trigger.current) return;
    const rect = trigger.current.getBoundingClientRect();
    const width = Math.min(Math.max(rect.width, 360), window.innerWidth - 32);
    const below = window.innerHeight - rect.bottom - 22;
    const above = rect.top - 22;
    const availableHeight = window.innerHeight - 32;
    const preferredHeight = Math.min(480, availableHeight);
    const useBelow = below >= preferredHeight || (below >= 360 && below >= above);
    const useAbove = !useBelow && above >= 360;
    const maxHeight = Math.min(preferredHeight, useBelow ? below : useAbove ? above : availableHeight);
    const top = useBelow ? rect.bottom + 6 : useAbove ? rect.top - maxHeight - 6 : 16;
    setPosition({ width, maxHeight, left: Math.max(16, Math.min(rect.left, window.innerWidth - width - 16)), top: Math.max(16, Math.min(top, window.innerHeight - maxHeight - 16)) });
  }, []);

  useEffect(() => {
    if (!open) return;
    function onScroll(event: Event) {
      if (!(event.target instanceof Node) || !panel.current?.contains(event.target)) place();
    }
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, place]);

  function close() {
    panel.current?.hidePopover();
    trigger.current?.focus({ preventScroll: true });
  }
  function toggle() {
    if (open) { close(); return; }
    place();
    panel.current?.showPopover();
    search.current?.focus({ preventScroll: true });
  }
  return { trigger, panel, search, open, setOpen, position, close, toggle };
}
