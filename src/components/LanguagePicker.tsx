"use client";
import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useApp } from "@/lib/store";
import { SPEECH_LANGUAGES, languageInfo, type ReplyLang } from "@shared/languages";
import { Icon } from "./ui/Icon";
import styles from "./LanguagePicker.module.css";

type Opt = { code: ReplyLang; native: string; name: string };
const OPTIONS: Opt[] = [
  { code: "auto", native: "Auto", name: "Mirror my language" },
  ...SPEECH_LANGUAGES.map((l) => ({ code: l.code, native: l.native, name: l.mix ? `${l.name} · ${l.mix}` : l.name })),
];

/** Examiner reply-language picker. Sent at session start, so it's locked mid-session. */
export function LanguagePicker() {
  const replyLang = useApp((s) => s.replyLang);
  const setReplyLang = useApp((s) => s.setReplyLang);
  const detected = useApp((s) => s.detectedLang);
  const phase = useApp((s) => s.phase);
  const locked = phase === "connecting" || phase === "live" || phase === "flash";
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const listId = useId();

  useEffect(() => {
    if (locked) setOpen(false);
  }, [locked]);

  useEffect(() => {
    if (!open) return;
    const idx = Math.max(0, OPTIONS.findIndex((o) => o.code === replyLang));
    const raf = requestAnimationFrame(() => items.current[idx]?.focus());
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
    // focus only when opening
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const current = replyLang === "auto" ? null : languageInfo(replyLang);
  const label = current ? current.native : detected ? `Auto · ${languageInfo(detected).native}` : "Auto";

  const choose = (code: ReplyLang) => {
    setReplyLang(code);
    setOpen(false);
    trigger.current?.focus();
  };

  const move = (i: number, d: number) => {
    const n = (i + d + OPTIONS.length) % OPTIONS.length;
    items.current[n]?.focus();
  };

  return (
    <div className={styles.root} ref={root}>
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`Examiner reply language: ${current ? current.name : "Auto"}`}
        disabled={locked}
        title={locked ? "Language applies from the next session" : "Examiner reply language"}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="globe" size={16} />
        <span className={styles.value}>{label}</span>
        <motion.span className={styles.chev} animate={{ rotate: open ? 180 : 0 }} transition={{ type: "spring", stiffness: 500, damping: 28 }}>
          <Icon name="chevronDown" size={14} strokeWidth={2} />
        </motion.span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            className={`${styles.pop} glass`}
            initial={{ opacity: 0, y: -8, scale: 0.94, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -6, scale: 0.97, filter: "blur(4px)", transition: { duration: 0.16 } }}
            transition={{ type: "spring", stiffness: 420, damping: 30 }}
          >
            <div className={styles.head}>
              <span className="eyebrow">Examiner speaks</span>
              <span className={styles.hint}>Terms stay in English</span>
            </div>
            <div id={listId} role="listbox" aria-label="Reply language" className={`${styles.grid} scroll-soft`}>
              {OPTIONS.map((o, i) => {
                const sel = o.code === replyLang;
                return (
                  <motion.button
                    key={o.code}
                    ref={(el) => {
                      items.current[i] = el;
                    }}
                    type="button"
                    role="option"
                    aria-selected={sel}
                    data-sel={sel ? 1 : 0}
                    data-auto={o.code === "auto" ? 1 : 0}
                    className={styles.opt}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.02 + i * 0.018, type: "spring", stiffness: 500, damping: 32 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => choose(o.code)}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowDown") {
                        e.preventDefault();
                        move(i, i === 0 ? 1 : 2);
                      } else if (e.key === "ArrowUp") {
                        e.preventDefault();
                        move(i, i <= 2 ? -i : -2);
                      } else if (e.key === "ArrowRight") {
                        e.preventDefault();
                        move(i, 1);
                      } else if (e.key === "ArrowLeft") {
                        e.preventDefault();
                        move(i, -1);
                      } else if (e.key === "Home") {
                        e.preventDefault();
                        items.current[0]?.focus();
                      } else if (e.key === "End") {
                        e.preventDefault();
                        items.current[OPTIONS.length - 1]?.focus();
                      } else if (e.key === "Tab") {
                        setOpen(false);
                      }
                    }}
                  >
                    <span className={styles.native}>
                      {o.code === "auto" && <Icon name="sparkle" size={13} />}
                      {o.native}
                    </span>
                    <span className={styles.name}>{o.code === "auto" && detected ? `Now: ${languageInfo(detected).name}` : o.name}</span>
                    {sel && (
                      <motion.span layoutId="lang-check" className={styles.check} transition={{ type: "spring", stiffness: 500, damping: 30 }}>
                        <Icon name="check" size={11} strokeWidth={2.8} />
                      </motion.span>
                    )}
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
