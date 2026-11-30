"use client";
import { useEffect, type ReactNode } from "react";
import { motion, useSpring, useTransform } from "motion/react";
import styles from "./TickDial.module.css";

/**
 * Semicircular tick-mark dial (reference widget): ticks fill left→right in a cascade,
 * a red indicator tick springs to the value. Children render centred under the arc.
 */
export function TickDial({
  value,
  ticks = 41,
  width = 220,
  label,
  children,
  tone = "accent",
}: {
  value: number; // 0..1
  ticks?: number;
  width?: number;
  label?: string;
  children?: ReactNode;
  tone?: "accent" | "hit" | "flag";
}) {
  const v = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const W = 200;
  const H = 112;
  const cx = W / 2;
  const cy = 104;
  const r2 = 94;
  const r1 = 80;
  const angle = (t: number) => Math.PI + t * Math.PI;

  const sv = useSpring(0, { stiffness: 90, damping: 13, mass: 0.9 });
  useEffect(() => {
    sv.set(v);
  }, [v, sv]);
  const x1 = useTransform(sv, (t) => cx + (r1 - 8) * Math.cos(angle(t)));
  const y1 = useTransform(sv, (t) => cy + (r1 - 8) * Math.sin(angle(t)));
  const x2 = useTransform(sv, (t) => cx + (r2 + 4) * Math.cos(angle(t)));
  const y2 = useTransform(sv, (t) => cy + (r2 + 4) * Math.sin(angle(t)));

  return (
    <div className={styles.dial} data-tone={tone} style={{ width }} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} aria-label={label}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" aria-hidden>
        {Array.from({ length: ticks }, (_, i) => {
          const t = i / (ticks - 1);
          const a = angle(t);
          const major = i % 5 === 0;
          const inner = major ? r1 - 2 : r1 + 2;
          return (
            <line
              key={i}
              className={styles.tick}
              data-on={t <= v + 1e-6 && v > 0 ? 1 : 0}
              style={{ transitionDelay: `${i * 14}ms` }}
              x1={cx + inner * Math.cos(a)}
              y1={cy + inner * Math.sin(a)}
              x2={cx + r2 * Math.cos(a)}
              y2={cy + r2 * Math.sin(a)}
              strokeWidth={major ? 2.6 : 2}
              strokeLinecap="round"
            />
          );
        })}
        <motion.line className={styles.indicator} x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={3.4} strokeLinecap="round" />
      </svg>
      {children != null && <div className={styles.center}>{children}</div>}
    </div>
  );
}
