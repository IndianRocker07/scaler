import dotenv from "dotenv";
import { MODE_CONFIGS } from "../shared/rubric";
import type { Mode, ModeConfig } from "../shared/rubric";

dotenv.config({ quiet: true });

const env = (k: string, d = ""): string => (process.env[k] ?? "").trim() || d;

/** Sarvam Token Factory (DeepSeek) chat endpoint, v2 API. */
const llmBase = env("SARVAM_LLM_BASE_URL", "https://api.sarvam.ai/v2").replace(/\/+$/, "");

export const config = {
  get apiKey(): string {
    return env("SARVAM_API_KEY");
  },
  /** Key for LLM calls; SARVAM_TOKEN_FACTORY_KEY if set, else SARVAM_API_KEY. */
  get llmApiKey(): string {
    return env("SARVAM_TOKEN_FACTORY_KEY") || env("SARVAM_API_KEY");
  },
  port: Number(env("RELAY_PORT", "8787")),
  /** Live-turn model: interactive flash endpoint (vendor claims ~200 tok/s). Rubric uses the standard tier. */
  llmModel: env("SARVAM_LLM_MODEL", "deepseekv4.1-flash-1017-interactive"),
  rubricModel: env("SARVAM_RUBRIC_MODEL", "deepseekv4.1-flash-1017"),
  bulbulModel: env("BULBUL_MODEL", "bulbul:v4-flash"),
  fallbackBulbulModel: "bulbul:v3",
  speakerViva: env("SARVAM_TTS_SPEAKER_VIVA", "simran_en_customer"),
  speakerPlacement: env("SARVAM_TTS_SPEAKER_PLACEMENT", "shubh_en_customer"),
  /** bulbul:v3 speakers used when the v4 model/speaker is rejected. */
  fallbackSpeakers: { viva: "priya", placement: "rahul" } as Record<Mode, string>,
  /** Extra allowed browser origins (comma-separated RELAY_ALLOWED_ORIGINS). Any localhost port is always allowed. */
  allowedOrigins: env("RELAY_ALLOWED_ORIGINS")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean),
  sttUrl: env("SARVAM_STT_URL", "wss://api.sarvam.ai/speech-to-text-realtime/ws"),
  ttsUrl: env("SARVAM_TTS_URL", "wss://api.sarvam.ai/text-to-speech/ws"),
  llmUrl: `${llmBase}/chat/completions`,
  rubricMaxChars: 24000,
};

const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

/** Dev on any localhost port (Next picks 3001+ when 3000 is busy), plus explicitly configured origins. */
export function isAllowedOrigin(origin: string): boolean {
  return LOCAL_ORIGIN.test(origin) || config.allowedOrigins.includes(origin);
}

export function speakerFor(mode: Mode): string {
  return mode === "viva" ? config.speakerViva : config.speakerPlacement;
}

export function modeConfig(mode: Mode): ModeConfig {
  return MODE_CONFIGS[mode];
}

export function log(scope: string, ...args: unknown[]): void {
  console.log(`[${new Date().toISOString().slice(11, 23)}] [${scope}]`, ...args);
}
