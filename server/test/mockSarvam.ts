import http from "node:http";
import { WebSocketServer } from "ws";
import type WebSocket from "ws";

/** Local stand-in for Sarvam STT realtime WS, Bulbul TTS WS and Token Factory chat (SSE + json). */

export const LLM_FIRST_DELAY_MS = 50;
export const LLM_CHUNK_DELAY_MS = 25;
export const TTS_FIRST_AUDIO_DELAY_MS = 40;

export interface LlmCall {
  tReq: number;
  tFirstChunk: number;
  tFirstAudio: number; // first TTS audio sent after this call's first clause (filled loosely)
  aborted: boolean;
  completed: boolean;
  userMsg: string;
  msgs: { role: string; content: string }[];
}

export interface MockStats {
  sttConnections: number;
  sttAudioBytes: number;
  ttsConnections: number;
  ttsConfigs: number;
  ttsLangs: string[];
  ttsFlushes: number;
  ttsAudioFrames: number;
  llmCalls: LlmCall[];
  rubricCalls: number;
  keyHeaders: string[];
}

export const RUBRIC_JSON = {
  title: "Mock DBMS keys",
  keywords: [
    { id: "a", canonical: "primary key", aliases: ["pk"], weight: 3 },
    { id: "b", canonical: "foreign key", aliases: ["fk"], weight: 3 },
  ],
  checkpoints: [{ id: "x", concept: "Keys identify and relate rows", keywordIds: ["a", "b"] }],
  probes: [{ id: "q", checkpointId: "x", question: "What does a foreign key reference?", adversarial: false }],
};

function riffPcm(bytes: number): Buffer {
  return Buffer.alloc(bytes, 1);
}

