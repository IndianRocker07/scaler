"use client";
import { AnimatePresence, motion } from "motion/react";
import { useApp } from "@/lib/store";
import { stopFlashGrill } from "@/lib/session";
import { Icon } from "./ui/Icon";
import { RevealText } from "./ui/RevealText";
import { TickDial } from "./ui/TickDial";
import { formatClock, useNow } from "./ui/useNow";
import styles from "./FlashGrill.module.css";

const TOTAL_MS = 3 * 60 * 1000;

/** Compact live caption: examiner's current line + the student's live partial. */
function LiveCaption() {
  const examinerLine = useApp((s) => s.examinerLine);
  const partial = useApp((s) => s.partial);
  const voice = useApp((s) => s.voice);
  const segments = useApp((s) => s.segments);
  let lastExaminer: { id: string; text: string } | null = null;
  for (let i = segments.length - 1; i >= 0; i--) {
    if (segments[i].speaker === "examiner") {
      lastExaminer = segments[i];
      break;
    }
  }
  const line = examinerLine || lastExaminer?.text || "";
  const who = voice === "speaking" ? "Examiner" : voice === "thinking" ? "Thinking" : "Listening";

  return (
    <div className={styles.caption} aria-live="polite">
      <div className={styles.capHead}>
        <span className={styles.capDot} data-voice={voice} />
        <span className="eyebrow">{who}</span>
      </div>
      <RevealText
        as="p"
        className={styles.capLine}
        resetKey={lastExaminer?.id ?? "none"}
        text={line || "Say each term in one crisp line. Keep moving."}
      />
      <AnimatePresence>
        {partial && (
          <motion.p
            className={styles.capYou}
            initial={{ opacity: 0, y: 6, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, filter: "blur(6px)" }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
          >
            <span className={styles.youTag}>You</span>
            {partial}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

export function FlashGrill() {
  const flash = useApp((s) => s.flash);
  const rubric = useApp((s) => s.rubric);
  const mode = useApp((s) => s.mode);
  const now = useNow(250, !!flash);

  if (!flash) return null;
  const left = now ? Math.max(0, flash.endsAt - now) : TOTAL_MS;
  const urgent = left <= 30_000;
  const final = left <= 10_000;
  const cleared = flash.clearedIds.length;
  const total = flash.targetIds.length;

  return (
    <section className={`${styles.card} glass`} aria-label="Flash-Grill" data-urgent={urgent ? 1 : 0}>
      <header className={styles.head}>
        <span className={styles.tag}>
          <Icon name="flame" size={14} />
          Flash-Grill
        </span>
        <span className={styles.rule}>{mode === "viva" ? "One line each, keep moving" : "No padding"}</span>
        <button type="button" className="neu-btn" style={{ ["--size" as string]: "38px" }} aria-label="Stop Flash-Grill" onClick={stopFlashGrill}>
          <Icon name="x" size={16} strokeWidth={2.2} />
        </button>
      </header>

      <div className={styles.body}>
        <div className={styles.dialWrap}>
          <TickDial value={left / TOTAL_MS} width={250} tone={urgent ? "flag" : "accent"} label="Time left">
            <span className={`dot-num ${styles.clock}`} data-final={final ? 1 : 0} role="timer" aria-label={`${Math.ceil(left / 1000)} seconds left`}>
              {formatClock(left + 999)}
            </span>
            <span className={styles.cleared}>
              <b>{cleared}</b>/{total} cleared
            </span>
          </TickDial>
        </div>

        <ul className={styles.targets} aria-label="Targets">
          {flash.targetIds.map((id, i) => {
            const ok = flash.clearedIds.includes(id);
            const k = rubric?.keywords.find((x) => x.id === id);
            return (
              <motion.li
                key={id}
                layout
                className={styles.target}
                data-ok={ok ? 1 : 0}
                aria-label={`${k?.canonical ?? id}, ${ok ? "cleared" : "pending"}`}
                initial={{ opacity: 0, y: 10, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: ok ? [1, 1.12, 1] : 1 }}
                transition={{
                  default: { delay: ok ? 0 : i * 0.04, type: "spring", stiffness: 480, damping: 22 },
                  scale: ok ? { duration: 0.5, times: [0, 0.35, 1], ease: [0.34, 1.56, 0.64, 1] } : { delay: i * 0.04, type: "spring", stiffness: 480, damping: 22 },
                }}
              >
                <span className={styles.tIcon}>
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span
                      key={ok ? "ok" : "todo"}
                      initial={{ scale: 0, rotate: -90 }}
                      animate={{ scale: 1, rotate: 0 }}
                      exit={{ scale: 0, rotate: 90 }}
                      transition={{ type: "spring", stiffness: 600, damping: 22 }}
                      style={{ display: "grid" }}
                    >
                      <Icon name={ok ? "check" : "flame"} size={12} strokeWidth={ok ? 2.8 : 1.8} />
                    </motion.span>
                  </AnimatePresence>
                </span>
                {k?.canonical ?? id}
              </motion.li>
            );
          })}
        </ul>
      </div>

      <LiveCaption />
    </section>
  );
}
