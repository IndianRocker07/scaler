"use client";
import { useRef } from "react";
import { LayoutGroup, motion } from "motion/react";
import { useApp } from "@/lib/store";
import type { Mode } from "@shared/rubric";
import { Icon } from "./ui/Icon";
import styles from "./ModeSwitcher.module.css";

const TABS: { mode: Mode; label: string }[] = [
  { mode: "viva", label: "Viva" },
  { mode: "placement", label: "Placement" },
];

const THUMB_SPRING = { type: "spring", stiffness: 520, damping: 34, mass: 0.9 } as const;

/** Segmented Viva | Placement ⚡Pro switch with a sliding spring thumb. Gating lives in store.setMode. */
export function ModeSwitcher() {
  const mode = useApp((s) => s.mode);
  const plan = useApp((s) => s.plan);
  const phase = useApp((s) => s.phase);
  const setMode = useApp((s) => s.setMode);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const locked = phase === "connecting" || phase === "live" || phase === "flash";

  const pick = (i: number) => {
    const n = (i + TABS.length) % TABS.length;
    if (locked) return;
    setMode(TABS[n].mode);
    refs.current[n]?.focus();
  };

  return (
    <LayoutGroup id="mode-switch">
      <div
        className={styles.track}
        role="radiogroup"
        aria-label="Examiner mode"
        data-locked={locked ? 1 : 0}
        title={locked ? "Finish or end the session to switch modes" : undefined}
      >
        {TABS.map((t, i) => {
          const active = mode === t.mode;
          return (
            <motion.button
              key={t.mode}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={active}
              aria-disabled={locked}
              tabIndex={active ? 0 : -1}
              className={styles.tab}
              data-active={active ? 1 : 0}
              whileTap={locked ? undefined : { scale: 0.94 }}
              transition={{ type: "spring", stiffness: 600, damping: 26 }}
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
              {active && <motion.span layoutId="thumb" className={styles.thumb} transition={THUMB_SPRING} aria-hidden />}
              <span className={styles.text}>
                {t.label}
                {t.mode === "placement" && (
                  <span className={styles.pro} data-owned={plan === "pro" ? 1 : 0}>
                    <Icon name="bolt" size={10} />
                    Pro
                  </span>
                )}
              </span>
            </motion.button>
          );
        })}
        {locked && (
          <span className={styles.lock} aria-hidden>
            <Icon name="lock" size={11} strokeWidth={2.2} />
          </span>
        )}
        {locked && <span className="sr-only">Mode switching is disabled during a session.</span>}
      </div>
    </LayoutGroup>
  );
}
