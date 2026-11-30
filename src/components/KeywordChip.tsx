"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { Keyword } from "@shared/rubric";
import type { KeywordState } from "@/lib/store";
import styles from "./KeywordChip.module.css";

const STATE_LABEL: Record<KeywordState, string> = { idle: "not yet said", hit: "just said", verified: "verified", flagged: "flagged, misused" };
const SPRING = { type: "spring", stiffness: 460, damping: 20 } as const;

export function KeywordChip({ keyword, state }: { keyword: Keyword; state: KeywordState }) {
  const [open, setOpen] = useState(false);
  const aliases = keyword.aliases.filter((a) => a !== keyword.canonical).slice(0, 4);
  return (
    <motion.span
      layout
      className={styles.chip}
      data-state={state}
      data-w={keyword.weight}
      role="listitem"
      tabIndex={0}
      aria-label={`${keyword.canonical}, weight ${keyword.weight} of 3, ${STATE_LABEL[state]}`}
      onHoverStart={() => setOpen(true)}
      onHoverEnd={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.94 }}
      animate={state === "idle" ? { scale: 1 } : { scale: [1, 1.14, 1] }}
      transition={{ ...SPRING, scale: { duration: 0.42, times: [0, 0.4, 1], ease: "easeOut" } }}
      key={state}
    >
      <motion.span
        className={styles.sweep}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: state === "idle" ? 0 : 1 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      />
      <span className={styles.label}>
        {state === "verified" && <span aria-hidden>✓ </span>}
        {state === "flagged" && <span aria-hidden>! </span>}
        {keyword.canonical}
      </span>
      <AnimatePresence>
        {open && aliases.length > 0 && (
          <motion.span
            className={styles.tip}
            initial={{ opacity: 0, y: 4, filter: "blur(4px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.18 }}
          >
            also: {aliases.join(", ")}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.span>
  );
}
