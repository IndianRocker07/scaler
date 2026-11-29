import { config, log } from "./config";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatOpts {
  messages: ChatMessage[];
  maxTokens?: number;
  temperature?: number;
  signal?: AbortSignal;
  model?: string;
  jsonMode?: boolean;
}

function headers(): Record<string, string> {
  const key = config.llmApiKey;
  return {
    "content-type": "application/json",
    "api-subscription-key": key,
    authorization: `Bearer ${key}`,
  };
}

function body(o: ChatOpts, stream: boolean): string {
  const b: Record<string, unknown> = {
    model: o.model ?? config.llmModel,
    messages: o.messages,
    stream,
    max_tokens: o.maxTokens ?? 100,
    temperature: o.temperature ?? 0.4,
    // Token Factory DeepSeek: "none" disables thinking. Any reasoning_content deltas are ignored by extractContent.
    reasoning_effort: "none",
  };
  if (o.jsonMode) b.response_format = { type: "json_object" };
  return JSON.stringify(b);
}

async function httpError(res: Response): Promise<Error> {
  let t = "";
  try {
    t = (await res.text()).slice(0, 400);
  } catch {}
  return new Error(`Sarvam LLM HTTP ${res.status}: ${t}`);
}

/** Extract text content from one parsed SSE/JSON payload (OpenAI-style, tolerant). */
export function extractContent(obj: any): string {
  const c = obj?.choices?.[0];
  if (!c) return "";
  const v = c.delta?.content ?? c.message?.content ?? c.text ?? "";
  return typeof v === "string" ? v : "";
}

/**
 * Incremental SSE parser. feed() raw text chunks, returns content strings.
 * Handles CRLF/CR, multi-line data, ':' comments, [DONE], and bare JSON lines.
 */
export class SseParser {
  private buf = "";
  private data: string[] = [];
  done = false;

  feed(chunk: string): string[] {
    this.buf += chunk;
    const out: string[] = [];
    // Hold back a trailing \r (it may be the first half of \r\n).
    let held = "";
    if (this.buf.endsWith("\r")) {
      held = "\r";
      this.buf = this.buf.slice(0, -1);
    }
    const lines = this.buf.split(/\r\n|\n|\r/);
    this.buf = (lines.pop() ?? "") + held;
    for (const line of lines) this.line(line, out);
    return out;
  }

  /** Call at end of stream to dispatch any trailing event. */
  end(): string[] {
    const out: string[] = [];
    if (this.buf) this.line(this.buf.replace(/\r$/, ""), out);
    this.buf = "";
    this.dispatch(out);
    return out;
  }

  private line(line: string, out: string[]): void {
    if (line === "") return this.dispatch(out);
    if (line.startsWith(":")) return;
    if (line.startsWith("data:")) {
      let v = line.slice(5);
      if (v.startsWith(" ")) v = v.slice(1);
      this.data.push(v);
      // Many servers send one JSON per data line without blank separators; try eager dispatch.
      if (v === "[DONE]" || (v.startsWith("{") && v.endsWith("}"))) this.dispatch(out);
      return;
    }
    if (line.startsWith("event:") || line.startsWith("id:") || line.startsWith("retry:")) return;
    if (line.startsWith("{")) {
      this.data.push(line);
      this.dispatch(out);
    }
  }

  private dispatch(out: string[]): void {
    if (!this.data.length) return;
    const payload = this.data.join("\n").trim();
    this.data = [];
    if (payload === "[DONE]") {
      this.done = true;
      return;
    }
    try {
      const t = extractContent(JSON.parse(payload));
      if (t) out.push(t);
    } catch {
      /* unknown / partial event: ignore */
    }
  }
}

/** Streams content deltas. Throws on HTTP error; AbortError when signal aborts. */
export async function* streamChat(o: ChatOpts): AsyncIterable<string> {
  const res = await fetch(config.llmUrl, { method: "POST", headers: headers(), body: body(o, true), signal: o.signal });
  if (!res.ok) throw await httpError(res);
  if (!res.body) throw new Error("Sarvam LLM: empty response body");
  const ctype = res.headers.get("content-type") ?? "";
  if (ctype.includes("application/json")) {
    // Server ignored stream:true.
    const t = extractContent(await res.json());
    if (t) yield t;
    return;
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  const p = new SseParser();
  try {
    while (!p.done) {
      const { value, done } = await reader.read();
      if (done) break;
      for (const t of p.feed(dec.decode(value, { stream: true }))) yield t;
    }
    for (const t of p.end()) yield t;
  } finally {
    reader.cancel().catch(() => {});
  }
}

/** Non-streamed completion; returns full content. */
export async function completeChat(o: ChatOpts): Promise<string> {
  const res = await fetch(config.llmUrl, { method: "POST", headers: headers(), body: body(o, false), signal: o.signal });
  if (!res.ok) throw await httpError(res);
  const json = await res.json();
  const t = extractContent(json);
  if (!t) log("llm", "empty completion", JSON.stringify(json).slice(0, 200));
  return t;
}
