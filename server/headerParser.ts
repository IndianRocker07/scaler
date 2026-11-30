import type { UiStateHeader } from "../shared/protocol";

export const EMPTY_HEADER: UiStateHeader = { hit_keywords: [], flagged_keywords: [], english_bridge: "" };

export type ParserEvent = { type: "header"; header: UiStateHeader } | { type: "speech"; text: string };

const FENCE = "`".repeat(3);
const FENCE_LINE = new RegExp("^`{3}[a-zA-Z]*\\s*$");
const FENCE_PARTIAL = new RegExp("^`{1,3}[a-zA-Z]*$");
const FENCE_LEAD = new RegExp("^`{3}\\s*");
const FENCE_TAIL = new RegExp("`{3}\\s*$");

function normalizeHeader(o: any): UiStateHeader {
  const arr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === "string") : []);
  return {
    hit_keywords: arr(o?.hit_keywords),
    flagged_keywords: arr(o?.flagged_keywords),
    english_bridge: typeof o?.english_bridge === "string" ? o.english_bridge : "",
  };
}

/**
 * Splits streamed LLM output into a leading JSON header and the speech text after it.
 * Header is emitted exactly once (empty on failure).
 */
export class HeaderParser {
  private state: "start" | "header" | "speech" = "start";
  private buf = ""; // pending text in "start", or header JSON text in "header"
  private depth = 0;
  private inStr = false;
  private esc = false;
  private scanned = 0;
  private headerDone = false;
  private trimSpeechLead = false;

  push(delta: string): ParserEvent[] {
    const ev: ParserEvent[] = [];
    this.consume(delta, ev);
    return ev;
  }

  private consume(text: string, ev: ParserEvent[]): void {
    if (!text) return;
    if (this.state === "start") {
      this.buf += text;
      const t = this.buf.replace(/^\s+/, "");
      if (!t) return;
      if (t.startsWith("`")) {
        // fenced block: wait for the end of the fence line.
        const nl = t.indexOf("\n");
        if (nl < 0) {
          if (t.length < 3 || FENCE_PARTIAL.test(t)) return;
        } else if (FENCE_LINE.test(t.slice(0, nl))) {
          const rest = t.slice(nl + 1);
          this.buf = "";
          this.consume(rest, ev);
          return;
        }
      }
      if (t.startsWith("{")) {
        this.state = "header";
        this.buf = t;
        this.scanned = 0;
        this.scan(ev);
        return;
      }
      // Not a header: everything is speech.
      this.buf = "";
      this.state = "speech";
      this.emitHeader(EMPTY_HEADER, ev);
      ev.push({ type: "speech", text: t });
      return;
    }
    if (this.state === "header") {
      this.buf += text;
      this.scan(ev);
      return;
    }
    this.speech(text, ev);
  }

  private scan(ev: ParserEvent[]): void {
    for (let i = this.scanned; i < this.buf.length; i++) {
      const c = this.buf[i];
      if (this.inStr) {
        if (this.esc) this.esc = false;
        else if (c === "\\") this.esc = true;
        else if (c === '"') this.inStr = false;
      } else if (c === '"') this.inStr = true;
      else if (c === "{") this.depth++;
      else if (c === "}") {
        this.depth--;
        if (this.depth === 0) {
          const json = this.buf.slice(0, i + 1);
          const rest = this.buf.slice(i + 1);
          this.buf = "";
          this.state = "speech";
          this.trimSpeechLead = true;
          let parsed: UiStateHeader | null = null;
          try {
            parsed = normalizeHeader(JSON.parse(json));
          } catch {
            parsed = null;
          }
          if (parsed) {
            this.emitHeader(parsed, ev);
            this.speech(rest, ev);
          } else {
            this.emitHeader(EMPTY_HEADER, ev);
            this.trimSpeechLead = false;
            this.speech(json + rest, ev);
          }
          return;
        }
      }
    }
    this.scanned = this.buf.length;
  }

