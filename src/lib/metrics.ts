import { FILLERS, type Rubric } from "@shared/rubric";
import type { KeywordState, Scorecard, SessionMetrics } from "./store";

const FILLER_SET = FILLERS.map((f) => f.split(" "));

/** Count filler tokens/phrases; returns total and per-filler counts. */
export function countFillers(text: string): { count: number; fillers: Record<string, number> } {
  const toks = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const fillers: Record<string, number> = {};
  let count = 0;
  for (let i = 0; i < toks.length; i++) {
    let hit: string[] | null = null;
    for (const f of FILLER_SET) {
      if (f.every((w, j) => toks[i + j] === w) && (!hit || f.length > hit.length)) hit = f;
    }
    if (hit) {
      const key = hit.join(" ");
      fillers[key] = (fillers[key] ?? 0) + 1;
      count++;
      i += hit.length - 1;
    }
  }
  return { count, fillers };
}

export function mergeFillers(m: SessionMetrics, text: string): Pick<SessionMetrics, "fillerCount" | "fillers"> {
  const r = countFillers(text);
  const fillers = { ...m.fillers };
  for (const [k, v] of Object.entries(r.fillers)) fillers[k] = (fillers[k] ?? 0) + v;
  return { fillerCount: m.fillerCount + r.count, fillers };
}

export function computeScorecard(s: {
  rubric: Rubric;
  keywordStates: Record<string, KeywordState>;
  metrics: SessionMetrics;
  startedAt: number | null;
}, now = Date.now()): Scorecard {
  const { rubric, keywordStates } = s;
  const hit: string[] = [], missed: string[] = [], flagged: string[] = [];
  let tot = 0, got = 0;
  for (const k of rubric.keywords) {
    const st = keywordStates[k.id] ?? "idle";
    tot += k.weight;
    if (st === "hit" || st === "verified") { hit.push(k.id); got += k.weight; }
    else if (st === "flagged") flagged.push(k.id);
    else missed.push(k.id);
  }
  const hitSet = new Set(hit);
  const covered = rubric.checkpoints.filter((c) => c.keywordIds.length > 0 && c.keywordIds.filter((id) => hitSet.has(id)).length / c.keywordIds.length >= 0.5).length;
  return {
    hitRate: tot ? got / tot : 0,
    keywordsHit: hit,
    keywordsMissed: missed,
    keywordsFlagged: flagged,
    checkpointsCovered: covered,
    checkpointsTotal: rubric.checkpoints.length,
    metrics: s.metrics,
    durationMs: s.startedAt ? Math.max(0, now - s.startedAt) : 0,
  };
}
