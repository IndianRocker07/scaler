export type Mode = "viva" | "placement";
export type Plan = "free" | "pro";

export interface Keyword {
  id: string; // k1..kn, stable
  canonical: string; // lowercase canonical English term, e.g. "time complexity"
  aliases: string[]; // lowercase alternates incl. common ASR mis-hearings / vernacular forms
  weight: 1 | 2 | 3;
}

export interface Checkpoint {
  id: string; // c1..cn
  concept: string;
  keywordIds: string[];
}

export interface Probe {
  id: string; // p1..pn
  checkpointId: string;
  question: string;
  adversarial: boolean;
}

export interface Rubric {
  id: string; // first 12 hex of sha256(mode + source text) or "demo-<mode>"
  mode: Mode;
  title: string;
  keywords: Keyword[];
  checkpoints: Checkpoint[];
  probes: Probe[];
}

export interface ModeConfig {
  mode: Mode;
  plan: Plan; // minimum plan required
  vadEndpointMs: number; // Sarvam silence_duration_ms
  hedgeInterrupt: boolean;
  hesitationMs: number; // mid-answer gap counted as a hesitation pause
  ttsPace: number;
  label: string;
}

export const MODE_CONFIGS: Record<Mode, ModeConfig> = {
  viva: { mode: "viva", plan: "free", vadEndpointMs: 600, hedgeInterrupt: false, hesitationMs: 1500, ttsPace: 1.0, label: "Viva" },
  placement: { mode: "placement", plan: "pro", vadEndpointMs: 250, hedgeInterrupt: true, hesitationMs: 1200, ttsPace: 1.1, label: "Placement" },
};

/** Filler tokens (English + common Indic code-switch fillers), lowercase. */
export const FILLERS: string[] = [
  "um", "umm", "uh", "uhh", "erm", "hmm", "like", "basically", "actually", "so", "you know", "i mean", "kind of", "sort of",
  "matlab", "yaani", "toh", "na", "haan", "accha", "woh", "ennu", "adhu", "andre", "aama", "ante", "ani",
];
