"use client";
import { create } from "zustand";
import type { Mode, Plan, Rubric } from "@shared/rubric";
import type { ReplyLang, SpeechLang } from "@shared/languages";

export type SessionPhase = "setup" | "connecting" | "live" | "scorecard" | "flash";
export type VoiceState = "idle" | "listening" | "thinking" | "speaking" | "interrupted";
export type KeywordState = "idle" | "hit" | "verified" | "flagged";

export interface TranscriptSegment {
  id: string;
  speaker: "user" | "examiner";
  text: string;
  final: boolean;
  /** keyword ids matched inside this segment (for inline highlighting) */
  keywordIds: string[];
  at: number; // ms epoch
}

export interface BridgeCard {
  id: string;
  said: string; // what the user actually said (vernacular / non-canonical)
  sayItLike: string; // english_bridge from LLM
  keywords: string[]; // canonical keywords to bold
  at: number;
}

/** One entry in the right-hand "Highlights & notes" feed. Newest last. */
export interface Note {
  id: string;
  /** hit = keyword used correctly, flag = misused/bluffed, bridge = vernacular -> English rewrite */
  kind: "hit" | "flag" | "bridge";
  /** Display text: the canonical term (hit/flag) or the English bridge sentence. */
  text: string;
  /** What the student actually said (bridge only). */
  said?: string;
  keywordIds: string[];
  at: number;
}

export interface SessionMetrics {
  fillerCount: number;
  fillers: Record<string, number>;
  hesitationPauses: number;
  userTalkMs: number;
  turns: number;
  bridgesShown: number;
  lastTtftMs: number | null;
  lastFirstAudioMs: number | null;
}

export interface Scorecard {
  hitRate: number; // weighted 0..1
  keywordsHit: string[]; // ids
  keywordsMissed: string[]; // ids
  keywordsFlagged: string[]; // ids
  checkpointsCovered: number;
  checkpointsTotal: number;
  metrics: SessionMetrics;
  durationMs: number;
}

export interface FlashState {
  endsAt: number; // ms epoch
  targetIds: string[];
  clearedIds: string[];
}

export interface ServerInfo {
  status: "checking" | "ok" | "no_key" | "unreachable";
  keys?: { sarvam: boolean; llm: boolean };
  /** true while auto-polling an unreachable relay (booting / waking up). */
  retrying?: boolean;
}

export interface AppState {
  mode: Mode;
  plan: Plan;
  rubric: Rubric | null;
  phase: SessionPhase;
  voice: VoiceState;
  micLevel: number; // 0..1, updated ~30fps
  ttsLevel: number; // 0..1
  keywordStates: Record<string, KeywordState>; // by keyword id
  segments: TranscriptSegment[];
  partial: string; // live user partial transcript
  examinerLine: string; // current examiner caption (streaming)
  bridge: BridgeCard | null;
  metrics: SessionMetrics;
  startedAt: number | null;
  scorecard: Scorecard | null;
  flash: FlashState | null;
  error: string | null;
  upgradeOpen: boolean;
  /** User preference for the examiner's explanation language (persisted). */
  replyLang: ReplyLang;
  /** Last language detected in the student's speech (STT), if supported for speech. */
  detectedLang: SpeechLang | null;
  /** Language the examiner is currently speaking in (from tts_start). */
  speakingLang: SpeechLang | null;
  /** Highlights & notes feed (right panel). */
  notes: Note[];
  /** Relay health (key configured / reachable). */
  server: ServerInfo;

  set: (p: Partial<AppState>) => void;
  setMode: (m: Mode) => void; // gated: placement on free plan opens upgrade sheet
  setPlan: (p: Plan) => void;
  setReplyLang: (l: ReplyLang) => void;
  setKeywordState: (id: string, s: KeywordState) => void;
  resetSession: () => void;
}

export const emptyMetrics = (): SessionMetrics => ({
  fillerCount: 0, fillers: {}, hesitationPauses: 0, userTalkMs: 0, turns: 0, bridgesShown: 0, lastTtftMs: null, lastFirstAudioMs: null,
});

const LS_MODE = "grill.mode";
const LS_PLAN = "grill.plan";
const LS_LANG = "grill.replyLang";
const read = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

export const useApp = create<AppState>((set, get) => ({
  mode: "viva",
  plan: "free",
  rubric: null,
  phase: "setup",
  voice: "idle",
  micLevel: 0,
  ttsLevel: 0,
  keywordStates: {},
  segments: [],
  partial: "",
  examinerLine: "",
  bridge: null,
  metrics: emptyMetrics(),
  startedAt: null,
  scorecard: null,
  flash: null,
  error: null,
  upgradeOpen: false,
  replyLang: "auto",
  detectedLang: null,
  speakingLang: null,
  notes: [],
  server: { status: "checking" },

  set: (p) => set(p),
  setMode: (m) => {
    const s = get();
    if (s.phase !== "setup" && s.phase !== "scorecard") return; // no switching mid-session
    if (m === "placement" && s.plan === "free") { set({ upgradeOpen: true }); return; }
    write(LS_MODE, m);
    set({ mode: m, rubric: s.rubric?.mode === m ? s.rubric : null });
  },
  setPlan: (p) => { write(LS_PLAN, p); set({ plan: p }); },
  setReplyLang: (l) => { write(LS_LANG, l); set({ replyLang: l }); },
  setKeywordState: (id, ks) => set((s) => ({ keywordStates: { ...s.keywordStates, [id]: ks } })),
  resetSession: () => set({
    phase: "setup", voice: "idle", keywordStates: {}, segments: [], partial: "", examinerLine: "", bridge: null,
    metrics: emptyMetrics(), startedAt: null, scorecard: null, flash: null, error: null,
    detectedLang: null, speakingLang: null, notes: [],
  }),
}));

/** Call once on client mount to restore persisted mode/plan. */
export function hydrateFromStorage() {
  const plan = (read(LS_PLAN) as Plan | null) ?? "free";
  let mode = (read(LS_MODE) as Mode | null) ?? "viva";
  if (mode === "placement" && plan === "free") mode = "viva";
  const replyLang = (read(LS_LANG) as ReplyLang | null) ?? "auto";
  useApp.setState({ plan, mode, replyLang });
}
