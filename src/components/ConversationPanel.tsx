"use client";
import { memo, useEffect, useMemo, useRef, type CSSProperties } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { Rubric } from "@shared/rubric";
import { useApp, type KeywordState, type VoiceState } from "@/lib/store";
import { highlightSpans } from "@/lib/keywords";
import { RevealText, type MarkSpan } from "./conversation/RevealText";
import { buildRows, emphasisFor, EMPHASIS, ghostKey, type BridgeItem, type Row } from "./conversation/rows";
import { prefersReducedMotion, resetClocks, shownWords } from "./conversation/reveal";
import { DustEngine } from "./conversation/dust";
import { useFollowScroll } from "./conversation/useFollowScroll";
import s from "./ConversationPanel.module.css";

/** Rows whose top rises above this line (px below the scroller's top) turn to dust. */
const THRESHOLD = 30;

const STATUS: Record<VoiceState, string> = {
  idle: "Standing by",
  listening: "Listening",
  thinking: "Thinking",
  speaking: "Speaking",
  interrupted: "You cut in",
};

/* ------------------------------------------------------------------ rows */

function Dots({ label }: { label?: string }) {
  return (
    <span className={s.dots} role="img" aria-label={label ?? "Examiner is thinking"}>
      <i />
      <i />
      <i />
    </span>
  );
}

function bridgeSpans(b: BridgeItem, rubric: Rubric | null): MarkSpan[] {
  const out: MarkSpan[] = rubric ? highlightSpans(b.text, rubric) : [];
  const ks = b.keywords
    .filter(Boolean)
    .sort((x, y) => y.length - x.length)
    .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (ks.length) {
    const re = new RegExp(`(${ks.join("|")})`, "gi");
    for (const m of b.text.matchAll(re)) {
      const start = m.index ?? 0;
      const end = start + m[0].length;
      if (!out.some((o) => start < o.end && end > o.start)) out.push({ start, end, keywordId: null });
    }
  }
  return out;
}

function Spark() {
  return (
    <svg className={s.spark} viewBox="0 0 16 16" aria-hidden>
      <path d="M8 1.5c.4 2.9 1.6 4.1 4.5 4.5-2.9.4-4.1 1.6-4.5 4.5-.4-2.9-1.6-4.1-4.5-4.5 2.9-.4 4.1-1.6 4.5-4.5Z" />
      <path d="M12.6 9.6c.2 1.3.7 1.8 2 2-1.3.2-1.8.7-2 2-.2-1.3-.7-1.8-2-2 1.3-.2 1.8-.7 2-2Z" opacity=".7" />
    </svg>
  );
}

interface RowProps {
  row: Row;
  d: number;
  rubric: Rubric | null;
  states: Record<string, KeywordState>;
}

const RowView = memo(function RowView({ row, d, rubric, states }: RowProps) {
  const em = d >= 0 ? EMPHASIS[d] : EMPHASIS[0];
  const style = { "--o": em.o, "--s": em.s } as CSSProperties;
  const common = { "data-row": "", "data-d": Math.max(0, d) };

  switch (row.kind) {
    case "examiner": {
      const { seg } = row;
      return (
        <div {...common} data-ver={`e:${seg.text.length}`} className={`${s.row} ${s.examiner}`} style={style}>
          <p className={s.exText}>
            {seg.text ? <RevealText rowKey={seg.id} text={seg.text} stagger={seg.final ? 30 : 46} /> : <Dots />}
          </p>
        </div>
      );
    }
    case "user": {
      const { seg } = row;
      const firm = shownWords(ghostKey(row.userIndex));
      const sig = seg.keywordIds.map((id) => (states[id] ?? "i")[0]).join("");
      return (
        <div {...common} data-ver={`u:${seg.text.length}:${sig}`} className={`${s.row} ${s.user}`} style={style}>
          <div data-dust-box="" className={firm > 0 ? `${s.bubble} ${s.promoted}` : s.bubble}>
            <RevealText rowKey={seg.id} text={seg.text} spans={highlightSpans(seg.text, rubric)} states={states} stagger={30} firmUpTo={firm} />
          </div>
        </div>
      );
    }
    case "bridge": {
      const b = row.bridge;
      return (
        <div {...common} data-ver={`b:${b.text.length}`} className={`${s.row} ${s.bridgeRow}`} style={style} role="note" aria-label="Say it like this">
          <div data-dust-box="" className={s.bridgeCard} data-latest={row.latest || undefined}>
            <div className={s.bridgeHead}>
              <Spark />
              <RevealText rowKey={`${b.id}:eb`} text="Say it like this" stagger={24} />
            </div>
            <p className={s.bridgeText}>
              <RevealText rowKey={b.id} text={b.text} spans={bridgeSpans(b, rubric)} markKind="bold" stagger={30} />
            </p>
          </div>
        </div>
      );
    }
    case "typing":
      return (
        <div className={`${s.row} ${s.examiner} ${s.typing}`}>
          <Dots />
        </div>
      );
    case "ghost":
      return (
        <div className={`${s.row} ${s.user} ${s.ghost}`} aria-hidden>
          <div className={s.bubble}>
            <RevealText rowKey={row.key} text={row.text} spans={highlightSpans(row.text, rubric)} states={states} stagger={34} />
            <span className={s.caret} />
          </div>
        </div>
      );
  }
});

/* --------------------------------------------------------------- panel */

