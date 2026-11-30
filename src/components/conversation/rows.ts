import type { Rubric } from "@shared/rubric";
import type { BridgeCard, Note, TranscriptSegment, VoiceState } from "@/lib/store";

export interface BridgeItem {
  id: string;
  said: string;
  text: string;
  /** canonical keyword strings to bold */
  keywords: string[];
  at: number;
}

export type Row =
  | { kind: "examiner"; key: string; seg: TranscriptSegment }
  | { kind: "user"; key: string; seg: TranscriptSegment; userIndex: number }
  | { kind: "bridge"; key: string; bridge: BridgeItem; latest: boolean }
  | { kind: "typing"; key: string }
  | { kind: "ghost"; key: string; text: string };

/** Emphasis by distance from the active (latest) line — Apple-Music-style recession. */
export const EMPHASIS = [
  { o: 1, s: 1 },
  { o: 0.6, s: 0.975 },
  { o: 0.42, s: 0.962 },
  { o: 0.3, s: 0.95 },
] as const;

export const ghostKey = (userIndex: number) => `ghost:${userIndex}`;

function collectBridges(notes: Note[], bridge: BridgeCard | null, rubric: Rubric | null): { items: BridgeItem[]; latestId: string | null } {
  const canon = (id: string) => rubric?.keywords.find((k) => k.id === id)?.canonical;
  const items: BridgeItem[] = [];
  let latestId: string | null = null;
  for (const n of notes) {
    if (n.kind !== "bridge") continue;
    items.push({
      id: n.id,
      said: n.said ?? "",
      text: n.text,
      keywords: n.keywordIds.map(canon).filter((x): x is string => !!x),
      at: n.at,
    });
  }
  if (bridge) {
    const match = [...items].reverse().find((b) => b.text === bridge.sayItLike && b.said === bridge.said);
    if (match) {
      latestId = match.id;
      if (!match.keywords.length) match.keywords = bridge.keywords;
    } else {
      items.push({ id: bridge.id, said: bridge.said, text: bridge.sayItLike, keywords: bridge.keywords, at: bridge.at });
      latestId = bridge.id;
    }
  }
  return { items, latestId };
}

export function buildRows(args: {
  segments: TranscriptSegment[];
  partial: string;
  notes: Note[];
  bridge: BridgeCard | null;
  rubric: Rubric | null;
  voice: VoiceState;
}): Row[] {
  const { segments, partial, notes, bridge, rubric, voice } = args;
  const { items: bridges, latestId } = collectBridges(notes, bridge, rubric);

  // anchor each bridge to the user line it rewrites
  const anchored = new Map<string, BridgeItem[]>();
  const loose: BridgeItem[] = [];
  for (const b of bridges) {
    let anchor: TranscriptSegment | undefined;
    let fallback: TranscriptSegment | undefined;
    for (const s of segments) {
      if (s.speaker !== "user" || s.at > b.at + 50) continue;
      fallback = s;
      if (s.text === b.said) anchor = s;
    }
    const a = anchor ?? fallback;
    if (a) anchored.set(a.id, [...(anchored.get(a.id) ?? []), b]);
    else loose.push(b);
  }

  const rows: Row[] = [];
  let userIndex = 0;
  for (const seg of segments) {
    if (seg.speaker === "examiner") {
      rows.push({ kind: "examiner", key: seg.id, seg });
    } else {
      rows.push({ kind: "user", key: seg.id, seg, userIndex: userIndex++ });
      for (const b of anchored.get(seg.id) ?? []) rows.push({ kind: "bridge", key: b.id, bridge: b, latest: b.id === latestId });
    }
  }
  for (const b of loose) rows.push({ kind: "bridge", key: b.id, bridge: b, latest: b.id === latestId });

  const last = segments[segments.length - 1];
  if (voice === "thinking" && (!last || last.speaker === "user")) rows.push({ kind: "typing", key: "typing" });
  if (partial.trim()) rows.push({ kind: "ghost", key: ghostKey(userIndex), text: partial });
  return rows;
}

/** Distance-from-active (0 = active line) for each row; ghost/typing rows get -1 (own styling). */
export function emphasisFor(rows: Row[]): number[] {
  let active = -1;
  for (let i = rows.length - 1; i >= 0; i--) {
    const k = rows[i].kind;
    if (k === "examiner" || k === "user" || k === "bridge") { active = i; break; }
  }
  return rows.map((r, i) => (r.kind === "ghost" || r.kind === "typing" ? -1 : Math.min(EMPHASIS.length - 1, Math.max(0, active - i))));
}
