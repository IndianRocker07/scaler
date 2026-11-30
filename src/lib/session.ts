"use client";
import type { ServerMsg } from "@shared/protocol";
import { toSpeechLang } from "@shared/languages";
import type { Mode, Rubric } from "@shared/rubric";
import { useApp, emptyMetrics, type Note, type TranscriptSegment } from "./store";
import { startMic, type MicHandle } from "./audio/mic";
import { PcmPlayer } from "./audio/player";
import { Vad } from "./audio/vad";
import { openRelay, type RelaySocket } from "./ws";
import { fetchDemoRubric, postRubric, RELAY_URL, KEY_NOT_SET_MESSAGE, unreachableMessage } from "./api";
import { matchKeywords, normalize } from "./keywords";
import { computeScorecard, mergeFillers } from "./metrics";

const FLASH_MS = 180_000;
const VERIFY_MS = 900;
const MAX_FLASH_TARGETS = 10;

const st = () => useApp.getState();

// ---- module-level engine state (single session at a time) ----
let ctx: AudioContext | null = null;
let mic: MicHandle | null = null;
let player: PcmPlayer | null = null;
let ws: RelaySocket | null = null;
let vad: Vad | null = null;
let raf = 0;
let lastTick = 0;
let micRms = 0;
let pendingTalkMs = 0;
let ttsEnded = true;
let curExaminerSeg: string | null = null;
let lastUserFinal = "";
let flashTimer: ReturnType<typeof setTimeout> | null = null;
let interruptTimer: ReturnType<typeof setTimeout> | null = null;
const verifyTimers = new Map<string, ReturnType<typeof setTimeout>>();
let closingIntentionally = false;
let starting = false;
let segCounter = 0;

const nid = (p: string) => `${p}${Date.now().toString(36)}${(segCounter++).toString(36)}`;

// ---------------- rubric ----------------
export async function loadDemoRubric(mode: Mode): Promise<Rubric> {
  const rubric = await fetchDemoRubric(mode);
  useApp.setState({ rubric });
  return rubric;
}

export async function uploadSource(input: File | string, mode: Mode): Promise<Rubric> {
  const rubric = await postRubric(input, mode);
  useApp.setState({ rubric });
  return rubric;
}

// ---------------- helpers ----------------
function canonicalToId(rubric: Rubric, s: string): string | null {
  const n = normalize(s);
  for (const k of rubric.keywords) {
    if (normalize(k.canonical) === n || k.aliases.some((a) => normalize(a) === n)) return k.id;
  }
  return matchKeywords(s, rubric)[0] ?? null;
}

function markHit(id: string, verifyAfter = VERIFY_MS) {
  const s = st();
  const cur = s.keywordStates[id] ?? "idle";
  if (cur === "flagged" || cur === "verified") return;
  if (cur === "idle") s.setKeywordState(id, "hit");
  if (!verifyTimers.has(id)) {
    verifyTimers.set(id, setTimeout(() => {
      verifyTimers.delete(id);
      if ((st().keywordStates[id] ?? "idle") === "hit") st().setKeywordState(id, "verified");
    }, verifyAfter));
  }
  noteFlash([id]);
}

function noteFlash(ids: string[]) {
  const f = st().flash;
  if (!f || st().phase !== "flash") return;
  const add = ids.filter((id) => f.targetIds.includes(id) && !f.clearedIds.includes(id));
  if (add.length) useApp.setState({ flash: { ...f, clearedIds: [...f.clearedIds, ...add] } });
}

function clearVerifyTimers() {
  verifyTimers.forEach((t) => clearTimeout(t));
  verifyTimers.clear();
}

function finalizeExaminerSeg() {
  if (!curExaminerSeg) return;
  const id = curExaminerSeg;
  curExaminerSeg = null;
  useApp.setState((s) => ({ segments: s.segments.map((g) => (g.id === id ? { ...g, final: true } : g)) }));
}

function doBargeIn() {
  if (!player) return;
  player.cancelTurn();
  ttsEnded = true;
  ws?.send({ type: "barge_in" });
  finalizeExaminerSeg();
  useApp.setState({ voice: "interrupted" });
  if (interruptTimer) clearTimeout(interruptTimer);
  interruptTimer = setTimeout(() => {
    if (st().voice === "interrupted") useApp.setState({ voice: "listening" });
  }, 600);
}

