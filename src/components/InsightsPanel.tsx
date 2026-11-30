"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useApp, type KeywordState, type Note } from "@/lib/store";
import type { Keyword } from "@shared/rubric";
import { KeywordChip } from "./KeywordChip";
import styles from "./InsightsPanel.module.css";

const SPRING = { type: "spring", stiffness: 380, damping: 26 } as const;
const REVEAL = {
  initial: { opacity: 0, y: 12, filter: "blur(8px)" },
  animate: { opacity: 1, y: 0, filter: "blur(0px)" },
  transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] as const },
};

/** Bold canonical keywords inside a sentence. */
function boldKeywords(text: string, terms: string[]): ReactNode {
  const list = terms.filter(Boolean).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!list.length) return text;
  const re = new RegExp(`(${list.join("|")})`, "gi");
  return text.split(re).map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part));
}

const TILTS = [-1, 0.8, -0.6, 1.1, -0.8, 0.6];
function tiltFor(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return TILTS[Math.abs(h) % TILTS.length];
}
const HOVER = { rotate: 0, y: -3, scale: 1.02, transition: { type: "spring", stiffness: 420, damping: 18 } } as const;

function NoteCard({ note }: { note: Note }) {
  const keywords = useApp((s) => s.rubric?.keywords);
  const terms = useMemo(
    () => note.keywordIds.map((id) => keywords?.find((k) => k.id === id)?.canonical ?? "").filter(Boolean),
    [note.keywordIds, keywords],
  );
  const tilt = tiltFor(note.id);
  const anim = { ...REVEAL.animate, rotate: tilt };
  const init = { ...REVEAL.initial, rotate: tilt };
  if (note.kind === "bridge") {
    return (
      <motion.li layout="position" {...REVEAL} initial={init} animate={anim} whileHover={HOVER} className={`${styles.note} ${styles.bridge}`}>
        {note.said && <div className={styles.said}>&ldquo;{note.said}&rdquo;</div>}
        <div className={styles.say}>
          <span className={styles.sayLbl}>Say</span>
          <span>{boldKeywords(note.text, terms)}</span>
        </div>
      </motion.li>
    );
  }
  const hit = note.kind === "hit";
  return (
    <motion.li layout="position" {...REVEAL} initial={init} animate={anim} whileHover={HOVER} className={`${styles.note} ${hit ? styles.hit : styles.flag}`}>
      <span className={styles.mark} aria-hidden>{hit ? "✓" : "!"}</span>
      <span>
        {hit ? <>used <b>{note.text}</b></> : <><b>{note.text}</b> &mdash; shaky, revisit</>}
      </span>
    </motion.li>
  );
}

/** Shows as many chips as fit the allotted height; the rest collapse into a "+N more" chip that opens a popover. */
function FitChips({ keywords, states }: { keywords: Keyword[]; states: Record<string, KeywordState> }) {
  const ref = useRef<HTMLDivElement>(null);
  const [limit, setLimit] = useState<number | null>(null); // null = measure with everything rendered
  const [open, setOpen] = useState(false);
  const sig = keywords.map((k) => k.id).join("|");

  // re-measure whenever the keyword set or the box size changes
  useLayoutEffect(() => setLimit(null), [sig]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let w = el.clientWidth;
    let h = el.parentElement?.clientHeight ?? 0;
    const ro = new ResizeObserver(() => {
      const nw = el.clientWidth;
      const nh = el.parentElement?.clientHeight ?? 0;
      if (nw !== w || nh !== h) {
        w = nw;
        h = nh;
        setLimit(null);
      }
    });
    ro.observe(el);
    if (el.parentElement) ro.observe(el.parentElement);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const kids = Array.from(el.children) as HTMLElement[];
    const bottom = el.clientHeight - 1;
    if (limit === null) {
      const idx = kids.findIndex((c) => c.offsetTop + c.offsetHeight > bottom);
      if (idx >= 0) setLimit(Math.max(0, idx - 1));
    } else if (limit > 0) {
      const last = kids[kids.length - 1];
      if (last && last.offsetTop + last.offsetHeight > bottom) setLimit(limit - 1);
    }
  });

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const down = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (!t.closest("[data-chip-pop]") && !t.closest("[data-chip-more]")) setOpen(false);
    };
    window.addEventListener("keydown", esc);
    window.addEventListener("pointerdown", down);
    return () => {
      window.removeEventListener("keydown", esc);
      window.removeEventListener("pointerdown", down);
    };
  }, [open]);

  const shown = limit === null ? keywords : keywords.slice(0, limit);
  const hidden = keywords.length - shown.length;
  const toggle = useCallback(() => setOpen((o) => !o), []);
  return (
    <>
      <div ref={ref} role="list" aria-label="Rubric keywords" className={`${styles.chips} ${limit === null ? styles.measure : ""}`}>
        {shown.map((k) => (
          <KeywordChip key={k.id} keyword={k} state={(states[k.id] ?? "idle")} />
        ))}
        {hidden > 0 && (
          <button type="button" className={styles.more} data-chip-more="" aria-expanded={open} onClick={toggle}>
            {open ? "Close" : `+${hidden} more`}
          </button>
        )}
      </div>
      {open && hidden > 0 && (
        <div className={styles.pop} data-chip-pop="" role="dialog" aria-label="All keywords">
          {keywords.map((k) => (
            <KeywordChip key={k.id} keyword={k} state={(states[k.id] ?? "idle")} />
          ))}
        </div>
      )}
    </>
  );
}

