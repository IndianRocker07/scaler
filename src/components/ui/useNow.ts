"use client";
import { useEffect, useState } from "react";

/** Re-renders every `ms` while `active`, returning Date.now() (0 before mount for SSR safety). */
export function useNow(ms = 1000, active = true): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, ms);
    return () => clearInterval(id);
  }, [ms, active]);
  return now;
}

export function formatClock(msTotal: number): string {
  const s = Math.max(0, Math.floor(msTotal / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
