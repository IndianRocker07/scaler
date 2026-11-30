import { EventEmitter } from "node:events";
import WebSocket from "ws";
import { config, log } from "./config";

export interface SttOpts {
  silenceMs: number;
  keyterms: string[];
  language?: string; // default "auto"
}

/**
 * Sarvam realtime STT client.
 * Events: partial(text, language?), final(text,startMs,endMs,language?,languageProb?), speechStart(), speechEnd(), error(message,fatal)
 */
export class SarvamStt extends EventEmitter {
  private ws: WebSocket | null = null;
  private open = false;
  private closed = false;
  private retried = false;
  private queue: string[] = [];
  private ping: NodeJS.Timeout | null = null;
  private bytesSent = 0;
  private lastFinalMs = 0;

  constructor(private opts: SttOpts) {
    super();
  }

  private url(): string {
    const q = new URLSearchParams({
      model: "saaras:v4",
      language_code: this.opts.language && this.opts.language !== "auto" ? this.opts.language : "auto",
      stream_type: "fast",
      mode: "codemix",
      endpointing: "vad",
      encoding: "linear16",
      sample_rate: "16000",
      silence_duration_ms: String(this.opts.silenceMs),
      return_timestamps: "true",
    });
    const terms = this.opts.keyterms.map((t) => t.slice(0, 64)).slice(0, 50);
    if (terms.length) q.set("keyterms", JSON.stringify(terms));
    return `${config.sttUrl}?${q.toString()}`;
  }

  connect(): Promise<void> {
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      const ws = new WebSocket(this.url(), { headers: { "API-SUBSCRIPTION-KEY": config.apiKey } });
      this.ws = ws;
      ws.on("open", () => {
        this.open = true;
        log("stt", "open");
        for (const m of this.queue) ws.send(m);
        this.queue = [];
        this.ping = setInterval(() => this.rawSend({ event: "ping" }), 30000);
        done();
      });
      ws.on("message", (data) => this.onMessage(data.toString()));
      ws.on("unexpected-response", (_req, res) => {
        this.emit("error", `STT connection rejected (HTTP ${res.statusCode})`, true);
        done();
      });
      ws.on("error", (e) => {
        log("stt", "ws error", e.message);
        if (!this.open && !this.closed) this.emit("error", `STT connection failed: ${e.message}`, true);
        done();
      });
      ws.on("close", (code, reason) => {
        this.open = false;
        if (this.ping) clearInterval(this.ping);
        this.ping = null;
        log("stt", "closed", code, reason.toString());
        done();
        if (this.closed) return;
        if (code === 1011 && !this.retried) {
          this.retried = true;
          log("stt", "reconnecting after 1011");
          this.connect();
          return;
        }
        if (code !== 1000) this.emit("error", `STT closed (${code}) ${reason.toString()}`.trim(), true);
      });
    });
  }

  private onMessage(raw: string): void {
    let m: any;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    switch (m.event) {
      case "transcript.partial":
        if (m.text) this.emit("partial", String(m.text), typeof m.language === "string" ? m.language : undefined);
        break;
      case "transcript.final": {
        const text = String(m.text ?? "");
        const nowMs = Math.round((this.bytesSent / 32) /* 16k*2B = 32 B/ms */);
        const startMs = typeof m.start_s === "number" ? Math.round(m.start_s * 1000) : this.lastFinalMs;
        const endMs = typeof m.end_s === "number" ? Math.round(m.end_s * 1000) : nowMs;
        this.lastFinalMs = endMs;
        // Auto-detect fields (only present when language_code=auto): `language`, `language_confidence`.
        const lang = typeof m.language === "string" ? m.language : typeof m.language_code === "string" ? m.language_code : undefined;
        const conf = typeof m.language_confidence === "number" ? m.language_confidence : typeof m.language_probability === "number" ? m.language_probability : undefined;
        this.emit("final", text, startMs, endMs, lang, conf);
        break;
      }
      case "vad.speech_start":
        this.emit("speechStart");
        break;
      case "vad.speech_end":
        this.emit("speechEnd");
        break;
      case "error":
        log("stt", "error", raw.slice(0, 300));
        this.emit("error", `STT error ${m.code ?? ""}: ${m.message ?? ""}`.trim(), !!m.is_fatal);
        break;
      default:
        break;
    }
  }

  private rawSend(obj: unknown): void {
    const s = JSON.stringify(obj);
    if (this.open && this.ws) this.ws.send(s);
    else if (!this.closed && this.queue.length < 200) this.queue.push(s);
  }

  sendPcm(buf: Buffer): void {
    if (this.closed) return;
    this.bytesSent += buf.length;
    // Fast stream cap: 16000 bytes per frame; split defensively.
    for (let i = 0; i < buf.length; i += 16000) {
      this.rawSend({ event: "audio_input", audio: buf.subarray(i, i + 16000).toString("base64") });
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    if (this.ping) clearInterval(this.ping);
    try {
      if (this.open && this.ws) this.ws.send(JSON.stringify({ event: "end" }));
    } catch {}
    const ws = this.ws;
    setTimeout(() => {
      try {
        ws?.close();
      } catch {}
    }, 150);
  }
}