  private speech(text: string, ev: ParserEvent[]): void {
    let t = text;
    if (this.trimSpeechLead) {
      t = t.replace(/^\s+/, "");
      if (!t) return;
      this.trimSpeechLead = false;
      t = t.replace(FENCE_LEAD, "");
    }
    t = t.replace(FENCE_TAIL, "");
    if (t) ev.push({ type: "speech", text: t });
  }

  private emitHeader(h: UiStateHeader, ev: ParserEvent[]): void {
    if (this.headerDone) return;
    this.headerDone = true;
    ev.push({ type: "header", header: h });
  }

  /** Stream finished. Emits an empty header if none was emitted. An unterminated header is dropped. */
  end(): ParserEvent[] {
    const ev: ParserEvent[] = [];
    if (this.state === "start") {
      const t = this.buf.replace(/^\s+/, "");
      this.buf = "";
      this.emitHeader(EMPTY_HEADER, ev);
      if (t && !FENCE_PARTIAL.test(t)) ev.push({ type: "speech", text: t });
    } else if (this.state === "header") {
      this.buf = "";
      this.emitHeader(EMPTY_HEADER, ev);
    }
    this.state = "speech";
    return ev;
  }
}

export { FENCE };

/** Chunks a speech stream at clause boundaries (, . ? ! ;) or every ~8 words. */
export class ClauseChunker {
  private buf = "";
  constructor(private maxWords = 8, private minCommaWords = 2) {}

  push(text: string): string[] {
    this.buf += text;
    const out: string[] = [];
    for (;;) {
      const cut = this.findCut();
      if (cut < 0) break;
      const piece = this.buf.slice(0, cut).trim();
      this.buf = this.buf.slice(cut);
      if (piece) out.push(piece);
    }
    return out;
  }

  flush(): string | null {
    const t = this.buf.trim();
    this.buf = "";
    return t || null;
  }

  private wordCount(s: string): number {
    const t = s.trim();
    return t ? t.split(/\s+/).length : 0;
  }

  /** Returns index (exclusive) at which to cut buf, or -1. Delimiters need a following whitespace char. */
  private findCut(): number {
    const b = this.buf;
    let words = 0;
    let inWord = false;
    for (let i = 0; i < b.length; i++) {
      const c = b[i];
      const ws = /\s/.test(c);
      if (!ws && !inWord) {
        inWord = true;
        words++;
      } else if (ws) {
        if (inWord && words >= this.maxWords) return i; // completed the Nth word
        inWord = false;
      }
      if (c === "," || c === ";" || c === "." || c === "?" || c === "!") {
        const next = b[i + 1];
        if (next === undefined || !/\s/.test(next)) continue; // wait for confirmation / mid-token like 3.5
        if ((c === "," || c === ";") && this.wordCount(b.slice(0, i)) < this.minCommaWords) continue;
        return i + 1;
      }
    }
    return -1;
  }
}

const isWordCh = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);

/**
 * Streaming quote stripper for speech text: drops all double quotes and any single-quote/apostrophe
 * mark that is not between two letters/digits (so contractions like "don't" survive).
 */
export class QuoteStripper {
  private prev = "";
  private held = "";

  push(text: string): string {
    const s = this.held + text;
    this.held = "";
    let out = "";
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '"' || c === "“" || c === "”" || c === "„") {
        this.prev = c;
        continue;
      }
      if (c === "'" || c === "‘" || c === "’") {
        if (i === s.length - 1) {
          this.held = c; // need the next char to decide
          return out;
        }
        if (isWordCh(this.prev) && isWordCh(s[i + 1])) out += c;
        this.prev = c;
        continue;
      }
      out += c;
      this.prev = c;
    }
    return out;
  }

  /** End of stream: a held trailing mark is not inside a word, so it is dropped. */
  flush(): string {
    this.held = "";
    return "";
  }
}
