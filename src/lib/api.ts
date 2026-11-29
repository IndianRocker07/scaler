import type { Mode, Rubric } from "@shared/rubric";

export const RELAY_URL = process.env.NEXT_PUBLIC_RELAY_URL ?? "ws://localhost:8787";
export const RELAY_HTTP = process.env.NEXT_PUBLIC_RELAY_HTTP ?? "http://localhost:8787";

async function parse(res: Response): Promise<Rubric> {
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const j = await res.json();
      if (j?.error) msg = typeof j.error === "string" ? j.error : (j.error.message ?? msg);
      else if (j?.message) msg = j.message;
    } catch { /* ignore */ }
    throw new Error(msg);
  }
  const j = await res.json();
  return (j.rubric ?? j) as Rubric;
}

export async function fetchDemoRubric(mode: Mode): Promise<Rubric> {
  return parse(await fetch(`${RELAY_HTTP}/api/rubric/demo?mode=${mode}`));
}

export async function postRubric(input: File | string, mode: Mode): Promise<Rubric> {
  if (typeof input === "string") {
    return parse(await fetch(`${RELAY_HTTP}/api/rubric`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: input, mode }),
    }));
  }
  const fd = new FormData();
  fd.append("mode", mode);
  fd.append("file", input);
  return parse(await fetch(`${RELAY_HTTP}/api/rubric`, { method: "POST", body: fd }));
}