export function InsightsPanel() {
  const rubric = useApp((s) => s.rubric);
  const states = useApp((s) => s.keywordStates);
  const notes = useApp((s) => s.notes);
  const phase = useApp((s) => s.phase);
  const flash = useApp((s) => s.flash);
  const scorecard = useApp((s) => s.scorecard);

  const keywordById = useMemo(() => new Map((rubric?.keywords ?? []).map((k) => [k.id, k])), [rubric]);
  const ordered = useMemo(() => [...notes].reverse(), [notes]);
  const hitCount = rubric ? rubric.keywords.filter((k) => states[k.id] === "hit" || states[k.id] === "verified").length : 0;

  const special = (() => {
    if (phase === "flash" && flash) {
      return {
        title: "Flash targets",
        ids: flash.targetIds,
        done: new Set(flash.clearedIds),
      };
    }
    if (phase === "scorecard" && scorecard) {
      return { title: "Revise these", ids: scorecard.keywordsMissed, done: null };
    }
    return null;
  })();

  return (
    <aside className={`glass ${styles.panel}`} aria-label="Insights">
      <header className={styles.head}>
        <div className="eyebrow">Keywords</div>
        {rubric && (
          <div className={`dot-num ${styles.count}`}>
            {hitCount}<span>/{rubric.keywords.length}</span>
          </div>
        )}
      </header>

      {!rubric ? (
        <div className={styles.empty}>
          <motion.div className={styles.emptyIcon} animate={{ rotate: [0, 8, -8, 0] }} transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
            </svg>
          </motion.div>
          <p>Key terms and live notes will show up here.</p>
        </div>
      ) : (
        <>
          {special ? (
            <section className={styles.special}>
              <div className={`eyebrow ${styles.specialTitle}`}>{special.title}</div>
              {special.ids.length === 0 ? (
                <p className={styles.muted}>Nothing missed. Nice.</p>
              ) : (
                <ul className={styles.targets}>
                  {special.ids.map((id) => {
                    const k = keywordById.get(id);
                    if (!k) return null;
                    const cleared = special.done?.has(id);
                    return (
                      <motion.li key={id} layout className={styles.target} data-cleared={cleared || undefined} whileTap={{ scale: 0.96 }} transition={SPRING}>
                        <span className={styles.tick}>{cleared ? "✓" : ""}</span>
                        {k.canonical}
                      </motion.li>
                    );
                  })}
                </ul>
              )}
            </section>
          ) : (
            <FitChips keywords={rubric.keywords} states={states} />
          )}

          <div className={styles.divider} />
          <div className="eyebrow">Highlights &amp; notes</div>
          <ul className={styles.feed}>
            <AnimatePresence initial={false}>
              {ordered.map((n) => (
                <NoteCard key={n.id} note={n} />
              ))}
            </AnimatePresence>
            {ordered.length === 0 && <li className={styles.muted}>Wins and tips appear as you talk.</li>}
          </ul>
        </>
      )}
    </aside>
  );
}
