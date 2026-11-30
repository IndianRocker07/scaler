"use client";
import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useApp } from "@/lib/store";
import { Button } from "./Button";
import { Icon } from "./ui/Icon";
import { RevealText } from "./ui/RevealText";
import styles from "./UpgradeSheet.module.css";

const PERKS = ["Placement grill with live interruptions", "Hedge-hunting, bluff-catching panel", "Unlimited sessions + Flash-Grill"];

export function UpgradeSheet() {
  const open = useApp((s) => s.upgradeOpen);
  const set = useApp((s) => s.set);
  const setPlan = useApp((s) => s.setPlan);
  const setMode = useApp((s) => s.setMode);
  const primary = useRef<HTMLButtonElement>(null);
  const close = () => set({ upgradeOpen: false });

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const raf = requestAnimationFrame(() => primary.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") set({ upgradeOpen: false });
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [open, set]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="scrim"
          className={styles.scrim}
          role="dialog"
          aria-modal="true"
          aria-label="Placement Grill needs Pro"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.2 } }}
          onMouseDown={(e) => e.target === e.currentTarget && close()}
        >
          <motion.div
            className={`${styles.sheet} glass`}
            initial={{ opacity: 0, y: 40, scale: 0.9, filter: "blur(10px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: 24, scale: 0.95, filter: "blur(8px)", transition: { duration: 0.2 } }}
            transition={{ type: "spring", stiffness: 340, damping: 28 }}
          >
            <div className={styles.hero}>
              <div className={styles.heroTop}>
                <span className={styles.pro}>
                  <Icon name="bolt" size={12} /> Pro
                </span>
                <button type="button" className={`neu-btn ${styles.close}`} aria-label="Close" onClick={close}>
                  <Icon name="x" size={16} strokeWidth={2.2} />
                </button>
              </div>
              <motion.span
                className={styles.bolt}
                aria-hidden
                initial={{ scale: 0.4, rotate: -30, opacity: 0 }}
                animate={{ scale: 1, rotate: 0, opacity: 1 }}
                transition={{ delay: 0.12, type: "spring", stiffness: 400, damping: 14 }}
              >
                <Icon name="bolt" size={34} />
              </motion.span>
              <RevealText as="h2" className={styles.title} text="Placement Grill" />
              <p className={styles.sub}>
                The hard one. Faster cut-ins, and a panel that doesn&apos;t wait for you to finish.
              </p>
            </div>

            <ul className={styles.perks}>
              {PERKS.map((t, i) => (
                <motion.li
                  key={t}
                  initial={{ opacity: 0, x: -10, filter: "blur(6px)" }}
                  animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
                  transition={{ delay: 0.2 + i * 0.07, type: "spring", stiffness: 380, damping: 28 }}
                >
                  <span className={styles.check}>
                    <Icon name="check" size={12} strokeWidth={2.8} />
                  </span>
                  {t}
                </motion.li>
              ))}
            </ul>

            <div className={styles.actions}>
              <Button
                ref={primary}
                variant="primary"
                size="lg"
                className={styles.cta}
                onClick={() => {
                  setPlan("pro");
                  set({ upgradeOpen: false });
                  setMode("placement");
                }}
              >
                <Icon name="bolt" size={15} />
                Start Pro trial
              </Button>
              <Button variant="ghost" size="lg" onClick={close}>
                Maybe later
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
