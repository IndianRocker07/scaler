import type { Checkpoint, Rubric } from "@shared/rubric";
import type { KeywordState } from "./store";

export type ItemStatus = "todo" | "progress" | "done";

export interface ChecklistItem {
  id: string;
  concept: string;
  status: ItemStatus;
  got: number;
  total: number;
  flagged: number;
}

const isDone = (s: KeywordState | undefined) => s === "hit" || s === "verified";

export function deriveItem(c: Checkpoint, states: Record<string, KeywordState>): ChecklistItem {
  const ids = c.keywordIds ?? [];
  const got = ids.filter((id) => isDone(states[id])).length;
  const flagged = ids.filter((id) => states[id] === "flagged").length;
  const status: ItemStatus = ids.length > 0 && got / ids.length >= 0.5 ? "done" : got > 0 ? "progress" : "todo";
  return { id: c.id, concept: c.concept, status, got, total: ids.length, flagged };
}

export function deriveChecklist(rubric: Rubric | null, states: Record<string, KeywordState>): ChecklistItem[] {
  return rubric ? rubric.checkpoints.map((c) => deriveItem(c, states)) : [];
}

const tokens = (t: string) => (t.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);

/** Infer which checkpoint the latest examiner line is probing; null if not confident. */
export function inferActiveCheckpoint(rubric: Rubric | null, line: string): string | null {
  if (!rubric || line.trim().length < 12) return null;
  const lt = new Set(tokens(line));
  let best: string | null = null;
  let bestScore = 0;
  for (const p of rubric.probes) {
    const pt = tokens(p.question);
    if (!pt.length) continue;
    const score = pt.filter((w) => lt.has(w)).length / pt.length;
    if (score > bestScore) { bestScore = score; best = p.checkpointId; }
  }
  return bestScore >= 0.45 ? best : null;
}
