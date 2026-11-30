import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocket } from "ws";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PORT = 8791;
const HTTP = `http://127.0.0.1:${PORT}`;
let fails = 0;
const check = (n: string, ok: boolean) => { console.log(`${ok ? "ok  " : "FAIL"} ${n}`); if (!ok) fails++; };

const relay = spawn(process.execPath, [path.join(root, "node_modules/tsx/dist/cli.mjs"), "server/index.ts"], {
  cwd: root,
  env: { ...process.env, SARVAM_API_KEY: "", SARVAM_TOKEN_FACTORY_KEY: "", RELAY_PORT: String(PORT) },
  stdio: "ignore",
});
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    try { up = (await fetch(`${HTTP}/health`)).ok; } catch { await new Promise((r) => setTimeout(r, 250)); }
  }
  check("keyless relay boots, /health 200", up);
  const h: any = await (await fetch(`${HTTP}/health`)).json();
  check("health keys all false", h.ok === true && h.keys?.sarvam === false && h.keys?.llm === false);
  const d = await fetch(`${HTTP}/api/rubric/demo?mode=viva`);
  check("demo rubric works without keys", d.ok && Array.isArray(((await d.json()) as any).keywords));
  const r = await fetch(`${HTTP}/api/rubric`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "x".repeat(60) }) });
  const j: any = await r.json();
  check("POST /api/rubric -> 503 key_not_set", r.status === 503 && j.error === "key_not_set" && /SARVAM_API_KEY/.test(j.message));
  const err: any = await new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/session`);
    const t = setTimeout(() => resolve(null), 4000);
    ws.on("open", () => ws.send(JSON.stringify({ type: "start", mode: "viva", rubricId: "demo-viva" })));
    ws.on("message", (d, bin) => { if (!bin) { const m = JSON.parse(d.toString()); if (m.type === "error") { clearTimeout(t); resolve(m); } } });
  });
  check("WS start -> fatal key_not_set", err?.fatal === true && err?.code === "key_not_set");
} finally {
  relay.kill();
}
process.exit(fails ? 1 : 0);
