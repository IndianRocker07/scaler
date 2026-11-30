import type { Mode } from "./rubric";
import type { ReplyLang } from "./languages";

/** Client → relay JSON messages. Binary client frames = PCM16 LE, 16 kHz, mono, ~100 ms. */
export type ClientMsg =
  /**
   * language: STT language hint ("auto" default — always listens multilingually).
   * replyLang: language the examiner explains/coaches in. "auto" = follow the student's detected language.
   * Canonical technical terms, model answers and english_bridge are ALWAYS English regardless.
   */
  | { type: "start"; mode: Mode; rubricId: string; language?: string; replyLang?: ReplyLang }
  | { type: "barge_in" }
  | { type: "flash_grill"; keywords: string[] }
  | { type: "end" };

export type CancelReason = "barge_in" | "error";

/** Relay → client JSON messages. Binary relay frames = TTS PCM16 LE mono at tts_start.sampleRate (current turn only). */
export type ServerMsg =
  | { type: "ready"; sessionId: string }
  | { type: "stt_partial"; text: string }
  /** language: BCP-47-ish code detected by STT for this utterance (e.g. "hi-IN"), when known. */
  | { type: "stt_final"; text: string; startMs: number; endMs: number; language?: string }
  | { type: "vad"; event: "speech_start" | "speech_end" }
  | { type: "turn_start"; turnId: string }
  | { type: "ui_state"; turnId: string; hit_keywords: string[]; flagged_keywords: string[]; english_bridge: string }
  | { type: "examiner_delta"; turnId: string; text: string }
  /** lang: the TTS language_code this turn is being voiced in (e.g. "kn-IN"). */
  | { type: "tts_start"; turnId: string; sampleRate: number; lang?: string }
  | { type: "tts_end"; turnId: string }
  | { type: "turn_cancel"; turnId: string; reason: CancelReason }
  | { type: "metrics"; turnId: string; ttftMs: number; firstAudioMs: number }
  | { type: "error"; message: string; fatal?: boolean; code?: string };

/** The JSON header the LLM must emit first on every turn. */
export interface UiStateHeader {
  hit_keywords: string[];
  flagged_keywords: string[];
  english_bridge: string;
}

export const STT_SAMPLE_RATE = 16000;
export const TTS_SAMPLE_RATE = 24000;
export const RELAY_HTTP_ROUTES = {
  rubric: "/api/rubric",
  demo: "/api/rubric/demo",
  health: "/health",
} as const;
