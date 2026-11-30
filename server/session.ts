import { randomUUID } from "node:crypto";
import WebSocket from "ws";
import type { ClientMsg, ServerMsg } from "../shared/protocol";
import { toSpeechLang } from "../shared/languages";
import type { ReplyLang, SpeechLang } from "../shared/languages";
import { TTS_SAMPLE_RATE } from "../shared/protocol";
import { FILLERS, MODE_CONFIGS } from "../shared/rubric";
import type { Mode, Rubric } from "../shared/rubric";
import { config, log } from "./config";
import type { ChatMessage } from "./llm";
import type { UiStateHeader } from "../shared/protocol";
import { INTERRUPT_INSTRUCTION, OPENING_INSTRUCTION, buildSystemPrompt, flashGrillSystemPrompt, studentTurn, WRAP_UP_INSTRUCTION } from "./prompts";
import { getRubricById } from "./rubric";
import { SarvamStt } from "./sarvamStt";
import { TtsPool } from "./sarvamTts";
import type { TtsSocket } from "./sarvamTts";
import { runTurn } from "./turnEngine";

type State = "idle" | "listening" | "thinking" | "speaking" | "ended";
type Kind = "user" | "opening" | "interrupt";

const FLASH_OPENING =
  "Flash drill start: ask for the first term from FLASH_GRILL_TERMS now, following the flash rules. " +
  'hit_keywords and flagged_keywords must be [] and english_bridge must be "". Follow the output contract exactly.';
const SESSION_START_NOTE = "[session start]";
const MAX_HISTORY_MSGS = 16; // last 8 turns
const INTERRUPT_GRACE_MS = 2500;
const INTERRUPT_COOLDOWN_MS = 8000;
const LLM_MAX_TOKENS_EN = 100;
const LLM_MAX_TOKENS_INDIC = 180; // native-script Indic text costs more tokens per word
const LANG_SWITCH_CONF = 0.85; // one confident, non-trivial utterance may switch language immediately
const LANG_MIN_CONF = 0.5; // below this a detection is ignored entirely

const SINGLE_FILLERS = new Set(FILLERS.filter((f) => !f.includes(" ")));
const MULTI_FILLERS = FILLERS.filter((f) => f.includes(" "));

interface ActiveTurn {
  id: string;
  kind: Kind;
  abort: AbortController;
  tts: TtsSocket;
  userText: string;
  speech: string;
  ttsStarted: boolean;
  graceUntil: number;
  ttftMs: number;
  header: UiStateHeader | null;
}

export function analyzeHedging(text: string): { fillers: number; content: number } {
  let t = " " + text.toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, " ").replace(/\s+/g, " ") + " ";
  let fillers = 0;
  for (const f of MULTI_FILLERS) {
    const needle = ` ${f} `;
    let idx = t.indexOf(needle);
    while (idx >= 0) {
      fillers++;
      t = t.slice(0, idx) + " " + t.slice(idx + needle.length);
      idx = t.indexOf(needle);
    }
  }
  let content = 0;
  for (const w of t.split(" ")) {
    if (!w) continue;
    if (SINGLE_FILLERS.has(w)) fillers++;
    else content++;
  }
  return { fillers, content };
}

export class SessionController {
  private readonly sessionId = randomUUID();
  private state: State = "idle";
  private mode: Mode = "viva";
  private rubric: Rubric | null = null;
  private systemPrompt = "";
  private flash = false;
  private stt: SarvamStt | null = null;
  private pool: TtsPool | null = null;
  private history: ChatMessage[] = [];
  private active: ActiveTurn | null = null;
  private seq = 0;
  private carryText = "";
  private pendingFinal = "";
  private lastPartial = "";
  private userSpeaking = false;
  private interruptedThisUtterance = false;
  private lastInterruptAt = 0;
  private hesitationTimer: NodeJS.Timeout | null = null;
  private replyPref: ReplyLang = "auto";
  /** Sticky detected student language (null until first confident detection). */
  private detected: SpeechLang | null = null;
  private pendingLang: SpeechLang | null = null;
  private coveredKw = new Set<string>();
  private wrapUpReady = false;
  private wrapUpSent = false;

  constructor(private ws: WebSocket) {
    ws.on("message", (data, isBinary) => {
      try {
        if (isBinary) this.onBinary(data as Buffer);
        else this.onText(data.toString());
      } catch (e) {
        log("session", "handler error", (e as Error).stack ?? e);
        this.send({ type: "error", message: `Internal error: ${(e as Error).message}` });
      }
    });
    ws.on("close", () => this.shutdown());
    ws.on("error", (e) => {
      log("session", "client ws error", e.message);
      this.shutdown();
    });
  }