export async function startMock(port: number): Promise<{ stats: MockStats; close: () => Promise<void> }> {
  const stats: MockStats = {
    sttConnections: 0,
    sttAudioBytes: 0,
    ttsConnections: 0,
    ttsConfigs: 0,
    ttsLangs: [],
    ttsFlushes: 0,
    ttsAudioFrames: 0,
    llmCalls: [],
    rubricCalls: 0,
    keyHeaders: [],
  };
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const sockets = new Set<WebSocket>();

  const server = http.createServer((req, res) => {
    if (req.method === "POST" && req.url === "/v2/chat/completions") {
      const parts: Buffer[] = [];
      req.on("data", (c) => parts.push(c));
      req.on("end", () => void handleChat(JSON.parse(Buffer.concat(parts).toString()), req, res));
      return;
    }
    res.writeHead(404).end();
  });

  async function handleChat(body: any, req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    stats.keyHeaders.push(String(req.headers["api-subscription-key"] ?? ""));
    if (!body.stream) {
      stats.rubricCalls++;
      const ok = body.response_format?.type === "json_object";
      const content = ok ? JSON.stringify(RUBRIC_JSON) : "no json mode";
      res.writeHead(200, { "content-type": "application/json" });
      return void res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content } }] }));
    }
    const msgs: any[] = body.messages ?? [];
    const call: LlmCall = { tReq: Date.now(), tFirstChunk: 0, tFirstAudio: 0, aborted: false, completed: false, userMsg: String(msgs[msgs.length - 1]?.content ?? ""), msgs };
    stats.llmCalls.push(call);
    res.on("close", () => {
      if (!call.completed) call.aborted = true;
    });
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
    const pieces = [
      '{"hit_keywords":["foreign',
      ' key"],"flagged_keywords":[],',
      '"english_bridge":"A foreign key links tables."}',
      "\nGood \"start\", don't worry. ",
      "but be precise. ",
      "Which table does ",
      "a foreign key point to, ",
      "and what happens ",
      "if that row is deleted? ",
      "Think about referential ",
      "integrity here, ",
      "and explain it ",
      "with a small example, ",
      "please. Take your time, ",
      "I will wait. ",
      "Also mention cascading ",
      "rules if you know them, ",
      "and why they matter ",
      "in real systems.",
    ];
    await sleep(LLM_FIRST_DELAY_MS);
    for (let i = 0; i < pieces.length; i++) {
      if (res.destroyed || res.writableEnded) return;
      const chunk = { choices: [{ delta: i === 0 ? { role: "assistant", content: pieces[i] } : { content: pieces[i] } }] };
      if (!call.tFirstChunk) call.tFirstChunk = Date.now();
      res.write(`data: ${JSON.stringify(chunk)}\n\n`);
      await sleep(LLM_CHUNK_DELAY_MS);
    }
    if (res.destroyed) return;
    res.write("data: [DONE]\n\n");
    call.completed = true;
    res.end();
  }

  const wssStt = new WebSocketServer({ noServer: true });
  const wssTts = new WebSocketServer({ noServer: true });

  wssStt.on("connection", (ws, req) => {
    stats.sttConnections++;
    stats.keyHeaders.push(String(req.headers["api-subscription-key"] ?? ""));
    sockets.add(ws);
    ws.on("close", () => sockets.delete(ws));
    const send = (o: unknown) => ws.readyState === 1 && ws.send(JSON.stringify(o));
    send({ event: "session.begin", session_id: "mock" });
    let bytes = 0;
    let started = false;
    ws.on("message", async (raw) => {
      let m: any;
      try {
        m = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (m.event === "ping") return send({ event: "pong" });
      if (m.event !== "audio_input") return;
      const n = Buffer.from(m.audio, "base64").length;
      bytes += n;
      stats.sttAudioBytes += n;
      if (started || bytes < 9600) return; // ~300 ms of 16 kHz PCM16
      started = true;
      send({ event: "vad.speech_start" });
      await sleep(100);
      send({ event: "transcript.partial", text: "matlab foreign" });
      await sleep(100);
      send({ event: "transcript.partial", text: "matlab foreign key basically" });
      await sleep(100);
      send({ event: "vad.speech_end" });
      send({ event: "transcript.final", text: "matlab foreign key basically ek table ko doosre se link karta hai", start_s: 0.3, end_s: 1.1, language: "hi-IN", language_confidence: 0.96 });
    });
  });

  wssTts.on("connection", (ws, req) => {
    stats.ttsConnections++;
    stats.keyHeaders.push(String(req.headers["api-subscription-key"] ?? ""));
    sockets.add(ws);
    ws.on("close", () => sockets.delete(ws));
    let configured = false;
    let text = "";
    let chain: Promise<void> = Promise.resolve();
    ws.on("message", (raw) => {
      let m: any;
      try {
        m = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (m.type === "config") {
        configured = true;
        stats.ttsConfigs++;
        stats.ttsLangs.push(String(m.data?.language_code ?? ""));
        return;
      }
      if (!configured) return void ws.send(JSON.stringify({ type: "error", data: { code: 400, message: "config required first" } }));
      if (m.type === "ping") return;
      if (m.type === "text") text += m.data?.text ?? "";
      if (m.type === "flush") {
        stats.ttsFlushes++;
        text = "";
        // Serialize flushes so audio order is preserved.
        chain = chain.then(async () => {
          await sleep(TTS_FIRST_AUDIO_DELAY_MS);
          for (let i = 0; i < 3; i++) {
            if (ws.readyState !== 1) return;
            let pcm = riffPcm(4800); // 100 ms @ 24 kHz
            if (i === 0) {
              const hdr = Buffer.alloc(44);
              hdr.write("RIFF", 0, "latin1");
              pcm = Buffer.concat([hdr, pcm]);
            }
            ws.send(JSON.stringify({ type: "audio", data: { audio: pcm.toString("base64") } }));
            stats.ttsAudioFrames++;
            await sleep(15);
          }
          if (ws.readyState === 1) ws.send(JSON.stringify({ type: "event", data: { event_type: "final" } }));
        });
      }
    });
  });

  server.on("upgrade", (req, socket, head) => {
    const path = (req.url ?? "").split("?")[0];
    const w = path === "/stt" ? wssStt : path === "/tts" ? wssTts : null;
    if (!w) return void socket.destroy();
    w.handleUpgrade(req, socket, head, (ws) => w.emit("connection", ws, req));
  });

  await new Promise<void>((r) => server.listen(port, "127.0.0.1", r));
  return {
    stats,
    close: () =>
      new Promise<void>((r) => {
        for (const s of sockets) s.terminate();
        server.close(() => r());
        server.closeAllConnections?.();
      }),
  };
}

if (process.argv[1]?.endsWith("mockSarvam.ts")) {
  const port = Number(process.env.MOCK_PORT ?? 8791);
  void startMock(port).then(() => console.log(`mock sarvam on :${port}`));
}
