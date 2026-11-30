import type { Mode, Rubric } from "@shared/rubric";
import { useApp, type ServerInfo } from "./store";

export const RELAY_URL = process.env.NEXT_PUBLIC_RELAY_URL ?? "ws://localhost:8787";
export const RELAY_HTTP = process.env.NEXT_PUBLIC_RELAY_HTTP ?? "http://localhost:8787";

export const RELAY_HOST = (() => {
  try { return new URL(RELAY_HTTP).host; } catch { return RELAY_HTTP; }
})();
export const unreachableMessage = () => `Can't reach the examiner server at ${RELAY_HOST}. Is the relay running?`;
export const KEY_NOT_SET_MESSAGE = "SARVAM_API_KEY is not set on the server. Add it to .env (see .env.example) and restart.";

/** fetch that turns network failures into a friendly message and flags the server as unreachable. */
async function relayFetch(path: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(`${RELAY_HTTP}${path}`, init);
  } catch {
    useApp.setState((st) => ({ server: { status: "unreachable", retrying: st.server.retrying } }));
    throw new Error(unreachableMessage());
  }
}

/** Probe /health. Never throws. */
export async function checkHealth(timeoutMs = 2500): Promise<ServerInfo> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(`${RELAY_HTTP}/health`, { signal: ctl.signal, cache: "no-store" });
    if (!res.ok) return { status: "unreachable" };
    const j = await res.json();
    const keys = { sarvam: !!j?.keys?.sarvam, llm: !!j?.keys?.llm };
    return { status: keys.sarvam ? "ok" : "no_key", keys };
  } catch {
    return { status: "unreachable" };
  } finally {
    clearTimeout(t);
  }
}

async function parse(res: Response): Promise<Rubric> {
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const j = await res.json();
      if (j?.error === "key_not_set") {
        useApp.setState({ server: { status: "no_key", keys: { sarvam: false, llm: false } } });
        throw new Error(j.message ?? KEY_NOT_SET_MESSAGE);
      }
      if (j?.error) msg = typeof j.error === "string" ? j.error : (j.error.message ?? msg);
      else if (j?.message) msg = j.message;
    } catch (e) { if (e instanceof Error && e.message !== "Unexpected end of JSON input" && !(e instanceof SyntaxError)) throw e; }
    throw new Error(msg);
  }
  const j = await res.json();
  return (j.rubric ?? j) as Rubric;
}

export async function fetchDemoRubric(mode: Mode): Promise<Rubric> {
  return parse(await relayFetch(`/api/rubric/demo?mode=${mode}`));
}

export async function postRubric(input: File | string, mode: Mode): Promise<Rubric> {
  if (typeof input === "string") {
    return parse(await relayFetch("/api/rubric", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: input, mode }),
    }));
  }
  const fd = new FormData();
  fd.append("mode", mode);
  fd.append("file", input);
  return parse(await relayFetch("/api/rubric", { method: "POST", body: fd }));
}
