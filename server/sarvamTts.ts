import WebSocket from "ws";
import { config, log, speakerFor } from "./config";
import { MODE_CONFIGS } from "../shared/rubric";
import type { Mode } from "../shared/rubric";
import { TTS_SAMPLE_RATE } from "../shared/protocol";
import type { SpeechLang } from "../shared/languages";

/** Shared across sockets so a v3 fallback sticks for the whole session. */
export interface TtsVoice {
  model: string;
  speaker: string;
  fellBack: boolean;
}

export function initialVoice(mode: Mode): TtsVoice {
  return { model: config.bulbulModel, speaker: speakerFor(mode), fellBack: false };
}

/** One Bulbul WS connection. Used for a single turn then closed. */
export class TtsSocket {
  onAudio: (buf: Buffer) => void = () => {};
  onFinal: () => void = () => {};
  onDrain: () => void = () => {};
  onError: (msg: string) => void = () => {};
  /** Number of flushes sent whose "final" event is still outstanding. */
  pending = 0;
  closed = false;

  private ws: WebSocket | null = null;
  private open = false;
  private outbox: string[] = [];
  private unfinished: string[] = []; // clauses awaiting final (for fallback replay)
  private pingT: NodeJS.Timeout | null = null;
  private gotAudio = false;

  constructor(private voice: TtsVoice, private mode: Mode, readonly lang: SpeechLang = "en-IN") {
    this.connect();
  }

  private connect(): void {
    const url = `${config.ttsUrl}?model=${encodeURIComponent(this.voice.model)}&send_completion_event=true`;
    const ws = new WebSocket(url, { headers: { "Api-Subscription-Key": config.apiKey } });
    this.ws = ws;
    this.open = false;
    ws.on("open", () => {
      if (ws !== this.ws) return;
      ws.send(
        JSON.stringify({
          type: "config",
          data: {
            language_code: this.lang,
            speaker: this.voice.speaker,
            pace: MODE_CONFIGS[this.mode].ttsPace,
            speech_sample_rate: TTS_SAMPLE_RATE,
            output_audio_codec: "linear16",
            min_buffer_size: 30,
            max_chunk_length: 150,
          },
        }),
      );
      this.open = true;
      for (const m of this.outbox) ws.send(m);
      this.outbox = [];
      this.pingT = setInterval(() => this.rawSend({ type: "ping" }, true), 20000);
    });
    ws.on("message", (data, isBinary) => {
      if (ws !== this.ws || isBinary) return;
      this.onMessage(data.toString());
    });
    ws.on("unexpected-response", (_req, res) => {
      if (ws !== this.ws) return;
      this.fail(`TTS connection rejected (HTTP ${res.statusCode})`, res.statusCode !== 401 && res.statusCode !== 403 && res.statusCode !== 429);
    });
    ws.on("error", (e) => {
      if (ws !== this.ws || this.closed) return;
      log("tts", "ws error", e.message);
      this.fail(`TTS socket error: ${e.message}`, false);
    });
    ws.on("close", (code) => {
      if (ws !== this.ws || this.closed) return;
      if (this.pingT) clearInterval(this.pingT);
      log("tts", "closed", code);
      if (this.pending > 0 || this.unfinished.length) this.fail(`TTS closed (${code}) mid-turn`, false);
      else this.closed = true;
    });
  }

  private onMessage(raw: string): void {
    let m: any;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (m.type === "audio") {
      const b64 = m.data?.audio;
      if (!b64) return;
      let buf = Buffer.from(b64, "base64");
      if (buf.length >= 44 && buf.toString("latin1", 0, 4) === "RIFF") buf = buf.subarray(44);
      if (buf.length === 0) return;
      this.gotAudio = true;
      this.onAudio(buf);
    } else if (m.type === "event" && m.data?.event_type === "final") {
      if (this.pending > 0) this.pending--;
      this.unfinished.shift();
      this.onFinal();
      if (this.pending === 0) this.onDrain();
    } else if (m.type === "error") {
      const msg = String(m.data?.message ?? "unknown");
      log("tts", "vendor error", raw.slice(0, 300));
      this.fail(`TTS error ${m.data?.code ?? ""}: ${msg}`, /speaker|model|voice|invalid/i.test(msg));
    }
  }

  /** Try the v3 fallback once (if eligible), else surface the error. */
  private fail(msg: string, fallbackEligible: boolean): void {
    if (this.closed) return;
    if (fallbackEligible && !this.voice.fellBack && !this.gotAudio) {
      this.voice.model = config.fallbackBulbulModel;
      this.voice.speaker = config.fallbackSpeakers[this.mode];
      this.voice.fellBack = true;
      log("tts", `WARN: ${msg} -> falling back to ${this.voice.model} / ${this.voice.speaker}`);
      const replay = this.unfinished.slice();
      this.dropSocket();
      this.outbox = [];
      this.connect();
      for (const c of replay) this.rawSend({ type: "text", data: { text: c } }), this.rawSend({ type: "flush" });
      return;
    }
    this.onError(msg);
    this.close();
  }

  private dropSocket(): void {
    if (this.pingT) clearInterval(this.pingT);
    const ws = this.ws;
    this.ws = null;
    this.open = false;
    try {
      ws?.removeAllListeners();
      ws?.on("error", () => {});
      ws?.terminate();
    } catch {}
  }

  private rawSend(obj: unknown, dropIfNotOpen = false): void {
    const s = JSON.stringify(obj);
    if (this.open && this.ws) this.ws.send(s);
    else if (!dropIfNotOpen) this.outbox.push(s);
  }

  /** Synthesize a clause (text + flush). */
  speak(clause: string): void {
    if (this.closed) return;
    const t = clause.trim();
    if (!t) return;
    this.pending++;
    this.unfinished.push(t);
    this.rawSend({ type: "text", data: { text: t } });
    this.rawSend({ type: "flush" });
  }

  get isOpen(): boolean {
    return this.open && !this.closed;
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.dropSocket();
  }
}

/**
 * Keeps one pre-warmed configured TTS socket ready for the CURRENT language.
 * Bulbul's config is sent once per socket (re-config on an open socket is unverified), so a language
 * change opens a fresh socket; callers should prewarm(lang) as soon as the language is known.
 */
export class TtsPool {
  private warm: TtsSocket | null = null;
  private voice: TtsVoice;
  private closed = false;

  constructor(private mode: Mode, private lang: SpeechLang = "en-IN") {
    this.voice = initialVoice(mode);
    this.warmUp();
  }

  private warmUp(): void {
    if (this.closed) return;
    const s = new TtsSocket(this.voice, this.mode, this.lang);
    s.onError = (m) => log("tts", "warm socket error:", m);
    this.warm = s;
  }

  /** Switch the warm socket to `lang` (no-op if already warm for it). */
  prewarm(lang: SpeechLang): void {
    if (this.closed || lang === this.lang) return;
    this.lang = lang;
    this.warm?.close();
    this.warmUp();
  }

  /** Hand out a socket configured for `lang` (warm if possible) and start warming the next. */
  acquire(lang: SpeechLang = this.lang): TtsSocket {
    let s = this.warm;
    if (lang !== this.lang) {
      this.warm?.close();
      this.lang = lang;
      s = new TtsSocket(this.voice, this.mode, lang);
    } else if (!s || s.closed) s = new TtsSocket(this.voice, this.mode, lang);
    this.warm = null;
    this.warmUp();
    return s;
  }

  close(): void {
    this.closed = true;
    this.warm?.close();
    this.warm = null;
  }
}
