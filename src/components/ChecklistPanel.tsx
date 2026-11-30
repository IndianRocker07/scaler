"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useApp } from "@/lib/store";
import { deriveChecklist, inferActiveCheckpoint, type ChecklistItem } from "@/lib/checklist";
import styles from "./ChecklistPanel.module.css";

const SPRING = { type: "spring", stiffness: 420, damping: 22 } as const;
const SPARKS = Array.from({ length: 8 }, (_, i) => {
  const a = (i / 8) * Math.PI * 2;
  return { x: Math.cos(a) * 20, y: Math.sin(a) * 20, d: i * 0.012 };
});

function Ring({ item }: { item: ChecklistItem }) {
  const done = item.status === "done";
  const frac = item.total ? item.got / item.total : 0;
  const r = 9;
  const circ = 2 * Math.PI * r;
  return (
    <motion.span
      className={styles.box}
      data-status={item.status}
      animate={done ? { scale: [1, 1.28, 1] } : { scale: 1 }}
      transition={{ duration: 0.5, ease: [0.34, 1.56, 0.64, 1] }}
    >
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden>
        <circle cx="12" cy="12" r={r} className={styles.track} />
        <motion.circle
          cx="12" cy="12" r={r} className={styles.prog} strokeDasharray={circ} initial={false}
          animate={{ strokeDashoffset: circ * (1 - (done ? 1 : frac)) }} transition={SPRING} transform="rotate(-90 12 12)"
        />
        <motion.circle cx="12" cy="12" className={styles.fill} initial={false} animate={{ r: done ? 11 : 0 }} transition={SPRING} />
        <motion.path
          d="M7.5 12.5l3 3 6-6.5" className={styles.check} initial={false}
          animate={{ pathLength: done ? 1 : 0, opacity: done ? 1 : 0 }}
          transition={{ duration: 0.4, delay: done ? 0.12 : 0, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <AnimatePresence>
        {done &&
          SPARKS.map((s, i) => (
            <motion.i
              key={i} className={styles.spark} initial={{ x: 0, y: 0, scale: 0.4, opacity: 1 }}
              animate={{ x: s.x, y: s.y, scale: 0, opacity: 0 }}
              transition={{ duration: 0.7, delay: s.d, ease: [0.22, 1, 0.36, 1] }}
            />
          ))}
      </AnimatePresence>
    </motion.span>
  );
}

function Item({ item, active, index }: { item: ChecklistItem; active: boolean; index: number }) {
  return (
    <motion.li
      layout="position" className={styles.item} data-status={item.status} data-active={active || undefined}
      initial={{ opacity: 0, y: 10, filter: "blur(6px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={{ ...SPRING, delay: Math.min(index, 8) * 0.04 }} whileHover={{ x: 3 }} whileTap={{ scale: 0.97 }}
    >
      <Ring item={item} />
      <span className={styles.text}>
        <span className={styles.concept} title={item.concept}>
          {item.concept}
          <motion.span
            className={styles.strike} initial={false} animate={{ scaleX: item.status === "done" ? 1 : 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          />
        </span>
        {item.status === "progress" && <span className={styles.meta}>{item.got}/{item.total} terms</span>}
      </span>
      <AnimatePresence>
        {item.flagged > 0 && (
          <motion.span
            key="f" className={styles.nudge} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}
            transition={SPRING} title="Some terms here were shaky"
          >
            {item.flagged}
          </motion.span>
        )}
      </AnimatePresence>
      {active && <motion.span layoutId="probe-dot" className={styles.probe} transition={SPRING} title="Examiner is probing this" />}
    </motion.li>
  );
}

export function ChecklistPanel() {
  const rubric = useApp((s) => s.rubric);
  const states = useApp((s) => s.keywordStates);
  const inferred = useApp((s) => inferActiveCheckpoint(s.rubric, s.examinerLine));
  const [active, setActive] = useState<string | null>(null);
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (inferred && inferred !== last.current) {
      last.current = inferred;
      setActive(inferred);
    }
  }, [inferred]);
  useEffect(() => {
    if (!rubric) {
      last.current = null;
      setActive(null);
    }
  }, [rubric]);

  const items = useMemo(() => deriveChecklist(rubric, states), [rubric, states]);
  const done = items.filter((i) => i.status === "done").length;
  const total = items.length;

  return (
    <section className={`glass ${styles.panel}`} aria-label="Checklist">
      <header className={styles.head}>
        <div>
          <div className="eyebrow">Checklist</div>
          <div className={`dot-num ${styles.count}`} aria-live="polite">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={done} initial={{ y: 14, opacity: 0, filter: "blur(4px)" }} animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
                exit={{ y: -14, opacity: 0 }} transition={SPRING} style={{ display: "inline-block" }}
              >
                {done}
              </motion.span>
            </AnimatePresence>
            <span className={styles.total}>/{total}</span>
          </div>
        </div>
        <div className={styles.bar}>
          <motion.div className={styles.barFill} initial={false} animate={{ width: total ? `${(done / total) * 100}%` : "0%" }} transition={SPRING} />
        </div>
      </header>
      {total === 0 ? (
        <div className={styles.empty}>
          <motion.div className={styles.emptyIcon} animate={{ y: [0, -4, 0] }} transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4 4 10-10" />
            </svg>
          </motion.div>
          <p>Upload notes or pick a demo to get your checklist.</p>
        </div>
      ) : (
        <ul className={styles.list} data-density={total > 8 ? "tight" : total > 5 ? "compact" : "normal"}>
          {items.map((it, i) => (
            <Item key={it.id} item={it} index={i} active={active === it.id} />
          ))}
        </ul>
      )}
    </section>
  );
}
