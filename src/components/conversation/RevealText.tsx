"use client";
import { memo, type CSSProperties, type ReactNode } from "react";
import type { KeywordState } from "@/lib/store";
import { planWords } from "./reveal";
import s from "../ConversationPanel.module.css";

export interface MarkSpan {
  start: number;
  end: number;
  keywordId: string | null;
}

interface Props {
  /** stable id of the row (keys the reveal clock) */
  rowKey: string;
  text: string;
  spans?: MarkSpan[];
  /** "hl" = keyword highlighter sweep (coloured by state); "bold" = canonical keyword emphasis (bridge card) */
  markKind?: "hl" | "bold";
  states?: Record<string, KeywordState>;
  /** ms between words */
  stagger?: number;
  /** first N words "firm up" from ghost instead of revealing */
  firmUpTo?: number;
}

const WS = /(\s+)/;

/** Splits text into word spans (+ keyword marks) that each animate in with the lyric reveal. */
export const RevealText = memo(function RevealText({ rowKey, text, spans, markKind = "hl", states, stagger = 32, firmUpTo = 0 }: Props) {
  // 1) cut text into plain / keyword pieces
  const pieces: { text: string; kw: string | null }[] = [];
  let at = 0;
  for (const sp of [...(spans ?? [])].sort((a, b) => a.start - b.start)) {
    if (sp.start < at || sp.end <= sp.start) continue;
    if (sp.start > at) pieces.push({ text: text.slice(at, sp.start), kw: null });
    pieces.push({ text: text.slice(sp.start, sp.end), kw: sp.keywordId ?? "" });
    at = sp.end;
  }
  if (at < text.length) pieces.push({ text: text.slice(at), kw: null });

  // 2) count words to get their (stable) delays
  let total = 0;
  for (const p of pieces) for (const t of p.text.split(WS)) if (t && !WS.test(t)) total++;
  const plan = planWords(rowKey, total, stagger, firmUpTo);

  // 3) render
  let wi = 0;
  const out: ReactNode[] = [];
  pieces.forEach((p, pi) => {
    const nodes: ReactNode[] = [];
    let firstDelay = -1;
    p.text.split(WS).forEach((t) => {
      if (!t) return;
      if (WS.test(t)) {
        nodes.push(" ");
        return;
      }
      const i = wi++;
      const d = plan.delays[i] ?? 0;
      if (firstDelay < 0) firstDelay = d;
      const firm = i < plan.firm;
      nodes.push(
        <span key={`w${i}`} data-w="" className={firm ? `${s.w} ${s.firm}` : s.w} style={{ "--d": `${d}ms` } as CSSProperties}>
          {t}
        </span>,
      );
    });
    if (p.kw === null) {
      out.push(...nodes);
    } else if (markKind === "bold") {
      out.push(
        <strong key={`m${pi}`} data-hl="" data-state="hit" className={s.bold} style={{ "--hd": `${Math.max(0, firstDelay) + 260}ms` } as CSSProperties}>
          {nodes}
        </strong>,
      );
    } else {
      const st = (p.kw && states?.[p.kw]) || "idle";
      out.push(
        <mark key={`m${pi}`} data-hl="" data-state={st} className={s.hl} style={{ "--hd": `${Math.max(0, firstDelay) + 280}ms` } as CSSProperties}>
          {nodes}
        </mark>,
      );
    }
  });
  return <>{out}</>;
});