  // ---------- IO helpers ----------
  private send(m: ServerMsg): void {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }
  private sendBin(b: Buffer): void {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(b, { binary: true });
  }
  private fatal(message: string, code?: string): void {
    this.send({ type: "error", message, fatal: true, ...(code ? { code } : {}) });
    this.shutdown();
    try {
      this.ws.close(1011, "fatal");
    } catch {}
  }

  // ---------- client messages ----------
  private onBinary(buf: Buffer): void {
    if (this.state === "ended" || !this.stt) return;
    this.stt.sendPcm(buf);
  }

  private onText(raw: string): void {
    let m: ClientMsg;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    switch (m.type) {
      case "start":
        return this.start(m);
      case "barge_in":
        return this.bargeIn();
      case "flash_grill":
        return this.startFlash(m.keywords);
      case "end":
        this.shutdown();
        try {
          this.ws.close(1000, "end");
        } catch {}
        return;
    }
  }

  private start(m: Extract<ClientMsg, { type: "start" }>): void {
    if (this.state !== "idle") return this.send({ type: "error", message: "Session already started" });
    if (!config.apiKey) return this.fatal("SARVAM_API_KEY is not set on the server. Add it to .env (see .env.example) and restart.", "key_not_set");
    if (m.mode !== "viva" && m.mode !== "placement") return this.fatal(`Unknown mode: ${String(m.mode)}`);
    const rubric = getRubricById(m.rubricId);
    if (!rubric) return this.fatal(`Unknown rubricId "${m.rubricId}". Re-upload the document or use a demo rubric.`);
    this.mode = m.mode;
    this.replyPref = !m.replyLang || m.replyLang === "auto" ? "auto" : (toSpeechLang(m.replyLang) ?? "auto");
    this.rubric = rubric;
    this.systemPrompt = buildSystemPrompt(rubric, m.mode);

    const stt = new SarvamStt({
      silenceMs: MODE_CONFIGS[m.mode].vadEndpointMs,
      keyterms: rubric.keywords.map((k) => k.canonical),
      language: m.language,
    });
    stt.on("partial", (t: string) => this.onPartial(t));
    stt.on("final", (t: string, s: number, e: number, l?: string, c?: number) => this.onFinal(t, s, e, l, c));
    stt.on("speechStart", () => this.onSpeechStart());
    stt.on("speechEnd", () => this.send({ type: "vad", event: "speech_end" }));
    stt.on("error", (msg: string, fatal: boolean) => {
      this.send({ type: "error", message: msg, fatal });
      if (fatal) this.shutdown();
    });
    this.stt = stt;
    void stt.connect();
    this.pool = new TtsPool(m.mode, this.replyLang());

    this.state = "listening";
    this.send({ type: "ready", sessionId: this.sessionId });
    log("session", this.sessionId.slice(0, 8), `start mode=${m.mode} rubric=${rubric.id}`);
    this.startTurn({ kind: "opening", userText: "", llmText: "", extra: OPENING_INSTRUCTION, histUser: SESSION_START_NOTE });
  }

  private startFlash(keywords: string[]): void {
    if (!this.rubric || this.state === "ended" || this.state === "idle") return;
    const kws = (Array.isArray(keywords) ? keywords : []).filter((k) => typeof k === "string" && k.trim());
    if (!kws.length) return this.send({ type: "error", message: "flash_grill needs at least one keyword" });
    this.cancelTurn("barge_in", false);
    this.flash = true;
    this.wrapUpReady = false;
    this.history = [];
    this.carryText = this.pendingFinal = "";
    this.systemPrompt = flashGrillSystemPrompt(kws, this.mode);
    this.startTurn({ kind: "opening", userText: "", llmText: "", extra: FLASH_OPENING, histUser: SESSION_START_NOTE });
  }

  // ---------- STT events ----------
  private onSpeechStart(): void {
    this.userSpeaking = true;
    this.interruptedThisUtterance = false;
    this.send({ type: "vad", event: "speech_start" });
    this.bargeIn();
  }

  private bargeIn(): void {
    const a = this.active;
    if (!a || (this.state !== "thinking" && this.state !== "speaking")) return;
    if (Date.now() < a.graceUntil) return;
    this.cancelTurn("barge_in", true);
  }

  private onPartial(text: string): void {
    this.send({ type: "stt_partial", text });
    this.lastPartial = text;
    if (!MODE_CONFIGS[this.mode].hedgeInterrupt || this.flash) return;
    if (this.hesitationTimer) clearTimeout(this.hesitationTimer);
    this.hesitationTimer = null;
    if (this.state !== "listening" || this.active || this.interruptedThisUtterance) return;
    const { fillers, content } = analyzeHedging(text);
    if (fillers >= 2 && content < 6) return this.triggerInterrupt(text);
    // Mid-answer hesitation: no new partial for hesitationMs while the answer is still short.
    if (content < 6 && content + fillers > 0) {
      this.hesitationTimer = setTimeout(() => {
        this.hesitationTimer = null;
        if (this.state === "listening" && !this.active && this.userSpeaking && !this.interruptedThisUtterance) {
          this.triggerInterrupt(this.lastPartial);
        }
      }, MODE_CONFIGS[this.mode].hesitationMs);
    }
  }