// ---------------- server events ----------------
function onServerMsg(m: ServerMsg) {
  const s = st();
  const rubric = s.rubric;
  switch (m.type) {
    case "stt_partial": {
      useApp.setState({ partial: m.text });
      if (rubric) matchKeywords(m.text, rubric).forEach((id) => markHit(id));
      break;
    }
    case "stt_final": {
      const text = m.text.trim();
      if (!text) { useApp.setState({ partial: "" }); break; }
      const ids = rubric ? matchKeywords(text, rubric) : [];
      ids.forEach((id) => markHit(id));
      lastUserFinal = text;
      { const dl = toSpeechLang(m.language); if (dl) useApp.setState({ detectedLang: dl }); }
      const seg: TranscriptSegment = { id: nid("u"), speaker: "user", text, final: true, keywordIds: ids, at: Date.now() };
      const f = mergeFillers(s.metrics, text);
      useApp.setState({
        segments: [...s.segments, seg],
        partial: "",
        voice: s.voice === "speaking" ? s.voice : "thinking",
        metrics: { ...s.metrics, ...f, turns: s.metrics.turns + 1 },
      });
      break;
    }
    case "ui_state": {
      const newNotes: Note[] = [];
      if (rubric) {
        const kwName = (id: string) => rubric.keywords.find((k) => k.id === id)?.canonical ?? id;
        for (const c of m.hit_keywords ?? []) {
          const id = canonicalToId(rubric, c);
          if (id && !st().notes.some((n) => n.kind === "hit" && n.keywordIds[0] === id))
            newNotes.push({ id: nid("n"), kind: "hit", text: kwName(id), keywordIds: [id], at: Date.now() });
        }
        for (const c of m.flagged_keywords ?? []) {
          const id = canonicalToId(rubric, c);
          if (id) newNotes.push({ id: nid("n"), kind: "flag", text: kwName(id), keywordIds: [id], at: Date.now() });
        }
        for (const c of m.hit_keywords ?? []) {
          const id = canonicalToId(rubric, c);
          if (!id) continue;
          const cur = st().keywordStates[id] ?? "idle";
          if (cur === "idle") markHit(id, 350); // show the hit animation first, then verify
          else if (cur === "hit") markHit(id, 350);
          else noteFlash([id]);
        }
        for (const c of m.flagged_keywords ?? []) {
          const id = canonicalToId(rubric, c);
          if (!id) continue;
          const t = verifyTimers.get(id);
          if (t) { clearTimeout(t); verifyTimers.delete(id); }
          if ((st().keywordStates[id] ?? "idle") !== "verified") st().setKeywordState(id, "flagged");
        }
      }
      const br = (m.english_bridge ?? "").trim();
      if (br) {
        const kws = rubric ? matchKeywords(br, rubric).map((id) => rubric.keywords.find((k) => k.id === id)!.canonical) : [];
        const cur = st();
        newNotes.push({
          id: nid("n"), kind: "bridge", text: br, said: lastUserFinal,
          keywordIds: rubric ? matchKeywords(br, rubric) : [], at: Date.now(),
        });
        useApp.setState({
          bridge: { id: nid("b"), said: lastUserFinal, sayItLike: br, keywords: kws, at: Date.now() },
          metrics: { ...cur.metrics, bridgesShown: cur.metrics.bridgesShown + 1 },
        });
      }
      if (newNotes.length) useApp.setState((x) => ({ notes: [...x.notes, ...newNotes].slice(-60) }));
      break;
    }
    case "turn_start": {
      const seg: TranscriptSegment = { id: nid("e"), speaker: "examiner", text: "", final: false, keywordIds: [], at: Date.now() };
      curExaminerSeg = seg.id;
      useApp.setState({ segments: [...s.segments, seg], examinerLine: "" });
      break;
    }
    case "examiner_delta": {
      if (!curExaminerSeg) {
        const seg: TranscriptSegment = { id: nid("e"), speaker: "examiner", text: "", final: false, keywordIds: [], at: Date.now() };
        curExaminerSeg = seg.id;
        useApp.setState({ segments: [...s.segments, seg] });
      }
      const id = curExaminerSeg;
      useApp.setState((x) => ({
        examinerLine: x.examinerLine + m.text,
        segments: x.segments.map((g) => (g.id === id ? { ...g, text: g.text + m.text } : g)),
      }));
      break;
    }
    case "tts_start": {
      player?.beginTurn(m.turnId, m.sampleRate);
      { const sl = toSpeechLang(m.lang); if (sl) useApp.setState({ speakingLang: sl }); }
      vad?.resetAnswer();
      ttsEnded = false;
      if (interruptTimer) { clearTimeout(interruptTimer); interruptTimer = null; }
      useApp.setState({ voice: "speaking" });
      break;
    }
    case "tts_end": {
      ttsEnded = true; // rAF loop flips to listening once playback drains
      finalizeExaminerSeg();
      break;
    }
    case "turn_cancel": {
      player?.cancelTurn(m.turnId);
      ttsEnded = true;
      finalizeExaminerSeg();
      if (st().voice === "speaking" || st().voice === "thinking") useApp.setState({ voice: "listening" });
      break;
    }
    case "metrics": {
      useApp.setState({ metrics: { ...s.metrics, lastTtftMs: m.ttftMs, lastFirstAudioMs: m.firstAudioMs } });
      break;
    }
    case "error": {
      if (m.code === "key_not_set") useApp.setState({ server: { status: "no_key", keys: { sarvam: false, llm: false } } });
      useApp.setState({ error: m.message });
      if (m.fatal) finishSession(false);
      break;
    }
    default:
      break; // ready, vad: not needed
  }
}

