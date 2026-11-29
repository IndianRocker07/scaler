"use client";
import { useRef } from "react";
import { useApp } from "@/lib/store";
import type { Mode } from "@shared/rubric";
import { PixelIcon } from "./PixelIcon";

const TABS: { mode: Mode; label: string }[] = [
  { mode: "viva", label: "Viva" },
  { mode: "placement", label: "Placement" },
];

export function ModeSwitcher() {
  const mode = useApp((s) => s.mode);
  const phase = useApp((s) => s.phase);
  const setMode = useApp((s) => s.setMode);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const locked = phase === "connecting" || phase === "live" || phase === "flash";

  const pick = (i: number) => {
    const t = TABS[(i + TABS.length) % TABS.length];
    if (locked) return;
    setMode(t.mode);
    refs.current[(i + TABS.length) % TABS.length]?.focus();
  };

  return (
    <div
      className="switcher"
      role="radiogroup"
      aria-label="Examiner mode"
      data-active={mode}
      data-locked={locked ? 1 : 0}
      title={locked ? "Finish or end the session to switch modes" : undefined}
    >
      <span className="slider" aria-hidden />
      {TABS.map((t, i) => (
        <button
          key={t.mode}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={mode === t.mode}
          aria-disabled={locked}
          tabIndex={mode === t.mode ? 0 : -1}
          onClick={() => !locked && setMode(t.mode)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight" || e.key === "ArrowDown") {
              e.preventDefault();
              pick(i + 1);
            } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
              e.preventDefault();
              pick(i - 1);
            }
          }}
        >
          {t.label}
          {t.mode === "placement" && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>
              <PixelIcon name="bolt" size={11} />
              PRO
            </span>
          )}
        </button>
      ))}
      {locked && <span className="sr-only">Mode switching is disabled during a session.</span>}
    </div>
  );
}
