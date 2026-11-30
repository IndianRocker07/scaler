import http from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import busboy from "busboy";
import { WebSocketServer } from "ws";
import { config, isAllowedOrigin, log } from "./config";
import { SessionController } from "./session";
import { RubricError, extractTextFromFile, generateRubric, getDemoRubric } from "./rubric";
import type { Mode } from "../shared/rubric";

process.on("uncaughtException", (e) => log("fatal", "uncaughtException", e));
process.on("unhandledRejection", (e) => log("fatal", "unhandledRejection", e));

const MAX_JSON_BYTES = 2 * 1024 * 1024;
const MAX_FILE_BYTES = 10 * 1024 * 1024;

function cors(req: IncomingMessage, res: ServerResponse): void {
  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Expose-Headers", "X-Rubric-Truncated, X-Rubric-Cached, X-Rubric-Notice");
}

function json(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  res.writeHead(status, { "content-type": "application/json", ...headers });
  res.end(JSON.stringify(body));
}

const parseMode = (v: unknown): Mode => (v === "placement" ? "placement" : "viva");

function readBody(req: IncomingMessage, limit: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const parts: Buffer[] = [];
    let n = 0;
    req.on("data", (c: Buffer) => {
      n += c.length;
      if (n > limit) {
        reject(new RubricError("Request body too large", 413));
        req.destroy();
        return;
      }
      parts.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(parts)));
    req.on("error", reject);
  });
}

function readMultipart(req: IncomingMessage, defaultMode: Mode): Promise<{ text: string; mode: Mode }> {
  return new Promise((resolve, reject) => {
    let mode = defaultMode;
    let filePromise: Promise<string> | null = null;
    let bb: busboy.Busboy;
    try {
      bb = busboy({ headers: req.headers, limits: { fileSize: MAX_FILE_BYTES, files: 1 } });
    } catch (e) {
      return reject(new RubricError(`Bad multipart request: ${(e as Error).message}`, 400));
    }
    bb.on("field", (name, val) => {
      if (name === "mode") mode = parseMode(val);
    });
    bb.on("file", (name, stream, info) => {
      if (name !== "file" || filePromise) return void stream.resume();
      filePromise = new Promise<string>((res, rej) => {
        const parts: Buffer[] = [];
        stream.on("data", (c: Buffer) => parts.push(c));
        stream.on("limit", () => rej(new RubricError("File too large (max 10 MB)", 413)));
        stream.on("end", () => {
          extractTextFromFile(Buffer.concat(parts), info.filename ?? "", info.mimeType ?? "").then(res, (e) =>
            rej(new RubricError(`Could not read file: ${(e as Error).message}`, 422)),
          );
        });
        stream.on("error", rej);
      });
    });
    bb.on("error", (e) => reject(new RubricError(`Bad multipart request: ${(e as Error).message}`, 400)));
    bb.on("close", () => {
      if (!filePromise) return reject(new RubricError("Missing multipart field 'file'", 400));
      filePromise.then((text) => resolve({ text, mode }), reject);
    });
    req.pipe(bb);
  });
}

async function handleRubricPost(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  if (!config.apiKey) {
    return json(res, 503, { error: "SARVAM_API_KEY is not set on the relay server; rubric generation is unavailable. Use a demo rubric or set the key in .env." });
  }
  const ctype = (req.headers["content-type"] ?? "").toLowerCase();
  let text: string;
  let mode = parseMode(url.searchParams.get("mode"));
  if (ctype.startsWith("multipart/form-data")) {
    ({ text, mode } = await readMultipart(req, mode));
  } else {
    let body: any;
    try {
      body = JSON.parse((await readBody(req, MAX_JSON_BYTES)).toString("utf8"));
    } catch (e) {
      if (e instanceof RubricError) throw e;
      throw new RubricError("Body must be JSON {text, mode} or multipart with a 'file' field", 400);
    }
    if (typeof body?.text !== "string") throw new RubricError("JSON body needs a string 'text'", 400);
    text = body.text;
    if (body.mode) mode = parseMode(body.mode);
  }
  const r = await generateRubric(text, mode);
  const headers: Record<string, string> = { "X-Rubric-Truncated": String(r.truncated), "X-Rubric-Cached": String(r.cached) };
  if (r.truncated) headers["X-Rubric-Notice"] = `Source truncated to ${config.rubricMaxChars} characters`;
  json(res, 200, r.rubric, headers);
}

const server = http.createServer((req, res) => {
  cors(req, res);
  const url = new URL(req.url ?? "/", "http://localhost");
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return void res.end();
  }
  (async () => {
    if (req.method === "GET" && url.pathname === "/health") {
      return json(res, 200, {
        ok: true,
        sarvamKey: !!config.apiKey,
        llmModel: config.llmModel,
        bulbulModel: config.bulbulModel,
        warning: config.apiKey ? undefined : "SARVAM_API_KEY missing: STT/LLM/TTS and rubric generation are disabled",
      });
    }
    if (req.method === "GET" && url.pathname === "/api/rubric/demo") {
      return json(res, 200, getDemoRubric(parseMode(url.searchParams.get("mode"))));
    }
    if (req.method === "POST" && url.pathname === "/api/rubric") return handleRubricPost(req, res, url);
    json(res, 404, { error: "Not found" });
  })().catch((e) => {
    const status = e instanceof RubricError ? e.status : 500;
    log("http", `${req.method} ${url.pathname} -> ${status}:`, (e as Error).message);
    if (!res.headersSent) json(res, status, { error: (e as Error).message });
    else res.end();
  });
});

const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false });
server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname !== "/session") {
    socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
    return void socket.destroy();
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    ws.binaryType = "nodebuffer";
    new SessionController(ws);
  });
});

server.listen(config.port, () => {
  log("relay", `listening on :${config.port} (ws /session)`);
  if (!config.apiKey) log("relay", "WARNING: SARVAM_API_KEY is not set; only /health and demo rubrics will work.");
});