  private triggerInterrupt(text: string): void {
    const now = Date.now();
    if (now - this.lastInterruptAt < INTERRUPT_COOLDOWN_MS) return;
    this.lastInterruptAt = now;
    this.interruptedThisUtterance = true;
    log("session", "hedge interrupt on:", text);
    this.startTurn({
      kind: "interrupt",
      userText: text,
      llmText: text,
      extra: INTERRUPT_INSTRUCTION,
      histUser: text,
    });
  }

  /** Language the examiner speaks this turn: explicit preference, else the student's sticky detected language, else English. */
  private replyLang(): SpeechLang {
    return this.replyPref !== "auto" ? this.replyPref : (this.detected ?? "en-IN");
  }

  /**
   * Sticky language tracking. Short utterances mis-detect, so: ignore low confidence; the first detection
   * is accepted (2+ words or confident); switching AWAY from the current language needs either one confident
   * (>=0.85) utterance of 4+ words, or the same new language on two consecutive utterances.
   */
  private trackLanguage(text: string, raw?: string, conf?: number): void {
    const cand = toSpeechLang(raw);
    if (!cand || (conf !== undefined && conf < LANG_MIN_CONF)) return;
    if (cand === this.detected) {
      this.pendingLang = null;
      return;
    }
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    const confident = conf !== undefined && conf >= LANG_SWITCH_CONF && words >= 4;
    const accept = this.detected === null ? words >= 2 || confident : confident || this.pendingLang === cand;
    if (accept) {
      this.detected = cand;
      this.pendingLang = null;
      log("session", "student language ->", cand);
      if (this.replyPref === "auto") this.pool?.prewarm(cand);
    } else this.pendingLang = cand;
  }

  private onFinal(text: string, startMs: number, endMs: number, lang?: string, conf?: number): void {
    this.send({ type: "stt_final", text, startMs, endMs, ...(lang ? { language: lang } : {}) });
    if (text.trim()) this.trackLanguage(text, lang, conf);
    this.userSpeaking = false;
    this.lastPartial = "";
    if (this.hesitationTimer) clearTimeout(this.hesitationTimer);
    this.hesitationTimer = null;
    const t0 = Date.now();
    const clean = text.trim();
    if (!clean || this.state === "ended" || this.state === "idle") return;
    const a = this.active;
    if (a) {
      if (a.kind === "interrupt") {
        this.pendingFinal = (this.pendingFinal + " " + clean).trim();
        return;
      }
      // Final during a turn: cancel and restart with merged text.
      const merged = a.kind === "user" ? `${a.userText} ${clean}` : clean;
      this.cancelTurn("barge_in", false);
      return this.startTurn({ kind: "user", userText: merged, llmText: merged, histUser: merged, t0 });
    }
    const full = (this.carryText + " " + clean).trim();
    this.carryText = "";
    this.startTurn({ kind: "user", userText: full, llmText: full, histUser: full, t0 });
  }

  // ---------- turns ----------
  private pushHistory(user: string, assistant: string): void {
    this.history.push({ role: "user", content: user }, { role: "assistant", content: assistant });
    if (this.history.length > MAX_HISTORY_MSGS) this.history = this.history.slice(-MAX_HISTORY_MSGS);
  }

  /** Assistant history = header JSON line + speech, so the model keeps emitting the header. */
  private rawAssistant(t: ActiveTurn): string {
    const speech = t.speech.trim() || "...";
    return t.header ? `${JSON.stringify(t.header)}
${speech}` : speech;
  }

  /** Accumulate hit keywords; once every rubric checkpoint has a hit keyword, arm the one-shot wrap-up note. */
  private trackCoverage(h: UiStateHeader): void {
    const r = this.rubric;
    if (!r || this.flash || this.wrapUpSent) return;
    for (const hit of h.hit_keywords) {
      const n = hit.trim().toLowerCase();
      const kw = r.keywords.find((k) => k.canonical.toLowerCase() === n || k.aliases?.some((a) => a.toLowerCase() === n));
      if (kw) this.coveredKw.add(kw.id);
    }
    if (r.checkpoints.length && r.checkpoints.every((c) => c.keywordIds.some((id) => this.coveredKw.has(id)))) this.wrapUpReady = true;
  }

