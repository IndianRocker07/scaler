"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useApp } from "@/lib/store";
import { Icon } from "./ui/Icon";
import styles from "./ErrorToast.module.css";

const AUTO_MS = 9000;

export function ErrorToast() {
  const error = useApp((s) => s.error);
  const set = useApp((s) => s.set);
  const [hover, setHover] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!error || hover) return;
    timer.current = setTimeout(() => set({ error: null }), AUTO_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [error, hover, set]);

  return (
    <div className={styles.anchor}>
      <AnimatePresence>
        {error && (
          <motion.div
            key={error}
            role="alert"
            className={`${styles.toast} glass`}
            initial={{ opacity: 0, y: -24, scale: 0.9, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -16, scale: 0.94, filter: "blur(6px)", transition: { duration: 0.18 } }}
            transition={{ type: "spring", stiffness: 460, damping: 30 }}
            onMouseEnter={() => setHover(true)}
            onMouseLeave={() => setHover(false)}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.6, bottom: 0.1 }}
            onDragEnd={(_, info) => {
              if (info.offset.y < -30) set({ error: null });
            }}
          >
            <span className={styles.icon}>
              <Icon name="alert" size={16} strokeWidth={2.2} />
            </span>
            <p className={styles.msg}>{error}</p>
            <button type="button" className={styles.close} aria-label="Dismiss" onClick={() => set({ error: null })}>
              <Icon name="x" size={14} strokeWidth={2.2} />
            </button>
            {!hover && <span className={styles.timer} style={{ animationDuration: `${AUTO_MS}ms` }} aria-hidden />}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
