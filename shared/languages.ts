/**
 * Languages the examiner can SPEAK (Bulbul TTS language_code set).
 * The examiner always LISTENS multilingually (Saaras auto-detect); this list governs speech.
 * Canonical technical terms / model answers stay English in every language.
 */
export type SpeechLang =
  | "en-IN" | "hi-IN" | "bn-IN" | "gu-IN" | "kn-IN" | "ml-IN" | "mr-IN" | "od-IN" | "pa-IN" | "ta-IN" | "te-IN";

/** "auto" = mirror the student's detected language. */
export type ReplyLang = "auto" | SpeechLang;

export interface LanguageInfo {
  code: SpeechLang;
  /** English name */
  name: string;
  /** Endonym in native script */
  native: string;
  /** Common code-mix nickname students use, if any */
  mix?: string;
}

export const SPEECH_LANGUAGES: LanguageInfo[] = [
  { code: "en-IN", name: "English", native: "English" },
  { code: "hi-IN", name: "Hindi", native: "हिन्दी", mix: "Hinglish" },
  { code: "kn-IN", name: "Kannada", native: "ಕನ್ನಡ", mix: "Kanglish" },
  { code: "ta-IN", name: "Tamil", native: "தமிழ்", mix: "Tanglish" },
  { code: "te-IN", name: "Telugu", native: "తెలుగు", mix: "Tenglish" },
  { code: "ml-IN", name: "Malayalam", native: "മലയാളം", mix: "Manglish" },
  { code: "mr-IN", name: "Marathi", native: "मराठी" },
  { code: "bn-IN", name: "Bengali", native: "বাংলা" },
  { code: "gu-IN", name: "Gujarati", native: "ગુજરાતી" },
  { code: "pa-IN", name: "Punjabi", native: "ਪੰਜਾਬੀ" },
  { code: "od-IN", name: "Odia", native: "ଓଡ଼ିଆ" },
];

const BY_CODE = new Map(SPEECH_LANGUAGES.map((l) => [l.code, l]));

/** Map an STT-detected code (e.g. "or-IN", "hi", "unknown") to a TTS speech language, or null if unsupported. */
export function toSpeechLang(code: string | null | undefined): SpeechLang | null {
  if (!code) return null;
  let c = code.trim();
  if (c === "or-IN") c = "od-IN";
  if (/^[a-z]{2,3}$/i.test(c)) c = `${c.toLowerCase()}-IN`;
  return BY_CODE.has(c as SpeechLang) ? (c as SpeechLang) : null;
}

export function languageInfo(code: SpeechLang): LanguageInfo {
  return BY_CODE.get(code) ?? SPEECH_LANGUAGES[0];
}
