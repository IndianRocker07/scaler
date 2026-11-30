import { streamChat } from "./llm";
import type { ChatMessage } from "./llm";
import { ClauseChunker, HeaderParser, QuoteStripper } from "./headerParser";
import type { TtsSocket } from "./sarvamTts";
import type { UiStateHeader } from "../shared/protocol";

export interface TurnCallbacks {
  onHeader(h: UiStateHeader): void;
  onDelta(text: string): void;
  /** First LLM token (ms since t0). */
  onTtft(ms: number): void;
  /** First TTS audio byte (ms since t0); called before the first onAudio. */
  onFirstAudio(ms: number): void;
  onAudio(buf: Buffer): void;
  /** All clauses synthesized (or no speech). */
  onEnd(): void;
  onError(message: string): void;
}

export interface TurnResult {
  cancelled: boolean;
  speech: string;
}

/**
 * Runs one LLM turn: stream -> header/speech split -> clause chunks -> TTS.
 * Resolves when TTS has drained, the signal aborts, or an error occurred.
 */
export async function runTurn(p: {
  messages: ChatMessage[];
  signal: AbortSignal;
  tts: TtsSocket;
  t0: number;
  cb: TurnCallbacks;
  maxTokens?: number;
  temperature?: number;
}): Promise<TurnResult> {
  const { signal, tts, t0, cb } = p;
  const parser = new HeaderParser();
  const chunker = new ClauseChunker();
  const quotes = new QuoteStripper();
  let speech = "";
  let sawToken = false;
  let firstAudio = false;
  let ended = false;
  let errored = false;

  const drained = new Promise<void>((resolve) => {
    tts.onAudio = (buf) => {
      if (signal.aborted) return;
      if (!firstAudio) {
        firstAudio = true;
        cb.onFirstAudio(Date.now() - t0);
      }
      cb.onAudio(buf);
    };
    tts.onDrain = () => {
      if (ended) resolve();
    };
    tts.onError = (m) => {
      errored = true;
      cb.onError(m);
      resolve();
    };
    signal.addEventListener("abort", () => resolve(), { once: true });
  });

  const handle = (evs: ReturnType<HeaderParser["push"]>) => {
    for (const e of evs) {
      if (e.type === "header") cb.onHeader(e.header);
      else {
        const clean = quotes.push(e.text);
        if (!clean) continue;
        speech += clean;
        cb.onDelta(clean);
        for (const c of chunker.push(clean)) tts.speak(c);
      }
    }
  };

  try {
    for await (const delta of streamChat({
      messages: p.messages,
      maxTokens: p.maxTokens ?? 100,
      temperature: p.temperature ?? 0.4,
      signal,
    })) {
      if (signal.aborted) break;
      if (!sawToken) {
        sawToken = true;
        cb.onTtft(Date.now() - t0);
      }
      handle(parser.push(delta));
    }
  } catch (e) {
    if (signal.aborted) return { cancelled: true, speech };
    cb.onError(`LLM error: ${(e as Error).message}`);
    return { cancelled: false, speech };
  }
  if (signal.aborted) return { cancelled: true, speech };

  handle(parser.end());
  const rest = chunker.flush();
  if (rest) tts.speak(rest);
  ended = true;

  if (tts.pending > 0) {
    const safety = setTimeout(() => {
      errored = true;
      cb.onError("TTS timed out");
      tts.onDrain();
    }, 20000);
    // onDrain resolves `drained` because ended is now true; also resolves on abort/error.
    await drained.finally(() => clearTimeout(safety));
  }
  if (signal.aborted) return { cancelled: true, speech };
  if (!errored) cb.onEnd();
  return { cancelled: false, speech };
}
