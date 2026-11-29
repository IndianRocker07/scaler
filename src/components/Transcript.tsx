"use client";
import { useEffect, useMemo, useRef } from "react";
import { useApp, type TranscriptSegment } from "@/lib/store";
import type { Rubric } from "@shared/rubric";
import { highlightSpans } from "@/lib/keywords";
import { Window } from "./Window";

function Segment({ seg, rubric }: { seg: TranscriptSegment; rubric: Rubric | null }) {
  const states = useApp((s) => s.keywordStates);
  const parts = useMemo(() => {
    if (!rubric || seg.speaker !== "user") return [{ text: seg.text, id: null as string | null }];
    const spans = [...highlightSpans(seg.text, rubric)].sort((a, b) => a.start - b.start);
    const out: { text: string; id: string | null }[] = [];
    let at = 0;
    for (const sp of spans) {
      if (sp.start < at) continue;
      if (sp.start > at) out.push({ text: seg.text.slice(at, sp.start), id: null });
      out.push({ text: seg.text.slice(sp.start, sp.end), id: sp.keywordId });
      at = sp.end;
    }
    if (at < seg.text.length) out.push({ text: seg.text.slice(at), id: null });
    return out;
  }, [seg.text, seg.speaker, rubric]);

  const examiner = seg.speaker === "examiner";
  return (
    <div style={{ marginBottom: 14, display: "grid", gridTemplateColumns: "76px 1fr", gap: 10, alignItems: "baseline" }}>
      <span className="f-display" style={{ fontSize: 10, color: examiner ? "var(--ds-muted)" : "var(--ds-fg)" }}>
        {examiner ? "EXAMINER" : "YOU"}
      </span>
      <p style={{ margin: 0, fontSize: 20, lineHeight: 1.45, color: "var(--ds-fg)", fontStyle: examiner ? "italic" : "normal" }}>
        {parts.map((p, i) =>
          p.id ? (
            <mark key={i} className="hl" data-state={states[p.id] ?? "hit"}>
              {p.text}
            </mark>
          ) : (
            <span key={i}>{p.text}</span>
          ),
        )}
      </p>
    </div>
  );
}

export function Transcript() {
  const segments = useApp((s) => s.segments);
  const partial = useApp((s) => s.partial);
  const rubric = useApp((s) => s.rubric);
  const phase = useApp((s) => s.phase);
  const ref = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);

  useEffect(() => {
    const el = ref.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [segments, partial]);

  const wordCount = segments
    .filter((s) => s.speaker === "user")
    .reduce((a, s) => a + s.text.split(/\s+/).filter(Boolean).length, 0);

  return (
    <Window
      title="Transcript.log"
      status={
        <>
          <span>{segments.length} lines</span>
          <span>{wordCount} words from you</span>
        </>
      }
      bodyClassName="!p-0"
    >
      <div
        ref={ref}
        onScroll={(e) => {
          const el = e.currentTarget;
          pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
        style={{ height: "min(52vh, 480px)", overflowY: "auto", padding: 16 }}
        tabIndex={0}
        role="log"
        aria-label="Live transcript"
      >
        {segments.length === 0 && !partial && (
          <p style={{ margin: 0, color: "var(--ds-muted)", fontSize: 18 }}>
            {phase === "connecting" ? "Connecting to the examiner..." : "Say something. Your words will show up here as you speak."}
          </p>
        )}
        {segments.map((s) => (
          <Segment key={s.id} seg={s} rubric={rubric} />
        ))}
        {partial && (
          <div style={{ display: "grid", gridTemplateColumns: "76px 1fr", gap: 10, alignItems: "baseline" }}>
            <span className="f-display" style={{ fontSize: 10 }}>
              YOU
            </span>
            <p style={{ margin: 0, fontSize: 20, lineHeight: 1.45, color: "var(--ds-muted)" }}>
              {partial}
              <span className="caret" aria-hidden />
            </p>
          </div>
        )}
      </div>
    </Window>
  );
}