// ---------------- engine lifecycle ----------------
function tick(now: number) {
  raf = requestAnimationFrame(tick);
  if (now - lastTick < 33) return;
  lastTick = now;
  const s = st();
  const micLevel = Math.min(1, micRms * 6);
  const ttsLevel = player ? player.getLevel() : 0;
  const patch: Partial<typeof s> = {};
  if (Math.abs(micLevel - s.micLevel) > 0.01) patch.micLevel = micLevel;
  if (Math.abs(ttsLevel - s.ttsLevel) > 0.01) patch.ttsLevel = ttsLevel;
  if (pendingTalkMs >= 250) {
    patch.metrics = { ...s.metrics, userTalkMs: s.metrics.userTalkMs + pendingTalkMs };
    pendingTalkMs = 0;
  }
  if (s.voice === "speaking" && ttsEnded && player && !player.isPlaying()) patch.voice = "listening";
  if (Object.keys(patch).length) useApp.setState(patch);
}

async function connect(mode: Mode, rubricId: string) {
  // AudioContext created synchronously inside the user gesture.
  ctx = new AudioContext({ latencyHint: "interactive" });
  void ctx.resume();
  player = new PcmPlayer(ctx);
  ttsEnded = true;
  curExaminerSeg = null;
  closingIntentionally = false;
  vad = new Vad(mode, {
    onBargeIn: doBargeIn,
    onHesitation: () => { const m = st().metrics; useApp.setState({ metrics: { ...m, hesitationPauses: m.hesitationPauses + 1 } }); },
    onTalk: (ms) => { pendingTalkMs += ms; },
  }, () => !!player?.isPlaying());
  mic = await startMic(
    ctx,
    (pcm) => ws?.sendBinary(pcm),
    (rms) => { micRms = rms; vad?.feed(rms); },
  );
  ws = await openRelay(`${RELAY_URL}/session`, {
    onMessage: onServerMsg,
    onBinary: (b) => player?.push(b),
    onClose: () => {
      if (!closingIntentionally && (st().phase === "live" || st().phase === "flash")) {
        useApp.setState({ error: "Connection to the examiner was lost." });
        finishSession(false);
      }
    },
  });
  ws.send({ type: "start", mode, rubricId, replyLang: st().replyLang });
  lastTick = 0;
  raf = requestAnimationFrame(tick);
}

function teardown(sendEnd: boolean) {
  closingIntentionally = true;
  if (sendEnd) ws?.send({ type: "end" });
  cancelAnimationFrame(raf);
  raf = 0;
  mic?.stop(); mic = null;
  player?.close(); player = null;
  ws?.close(); ws = null;
  vad = null;
  if (ctx) { void ctx.close().catch(() => {}); ctx = null; }
  if (interruptTimer) { clearTimeout(interruptTimer); interruptTimer = null; }
  micRms = 0; pendingTalkMs = 0;
  useApp.setState({ micLevel: 0, ttsLevel: 0 });
}

function flushTalk() {
  if (pendingTalkMs > 0) {
    const m = st().metrics;
    useApp.setState({ metrics: { ...m, userTalkMs: m.userTalkMs + pendingTalkMs } });
    pendingTalkMs = 0;
  }
}

