import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";
import { startMock, LLM_CHUNK_DELAY_MS, LLM_FIRST_DELAY_MS, TTS_FIRST_AUDIO_DELAY_MS } from "./mockSarvam";

const MOCK_PORT = 8791;
const RELAY_PORT = 8790;
const HTTP = `http://127.0.0.1:${RELAY_PORT}`;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

let failures = 0;
let passes = 0;
function check(name: string, ok: boolean, detail = ""): void {
  if (ok) passes++;
  else failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${!ok && detail ? `  -- ${detail}` : ""}`);
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Ev = { t: number; kind: "json"; m: any } | { t: number; kind: "bin"; len: number; riff: boolean; turnId: string };

let turnStartSeq = 0;
const metricsByGlobalTurn: { idx: number; ttftMs: number; firstAudioMs: number; turnId: string }[] = [];

class Client {
  ev: Ev[] = [];
  ws: WebSocket;
  closed = false;
  closeCode = 0;
  private curTurn = "";
  private turnIdx = new Map<string, number>();
  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.ws.binaryType = "nodebuffer";
    this.ws.on("message", (d, isBin) => {
      const t = Date.now();
      if (isBin) {
        const b = d as Buffer;
        this.ev.push({ t, kind: "bin", len: b.length, riff: b.length >= 4 && b.toString("latin1", 0, 4) === "RIFF", turnId: this.curTurn });
        return;
      }
      const m = JSON.parse(d.toString());
      if (m.type === "turn_start") {
        this.curTurn = m.turnId;
        this.turnIdx.set(m.turnId, turnStartSeq++);
      }
      if (m.type === "metrics") metricsByGlobalTurn.push({ idx: this.turnIdx.get(m.turnId) ?? -1, ttftMs: m.ttftMs, firstAudioMs: m.firstAudioMs, turnId: m.turnId });
      this.ev.push({ t, kind: "json", m });
    });
    this.ws.on("close", (c) => {
      this.closed = true;
      this.closeCode = c;
    });
    this.ws.on("error", () => {});
  }
  open(): Promise<void> {
    return new Promise((res, rej) => {
      this.ws.once("open", () => res());
      this.ws.once("error", rej);
    });
  }
  send(o: unknown): void {
    this.ws.send(JSON.stringify(o));
  }
  async waitFor(pred: (e: Ev, i: number) => boolean, timeoutMs = 8000, from = 0): Promise<number> {
    const t0 = Date.now();
    for (;;) {
      for (let i = from; i < this.ev.length; i++) if (pred(this.ev[i], i)) return i;
      if (Date.now() - t0 > timeoutMs) return -1;
      await sleep(10);
    }
  }
  json(type: string, from = 0, turnId?: string): number {
    for (let i = from; i < this.ev.length; i++) {
      const e = this.ev[i];
      if (e.kind === "json" && e.m.type === type && (!turnId || e.m.turnId === turnId)) return i;
    }
    return -1;
  }
  waitType(type: string, from = 0, timeoutMs = 8000, turnId?: string): Promise<number> {
    return this.waitFor((e) => e.kind === "json" && e.m.type === type && (!turnId || e.m.turnId === turnId), timeoutMs, from);
  }
}

function ordered(c: Client, turnId: string, types: string[]): { ok: boolean; idxs: number[] } {
  let from = 0;
  const idxs: number[] = [];
  for (const t of types) {
    const i = c.json(t, from, turnId);
    idxs.push(i);
    if (i < 0) return { ok: false, idxs };
    from = i;
  }
  return { ok: true, idxs };
}

async function waitHealth(): Promise<boolean> {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${HTTP}/health`);
      if (r.ok) return true;
    } catch {}
    await sleep(250);
  }
  return false;
}

