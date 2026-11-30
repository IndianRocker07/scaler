"use client";
import { useEffect } from "react";
import { motion, useSpring, useTransform } from "motion/react";

/** Number that springs up to `value` (renders without re-rendering React each frame). */
export function CountUp({ value, pad = 0, className }: { value: number; pad?: number; className?: string }) {
  const v = useSpring(0, { stiffness: 60, damping: 16, mass: 1 });
  useEffect(() => {
    v.set(value);
  }, [value, v]);
  const text = useTransform(v, (n) => String(Math.round(n)).padStart(pad, "0"));
  return <motion.span className={className}>{text}</motion.span>;
}
