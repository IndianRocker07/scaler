"use client";
import { AnimatePresence, motion } from "motion/react";
import { useApp } from "@/lib/store";
import { ModeSwitcher } from "./ModeSwitcher";
import { LanguagePicker } from "./LanguagePicker";
import styles from "./TopBar.module.css";

function Mark() {
  return (
    <span className={styles.mark}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo-mark.png" alt="Grill" width={36} height={36} draggable={false} />
    </span>
  );
}

/** Live status pill. The running clock itself lives in VoiceControl (dock); this is just the "on air" cue. */
function LiveStatus() {
  const phase = useApp((s) => s.phase);
  const on = phase === "live" || phase === "connecting" || phase === "flash";
  const label = phase === "connecting" ? "Connecting" : phase === "flash" ? "Flash" : "Live";

  return (
    <AnimatePresence>
      {on && (
        <motion.div
          className={styles.timer}
          initial={{ opacity: 0, scale: 0.8, filter: "blur(6px)" }}
          animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
          exit={{ opacity: 0, scale: 0.85, filter: "blur(6px)" }}
          transition={{ type: "spring", stiffness: 420, damping: 28 }}
          role="status"
        >
          <span className={styles.liveDot} data-connecting={phase === "connecting" ? 1 : 0} />
          <span className={styles.liveText}>{label}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function TopBar() {
  const plan = useApp((s) => s.plan);
  return (
    <header className={`${styles.bar} glass`}>
      <div className={styles.left}>
        <Mark />
        <span className={styles.word}>Grill</span>
        <span className={styles.plan} data-plan={plan}>
          {plan === "pro" ? "Pro" : "Free"}
        </span>
      </div>
      <div className={styles.center}>
        <ModeSwitcher />
      </div>
      <div className={styles.right}>
        <LiveStatus />
        <LanguagePicker />
      </div>
    </header>
  );
}