function Skeleton() {
  return (
    <div className={s.skeleton} aria-label="Connecting to the examiner" role="status">
      <p className={s.skelCaption}>
        <RevealText rowKey="connecting" text="Connecting to your examiner…" stagger={40} />
      </p>
      <span className={s.bar} style={{ width: "74%" }} />
      <span className={s.bar} style={{ width: "52%" }} />
      <span className={`${s.bar} ${s.barRight}`} style={{ width: "44%" }} />
      <span className={s.bar} style={{ width: "63%" }} />
    </div>
  );
}

export function ConversationPanel() {
  const phase = useApp((x) => x.phase);
  const voice = useApp((x) => x.voice);
  const mode = useApp((x) => x.mode);
  const segments = useApp((x) => x.segments);
  const partial = useApp((x) => x.partial);
  const notes = useApp((x) => x.notes);
  const bridge = useApp((x) => x.bridge);
  const rubric = useApp((x) => x.rubric);
  const states = useApp((x) => x.keywordStates);

  const cardRef = useRef<HTMLElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engine = useRef<DustEngine | null>(null);

  const rows = useMemo(
    () => buildRows({ segments, partial, notes, bridge, rubric, voice }),
    [segments, partial, notes, bridge, rubric, voice],
  );
  const emph = useMemo(() => emphasisFor(rows), [rows]);

  const { paused, jump } = useFollowScroll(scrollerRef, contentRef, () => engine.current?.invalidate());

  // new session -> fresh reveal clocks
  useEffect(() => {
    if (segments.length === 0 && !partial) resetClocks();
  }, [segments.length, partial]);

  // particle engine lifecycle
  useEffect(() => {
    const card = cardRef.current;
    const canvas = canvasRef.current;
    const scroller = scrollerRef.current;
    const content = contentRef.current;
    if (!card || !canvas || !scroller || !content) return;
    const eng = new DustEngine(canvas, scroller, content, { threshold: THRESHOLD, reduced: prefersReducedMotion() });
    engine.current = eng;
    const ro = new ResizeObserver(() => eng.resize());
    ro.observe(card);
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMq = (e: MediaQueryListEvent) => eng.setReduced(e.matches);
    mq.addEventListener("change", onMq);
    return () => {
      ro.disconnect();
      mq.removeEventListener("change", onMq);
      eng.destroy();
      engine.current = null;
    };
  }, []);

  // theme switch re-tints the dust
  useEffect(() => {
    const id = requestAnimationFrame(() => engine.current?.readAccent());
    return () => cancelAnimationFrame(id);
  }, [mode]);

  useEffect(() => {
    engine.current?.invalidate();
  }, [rows, emph]);

  // "n new" badge on the jump pill
  const contentCount = segments.length;
  // (idempotent ref bookkeeping: captures the count on the first paused render)
  const pausedAt = useRef<number | null>(null);
  if (!paused) pausedAt.current = null;
  else if (pausedAt.current === null) pausedAt.current = contentCount;
  const fresh = paused ? Math.max(0, contentCount - (pausedAt.current ?? contentCount)) : 0;

  const connecting = phase === "connecting";
  const status = connecting ? "Connecting" : STATUS[voice];
  const empty = rows.length === 0;

  return (
    <section ref={cardRef} className={s.card} data-voice={connecting ? "connecting" : voice} data-browsing={paused || undefined} aria-label="Conversation">
      <header className={s.head}>
        <div className={s.who}>
          <span className={s.orb} aria-hidden />
          <span className={s.title}>{mode === "placement" ? "Panel interviewer" : "External examiner"}</span>
          {rubric?.title && <span className={s.sub}>· {rubric.title}</span>}
        </div>
        <div className={s.status} aria-live="polite">
          <span className={s.statusDot} aria-hidden />
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={status}
              className={s.statusText}
              initial={{ opacity: 0, y: 6, filter: "blur(4px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -6, filter: "blur(4px)" }}
              transition={{ type: "spring", stiffness: 480, damping: 34 }}
            >
              {status}
            </motion.span>
          </AnimatePresence>
        </div>
      </header>

      <div className={s.viewport}>
        <div ref={scrollerRef} className={s.scroller} tabIndex={0} role="log" aria-label="Conversation transcript" aria-live="polite">
          <div ref={contentRef} className={s.content}>
            {empty && connecting && <Skeleton />}
            {empty && !connecting && (
              <div className={s.empty}>
                <p className={s.emptyTitle}>
                  <RevealText rowKey="empty:t" text="Your words will appear here as you speak." stagger={38} />
                </p>
                <p className={s.emptyHint}>
                  <RevealText rowKey="empty:h" text="Take a breath. Answer out loud, in any language." stagger={30} />
                </p>
              </div>
            )}
            {rows.map((r, i) => (
              <RowView key={r.key} row={r} d={emph[i]} rubric={rubric} states={states} />
            ))}
          </div>
        </div>

        <div className={s.pillWrap}>
          <AnimatePresence>
            {paused && !empty && (
              <motion.button
                type="button"
                className={s.pill}
                onClick={jump}
                initial={{ opacity: 0, y: 14, scale: 0.9, filter: "blur(6px)" }}
                animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: 10, scale: 0.92, filter: "blur(6px)" }}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.93 }}
                transition={{ type: "spring", stiffness: 520, damping: 30 }}
              >
                <svg viewBox="0 0 16 16" className={s.pillIcon} aria-hidden>
                  <path d="M8 3v9m0 0-3.5-3.5M8 12l3.5-3.5" />
                </svg>
                Jump to latest
                {fresh > 0 && <span className={s.pillCount}>{fresh > 9 ? "9+" : fresh}</span>}
              </motion.button>
            )}
          </AnimatePresence>
        </div>
      </div>

      <canvas ref={canvasRef} className={s.dust} aria-hidden />
    </section>
  );
}
