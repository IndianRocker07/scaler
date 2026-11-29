import type { Mode } from "./rubric";

/** Client → relay JSON messages. Binary client frames = PCM16 LE, 16 kHz, mono, ~100 ms. */
export type ClientMsg =
  | { type: "start"; mode: Mode; rubricId: string; language?: string }
  | { type: "barge_in" }
  | { type: "flash_grill"; keywords: string[] }
  | { type: "end" };

export type CancelReason = "barge_in" | "error";

/** Relay → client JSON messages. Binary relay frames = TTS PCM16 LE mono at tts_start.sampleRate (current turn only). */
export type ServerMsg =
  | { type: "ready"; sessionId: string }
  | { type: "stt_partial"; text: string }
  | { type: "stt_final"; text: string; startMs: number; endMs: number }
  | { type: "vad"; event: "speech_start" | "speech_end" }
  | { type: "turn_start"; turnId: string }
  | { type: "ui_state"; turnId: string; hit_keywords: string[]; flagged_keywords: string[]; english_bridge: string }
  | { type: "examiner_delta"; turnId: string; text: string }
  | { type: "tts_start"; turnId: string; sampleRate: number }
  | { type: "tts_end"; turnId: string }
  | { type: "turn_cancel"; turnId: string; reason: CancelReason }
  | { type: "metrics"; turnId: string; ttftMs: number; firstAudioMs: number }
  | { type: "error"; message: string; fatal?: boolean };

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