/** Ends whichever session is active and lands on the scorecard (or keeps the main one after flash). */
function finishSession(sendEnd: boolean) {
  const wasFlash = st().phase === "flash";
  if (flashTimer) { clearTimeout(flashTimer); flashTimer = null; }
  flushTalk();
  teardown(sendEnd);
  clearVerifyTimers();
  finalizeExaminerSeg();
  const s = st();
  if (wasFlash) {
    useApp.setState({ phase: "scorecard", voice: "idle", partial: "" });
    return;
  }
  const scorecard = s.rubric ? computeScorecard({ rubric: s.rubric, keywordStates: s.keywordStates, metrics: s.metrics, startedAt: s.startedAt }) : null;
  useApp.setState({ phase: "scorecard", voice: "idle", partial: "", scorecard });
}

// ---------------- public API ----------------
export async function startSession(): Promise<void> {
  if (starting) return;
  const s0 = st();
  if (!s0.rubric) { useApp.setState({ error: "Load a rubric first." }); return; }
  if (s0.server.status === "no_key") { useApp.setState({ error: KEY_NOT_SET_MESSAGE }); return; }
  if (s0.server.status === "unreachable") { useApp.setState({ error: unreachableMessage() }); return; }
  starting = true;
  const { rubric, mode } = s0;
  try {
    if (ws || mic) teardown(false);
    clearVerifyTimers();
    s0.resetSession();
    useApp.setState({ phase: "connecting", metrics: emptyMetrics() });
    await connect(mode, rubric.id);
    useApp.setState({ phase: "live", voice: "listening", startedAt: Date.now() });
  } catch (e) {
    teardown(false);
    let msg = e instanceof Error ? e.message : "Could not start the session.";
    if (/failed to fetch|websocket|network/i.test(msg)) { msg = unreachableMessage(); useApp.setState({ server: { status: "unreachable" } }); }
    const denied = e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError");
    useApp.setState({ phase: "setup", voice: "idle", error: denied ? "Microphone access was blocked. Allow the mic and try again." : msg });
  } finally {
    starting = false;
  }
}

export function endSession(): void {
  const p = st().phase;
  if (p === "flash") { stopFlashGrill(); return; }
  if (p !== "live" && p !== "connecting") return;
  finishSession(true);
}

export function bargeIn(): void {
  if (player && ws) doBargeIn();
}

function pickFlashTargets(rubric: Rubric): string[] {
  const sc = st().scorecard;
  let ids = sc ? [...sc.keywordsMissed, ...sc.keywordsFlagged] : [];
  if (!ids.length) {
    const states = st().keywordStates;
    const weakFirst = [...rubric.keywords].sort((a, b) => a.weight - b.weight);
    const notHit = weakFirst.filter((k) => !["hit", "verified"].includes(states[k.id] ?? "idle"));
    ids = (notHit.length ? notHit : weakFirst).slice(0, 5).map((k) => k.id);
  }
  // highest-weight misses first
  const w = new Map(rubric.keywords.map((k) => [k.id, k.weight]));
  return [...new Set(ids)].sort((a, b) => (w.get(b) ?? 0) - (w.get(a) ?? 0)).slice(0, MAX_FLASH_TARGETS);
}

export async function startFlashGrill(): Promise<void> {
  if (starting) return;
  const s0 = st();
  const rubric = s0.rubric;
  if (!rubric) return;
  starting = true;
  try {
    const targetIds = pickFlashTargets(rubric);
    if (!targetIds.length) return;
    const canonicals = targetIds.map((id) => rubric.keywords.find((k) => k.id === id)!.canonical);
    if (ws || mic) teardown(false);
    clearVerifyTimers();
    // targets (esp. flagged) must be re-hittable
    const ks = { ...s0.keywordStates };
    for (const id of targetIds) ks[id] = "idle";
    useApp.setState({ phase: "connecting", keywordStates: ks, partial: "", examinerLine: "", bridge: null, error: null });
    await connect(s0.mode, rubric.id);
    const endsAt = Date.now() + FLASH_MS;
    useApp.setState({ phase: "flash", voice: "listening", flash: { endsAt, targetIds, clearedIds: [] } });
    ws?.send({ type: "flash_grill", keywords: canonicals });
    if (flashTimer) clearTimeout(flashTimer);
    flashTimer = setTimeout(() => stopFlashGrill(), FLASH_MS);
  } catch (e) {
    teardown(false);
    const msg = e instanceof Error ? e.message : "Could not start Flash-Grill.";
    useApp.setState({ phase: "scorecard", voice: "idle", error: msg });
  } finally {
    starting = false;
  }
}

export function stopFlashGrill(): void {
  if (st().phase !== "flash") return;
  finishSession(true);
}