async function main(): Promise<void> {
  const mock = await startMock(MOCK_PORT);
  const relayLogs: string[] = [];
  const relay = spawn(process.execPath, [path.join(root, "node_modules/tsx/dist/cli.mjs"), "server/index.ts"], {
    cwd: root,
    env: {
      ...process.env,
      SARVAM_API_KEY: "test",
      SARVAM_TOKEN_FACTORY_KEY: "",
      RELAY_PORT: String(RELAY_PORT),
      SARVAM_STT_URL: `ws://127.0.0.1:${MOCK_PORT}/stt`,
      SARVAM_TTS_URL: `ws://127.0.0.1:${MOCK_PORT}/tts`,
      SARVAM_LLM_BASE_URL: `http://127.0.0.1:${MOCK_PORT}/v2`,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  relay.stdout!.on("data", (d) => relayLogs.push(String(d)));
  relay.stderr!.on("data", (d) => relayLogs.push(String(d)));
  const cleanup = async () => {
    try {
      relay.kill();
    } catch {}
    await mock.close();
  };

  try {
    check("relay starts and /health ok", await waitHealth());
    const h: any = await (await fetch(`${HTTP}/health`)).json();
    check("health reports keys shape", h.ok === true && h.keys?.sarvam === true && h.keys?.llm === true && !JSON.stringify(h).includes("key-"));

    // ---------- HTTP rubric ----------
    const src = "Primary keys uniquely identify rows; foreign keys reference primary keys in other tables to keep integrity.";
    const r1 = await fetch(`${HTTP}/api/rubric`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: src, mode: "viva" }) });
    const j1: any = await r1.json();
    check("POST /api/rubric JSON -> rubric", r1.status === 200 && j1.keywords?.length === 2 && j1.checkpoints?.length === 1 && j1.probes?.length === 1, JSON.stringify(j1).slice(0, 200));
    const fd = new FormData();
    fd.append("mode", "placement");
    fd.append("file", new Blob([src + " Extra line about joins and normalization in databases."], { type: "text/plain" }), "notes.txt");
    const r2 = await fetch(`${HTTP}/api/rubric`, { method: "POST", body: fd });
    const j2: any = await r2.json();
    check("POST /api/rubric multipart .txt -> rubric", r2.status === 200 && j2.keywords?.length === 2 && j2.mode === "placement", `${r2.status} ${JSON.stringify(j2).slice(0, 200)}`);
    const r3 = await fetch(`${HTTP}/api/rubric`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: src, mode: "viva" }) });
    check("rubric repeat is cached", r3.headers.get("x-rubric-cached") === "true");
    const r4 = await fetch(`${HTTP}/api/rubric`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "short" }) });
    check("rubric too-short -> 400", r4.status === 400);

    // ---------- session A: opening + user turn ----------
    const A = new Client(`ws://127.0.0.1:${RELAY_PORT}/session`);
    await A.open();
    A.send({ type: "start", mode: "viva", rubricId: "demo-viva" });
    check("ready received", (await A.waitType("ready")) >= 0);
    const endIdx = await A.waitType("tts_end");
    check("opening turn completes (tts_end)", endIdx >= 0, relayLogs.join("").slice(-800));
    const ts = A.json("turn_start");
    const t1 = ts >= 0 ? (A.ev[ts] as any).m.turnId : "";
    const ord = ordered(A, t1, ["turn_start", "ui_state", "examiner_delta", "tts_start", "tts_end"]);
    check("opening order turn_start<ui_state<examiner_delta<tts_start<tts_end", ord.ok && ord.idxs.every((v, i, a) => i === 0 || v >= a[i - 1]), JSON.stringify(ord.idxs));
    const ui = A.json("ui_state");
    check("ui_state header parsed from split chunks", ui >= 0 && JSON.stringify((A.ev[ui] as any).m.hit_keywords) === '["foreign key"]' && (A.ev[ui] as any).m.english_bridge.includes("links tables"));
    const tsi = A.json("tts_start");
    check("tts_start sampleRate 24000", tsi >= 0 && (A.ev[tsi] as any).m.sampleRate === 24000);
    const bins = A.ev.filter((e) => e.kind === "bin") as Extract<Ev, { kind: "bin" }>[];
    check("binary audio received, no RIFF header leaked", bins.length >= 3 && bins.every((b) => !b.riff && b.len % 2 === 0));
    check("first audio frame header stripped (4800 B)", bins[0]?.len === 4800, String(bins[0]?.len));
    const firstBinIdx = A.ev.findIndex((e) => e.kind === "bin");
    check("audio between tts_start and tts_end", firstBinIdx > tsi && firstBinIdx < A.json("tts_end"));
    const speechText = A.ev.filter((e) => e.kind === "json" && e.m.type === "examiner_delta").map((e: any) => e.m.text).join("");
    check("examiner speech has no JSON header leaked", speechText.length > 20 && !speechText.includes("hit_keywords") && !speechText.includes("{"), speechText.slice(0, 80));
    const binsOpening = bins.length;
    check("all clauses synthesized (3 frames per flush)", binsOpening % 3 === 0 && binsOpening >= 9, String(binsOpening));

    // stream user audio ~1.5 s
    const mark = A.ev.length;
    const pcm = Buffer.alloc(3200);
    for (let i = 0; i < pcm.length; i += 2) pcm.writeInt16LE(Math.round(Math.sin(i / 20) * 3000), i);
    for (let i = 0; i < 15; i++) {
      A.ws.send(pcm);
      await sleep(100);
    }
    check("stt_partial relayed", (await A.waitType("stt_partial", mark, 3000)) >= 0);
    check("vad speech_start relayed", A.ev.slice(mark).some((e) => e.kind === "json" && e.m.type === "vad" && e.m.event === "speech_start"));
    const fin = await A.waitType("stt_final", mark, 3000);
    check("stt_final relayed with timings", fin >= 0 && (A.ev[fin] as any).m.startMs === 300 && (A.ev[fin] as any).m.endMs === 1100);
    check("mock STT received audio", mock.stats.sttAudioBytes >= 15 * 3200 - 3200, String(mock.stats.sttAudioBytes));
    const tsU = await A.waitType("turn_start", fin, 3000);
    check("user turn starts after stt_final", tsU > fin);
    const uTurn = tsU >= 0 ? (A.ev[tsU] as any).m.turnId : "";
    const endU = await A.waitType("tts_end", tsU, 8000, uTurn);
    const ordU = ordered(A, uTurn, ["turn_start", "ui_state", "examiner_delta", "tts_start", "tts_end"]);
    check("user turn: ui_state + audio + tts_end", endU >= 0 && ordU.ok);
    const userCall = mock.stats.llmCalls.find((c) => c.userMsg.includes("matlab foreign key basically"));
    check("final transcript forwarded to LLM as user message", !!userCall);
    check("user-turn audio frames arrived", A.ev.slice(tsU, endU).some((e) => e.kind === "bin"));

    // ---------- language: auto follows detected STT language ----------
    const openTs = A.ev.find((e) => e.kind === "json" && e.m.type === "tts_start") as any;
    check("opening tts_start.lang is en-IN before any detection", openTs?.m.lang === "en-IN", String(openTs?.m.lang));
    check("stt_final carries detected language", (A.ev[fin] as any).m.language === "hi-IN", String((A.ev[fin] as any).m.language));
    const uTs = A.ev[A.json("tts_start", fin)] as any;
    check("auto replyLang: next tts_start.lang follows detection (hi-IN)", uTs?.m.lang === "hi-IN", String(uTs?.m.lang));
    check("auto replyLang: TTS socket configured with hi-IN", mock.stats.ttsLangs.includes("hi-IN"), mock.stats.ttsLangs.join(","));
    check("user turn message carries [reply_lang=hi-IN]", !!userCall && userCall.userMsg.includes("[reply_lang=hi-IN]"), userCall?.userMsg.slice(0, 60));

    // ---------- openings, raw history, quote stripping ----------
    const openCall = mock.stats.llmCalls[0];
    check("opening sent as APP NOTE with reply_lang tag", !!openCall && openCall.userMsg.startsWith("[reply_lang=en-IN]") && openCall.userMsg.includes("[APP NOTE: Session start") && !openCall.userMsg.includes("STUDENT: Session start"), openCall?.userMsg.slice(0, 80));
    const histCall = mock.stats.llmCalls.find((c) => c.userMsg.includes("matlab foreign key basically"));
    const prevAssistant = histCall?.msgs.filter((m) => m.role === "assistant").pop();
    check("assistant history keeps the JSON header line", !!prevAssistant && prevAssistant.content.startsWith('{"hit_keywords":["foreign key"]') && prevAssistant.content.includes("\n"), prevAssistant?.content.slice(0, 80));
    const allSpeech = A.ev.filter((e) => e.kind === "json" && e.m.type === "examiner_delta").map((e: any) => e.m.text).join("");
    check("quotes stripped from captions, contractions kept", !allSpeech.includes('"') && allSpeech.includes("don't"), allSpeech.slice(0, 60));

    // ---------- session G: wrap-up note fires once coverage is complete ----------
    const G = new Client(`ws://127.0.0.1:${RELAY_PORT}/session`);
    await G.open();
    G.send({ type: "start", mode: "viva", rubricId: j1.id });
    await G.waitType("tts_end");
    const gm = G.ev.length;
    for (let i = 0; i < 15; i++) {
      G.ws.send(pcm);
      await sleep(100);
    }
    await G.waitType("tts_end", gm, 6000);
    const wrapCalls = mock.stats.llmCalls.filter((c) => c.userMsg.includes("Every checkpoint is now covered"));
    check("wrap-up note sent exactly once on the next user turn", wrapCalls.length === 1 && wrapCalls[0].userMsg.includes("matlab foreign"), String(wrapCalls.length));
    G.send({ type: "end" });

    // ---------- session F: forced replyLang overrides detection ----------
    const F = new Client(`ws://127.0.0.1:${RELAY_PORT}/session`);
    await F.open();
    F.send({ type: "start", mode: "viva", rubricId: "demo-viva", replyLang: "kn-IN" });
    const fTsOpen = await F.waitType("tts_start");
    check("forced replyLang: opening tts_start.lang kn-IN", fTsOpen >= 0 && (F.ev[fTsOpen] as any).m.lang === "kn-IN");
    check("forced replyLang: TTS configured kn-IN", mock.stats.ttsLangs.includes("kn-IN"));
    await F.waitType("tts_end");
    const fm2 = F.ev.length;
    for (let i = 0; i < 15; i++) {
      F.ws.send(pcm);
      await sleep(100);
    }
    const fFin = await F.waitType("stt_final", fm2, 3000);
    check("forced: stt_final still reports detected hi-IN", fFin >= 0 && (F.ev[fFin] as any).m.language === "hi-IN");
    const fTs2 = await F.waitType("tts_start", fFin, 5000);
    check("forced replyLang stays kn-IN after hi-IN detection", fTs2 >= 0 && (F.ev[fTs2] as any).m.lang === "kn-IN");
    check("forced: LLM tag reply_lang=kn-IN", mock.stats.llmCalls.some((c) => c.userMsg.includes("matlab foreign") && c.userMsg.includes("[reply_lang=kn-IN]")));
    F.send({ type: "end" });

    // ---------- session B: barge-in + flash ----------
    const B = new Client(`ws://127.0.0.1:${RELAY_PORT}/session`);
    await B.open();
    B.send({ type: "start", mode: "viva", rubricId: "demo-viva" });
    const bTs = await B.waitType("turn_start");
    const bTurn = (B.ev[bTs] as any).m.turnId;
    check("barge-in: audio flowing", (await B.waitFor((e) => e.kind === "bin")) >= 0);
    const sentAt = Date.now();
    B.send({ type: "barge_in" });
    const cancel = await B.waitType("turn_cancel", 0, 3000);
    const cm = cancel >= 0 ? (B.ev[cancel] as any).m : null;
    check("turn_cancel{reason:barge_in} for the turn", !!cm && cm.reason === "barge_in" && cm.turnId === bTurn, JSON.stringify(cm));
    const cancelLatency = cancel >= 0 ? B.ev[cancel].t - sentAt : -1;
    await sleep(700);
    const after = B.ev.slice(cancel + 1).filter((e) => e.kind === "bin" && e.turnId === bTurn);
    check("no binary audio for cancelled turn after turn_cancel", after.length === 0, `${after.length} frames`);
    check("no tts_end for cancelled turn", B.ev.every((e) => !(e.kind === "json" && e.m.type === "tts_end" && e.m.turnId === bTurn)));
    check("mock LLM stream aborted on barge-in", mock.stats.llmCalls.some((c) => c.aborted), "no aborted call");
    console.log(`INFO  barge_in -> turn_cancel latency ${cancelLatency} ms`);

    // flash grill
    const fm = B.ev.length;
    B.send({ type: "flash_grill", keywords: ["primary key", "foreign key"] });
    const fTs = await B.waitType("turn_start", fm);
    const fTurn = fTs >= 0 ? (B.ev[fTs] as any).m.turnId : "";
    const fEnd = await B.waitType("tts_end", fm, 8000, fTurn);
    const ordF = ordered(B, fTurn, ["turn_start", "ui_state", "examiner_delta", "tts_start", "tts_end"]);
    check("flash_grill starts a flash turn with audio", fEnd >= 0 && ordF.ok);
    check("flash prompt sent to LLM", mock.stats.llmCalls.some((c) => c.userMsg.includes("Flash drill")));

    // end
    B.send({ type: "end" });
    await B.waitFor(() => B.closed, 3000);
    check("end -> client socket closed (1000)", B.closed && B.closeCode === 1000, String(B.closeCode));
    A.send({ type: "end" });
    await A.waitFor(() => A.closed, 3000);
    check("session A closed on end", A.closed);
    await sleep(600);
    check("relay healthy after sessions", (await fetch(`${HTTP}/health`)).ok && relay.exitCode === null);
    const C = new Client(`ws://127.0.0.1:${RELAY_PORT}/session`);
    await C.open();
    C.send({ type: "start", mode: "viva", rubricId: "nope" });
    await C.waitType("error", 0, 2000);
    const ce = C.json("error");
    check("unknown rubricId -> fatal error + close", ce >= 0 && (C.ev[ce] as any).m.fatal === true);
    // abrupt client disconnect mid-turn
    const D = new Client(`ws://127.0.0.1:${RELAY_PORT}/session`);
    await D.open();
    D.send({ type: "start", mode: "placement", rubricId: "demo-placement" });
    await D.waitFor((e) => e.kind === "bin");
    D.ws.terminate();
    await sleep(500);
    check("relay survives abrupt disconnect mid-turn", (await fetch(`${HTTP}/health`)).ok && relay.exitCode === null);

    // ---------- metrics ----------
    console.log("\nPer-turn relay metrics (mock: LLM first chunk %dms, chunk %dms, TTS first audio %dms):", LLM_FIRST_DELAY_MS, LLM_CHUNK_DELAY_MS, TTS_FIRST_AUDIO_DELAY_MS);
    const expectedFirstAudio = LLM_FIRST_DELAY_MS + 3 * LLM_CHUNK_DELAY_MS + TTS_FIRST_AUDIO_DELAY_MS;
    let worst = 0;
    for (const m of metricsByGlobalTurn.sort((a, b) => a.idx - b.idx)) {
      const call = mock.stats.llmCalls[m.idx];
      const inherentTtft = call && call.tFirstChunk ? call.tFirstChunk - call.tReq : LLM_FIRST_DELAY_MS;
      const ttftOv = m.ttftMs - inherentTtft;
      const faOv = m.firstAudioMs - expectedFirstAudio;
      worst = Math.max(worst, ttftOv, faOv);
      console.log(`  turn#${m.idx} ${m.turnId}: ttft=${m.ttftMs}ms firstAudio=${m.firstAudioMs}ms  overhead: ttft ${ttftOv}ms, firstAudio ${faOv}ms`);
    }
    check("metrics emitted for turns", metricsByGlobalTurn.length >= 3, String(metricsByGlobalTurn.length));
    check("relay-added overhead <= 150 ms on every turn", worst <= 150, `worst ${worst} ms`);
  } catch (e) {
    check("e2e ran without exception", false, (e as Error).stack ?? String(e));
    console.log("--- relay log tail ---\n" + relayLogs.join("").slice(-2500));
  } finally {
    await cleanup();
  }
  console.log(`\n${failures === 0 ? "PASS" : "FAIL"}: ${passes} passed, ${failures} failed`);
  process.exit(failures === 0 ? 0 : 1);
}

void main();