  private startTurn(o: { kind: Kind; userText: string; llmText: string; extra?: string; histUser: string; t0?: number }): void {
    if (!this.pool || this.state === "ended") return;
    if (this.active) this.cancelTurn("barge_in", false);
    const t0 = o.t0 ?? Date.now();
    const lang = this.replyLang();
    let extra = o.extra;
    if (o.kind === "user" && !this.flash && this.wrapUpReady && !this.wrapUpSent) {
      this.wrapUpSent = true;
      extra = extra ? `${extra} ${WRAP_UP_INSTRUCTION}` : WRAP_UP_INSTRUCTION;
    }
    const turn: ActiveTurn = {
      id: `t${++this.seq}`,
      kind: o.kind,
      abort: new AbortController(),
      tts: this.pool.acquire(lang),
      userText: o.userText,
      speech: "",
      ttsStarted: false,
      graceUntil: o.kind === "interrupt" ? Date.now() + INTERRUPT_GRACE_MS : 0,
      ttftMs: 0,
      header: null,
    };
    this.active = turn;
    this.state = "thinking";
    this.send({ type: "turn_start", turnId: turn.id });

    const messages: ChatMessage[] = [
      { role: "system", content: this.systemPrompt },
      ...this.history,
      { role: "user", content: studentTurn(o.llmText, lang, extra) },
    ];
    const live = () => this.active === turn;

    void runTurn({
      messages,
      signal: turn.abort.signal,
      tts: turn.tts,
      t0,
      maxTokens: lang === "en-IN" ? LLM_MAX_TOKENS_EN : LLM_MAX_TOKENS_INDIC,
      cb: {
        onHeader: (h) => {
          if (!live()) return;
          turn.header = h;
          this.trackCoverage(h);
          this.send({ type: "ui_state", turnId: turn.id, ...h });
        },
        onDelta: (text) => {
          if (!live()) return;
          turn.speech += text;
          this.send({ type: "examiner_delta", turnId: turn.id, text });
        },
        onTtft: (ms) => {
          turn.ttftMs = ms;
        },
        onFirstAudio: (ms) => {
          if (!live()) return;
          turn.ttsStarted = true;
          this.state = "speaking";
          this.send({ type: "tts_start", turnId: turn.id, sampleRate: TTS_SAMPLE_RATE, lang });
          this.send({ type: "metrics", turnId: turn.id, ttftMs: turn.ttftMs, firstAudioMs: ms });
        },
        onAudio: (buf) => live() && this.sendBin(buf),
        onEnd: () => {
          if (!live()) return;
          if (turn.ttsStarted) this.send({ type: "tts_end", turnId: turn.id });
          this.pushHistory(o.histUser, this.rawAssistant(turn));
          this.finishTurn(turn);
        },
        onError: (message) => {
          if (!live()) return;
          log("session", "turn error:", message);
          this.send({ type: "error", message });
          this.cancelTurn("error", false);
        },
      },
    }).catch((e) => {
      if (!live()) return;
      log("session", "runTurn crashed", e);
      this.send({ type: "error", message: `Turn failed: ${(e as Error).message}` });
      this.cancelTurn("error", false);
    });
  }

  private finishTurn(turn: ActiveTurn): void {
    if (this.active !== turn) return;
    this.active = null;
    turn.tts.close();
    if (this.state !== "ended") this.state = "listening";
    if (this.pendingFinal) {
      const t = this.pendingFinal;
      this.pendingFinal = "";
      this.startTurn({ kind: "user", userText: t, llmText: t, histUser: t });
    }
  }

  /** Abort the active turn. record=true keeps what was said in history / carries the user text over. */
  private cancelTurn(reason: "barge_in" | "error", record: boolean): void {
    const a = this.active;
    if (!a) return;
    this.active = null;
    a.abort.abort();
    a.tts.close(); // no cancel message on Bulbul: closing the socket is the cancel. Pool already warmed the next one.
    this.send({ type: "turn_cancel", turnId: a.id, reason });
    if (record) {
      if (a.speech.trim()) this.pushHistory(a.userText || SESSION_START_NOTE, this.rawAssistant(a) + " [interrupted]");
      else if (a.kind === "user") this.carryText = a.userText;
    }
    if (this.state !== "ended") this.state = "listening";
    if (this.pendingFinal && reason === "error") {
      const t = this.pendingFinal;
      this.pendingFinal = "";
      this.startTurn({ kind: "user", userText: t, llmText: t, histUser: t });
    }
  }

  // ---------- teardown ----------
  shutdown(): void {
    if (this.state === "ended") return;
    this.state = "ended";
    if (this.hesitationTimer) clearTimeout(this.hesitationTimer);
    const a = this.active;
    this.active = null;
    try {
      a?.abort.abort();
      a?.tts.close();
    } catch {}
    try {
      this.stt?.close();
    } catch {}
    try {
      this.pool?.close();
    } catch {}
    log("session", this.sessionId.slice(0, 8), "ended");
  }
}
