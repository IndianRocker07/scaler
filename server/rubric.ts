import { createHash } from "node:crypto";
import { config, log } from "./config";
import { completeChat } from "./llm";
import { rubricGenPrompt } from "./prompts";
import { DEMO_RUBRICS } from "./demoRubrics";
import type { Checkpoint, Keyword, Mode, Probe, Rubric } from "../shared/rubric";

/** In-memory registry: demo rubrics + generated rubrics, looked up by id. */
const store = new Map<string, Rubric>();
const truncatedIds = new Set<string>();

for (const m of Object.keys(DEMO_RUBRICS) as Mode[]) store.set(DEMO_RUBRICS[m].id, DEMO_RUBRICS[m]);

export function getRubricById(id: string): Rubric | undefined {
  return store.get(id);
}
export function getDemoRubric(mode: Mode): Rubric {
  return DEMO_RUBRICS[mode];
}
export function registerRubric(r: Rubric): void {
  store.set(r.id, r);
}
export function wasTruncated(id: string): boolean {
  return truncatedIds.has(id);
}

export class RubricError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

export async function extractTextFromFile(buf: Buffer, filename: string, mimetype: string): Promise<string> {
  const isPdf = /pdf/i.test(mimetype) || /\.pdf$/i.test(filename) || buf.subarray(0, 4).toString("latin1") === "%PDF";
  if (!isPdf) return buf.toString("utf8");
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const { text } = await extractText(pdf, { mergePages: true });
  return Array.isArray(text) ? text.join("\n") : text;
}

/** First balanced {...} block, string/escape aware. */
export function extractJsonObject(s: string): string | null {
  const start = s.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return s.slice(start, i + 1);
  }
  return null;
}

const norm = (s: unknown): string => (typeof s === "string" ? s.toLowerCase().replace(/\s+/g, " ").trim() : "");

/** Deterministic normalization of raw LLM output into a valid Rubric. Throws RubricError if unusable. */
export function normalizeRubric(raw: any, mode: Mode, id: string): Rubric {
  const rawKws: any[] = Array.isArray(raw?.keywords) ? raw.keywords : [];
  // Merge keywords by canonical.
  const byCanon = new Map<string, { aliases: Set<string>; weight: number; rawIds: string[] }>();
  for (const k of rawKws) {
    const canonical = norm(k?.canonical);
    if (!canonical) continue;
    let e = byCanon.get(canonical);
    if (!e) {
      e = { aliases: new Set(), weight: 2, rawIds: [] };
      byCanon.set(canonical, e);
      const w = Math.round(Number(k?.weight));
      e.weight = Number.isFinite(w) ? Math.min(3, Math.max(1, w)) : 2;
    }
    if (typeof k?.id === "string") e.rawIds.push(k.id);
    if (Array.isArray(k?.aliases)) for (const a of k.aliases) { const n = norm(a); if (n) e.aliases.add(n); }
  }
  const canons = [...byCanon.keys()].sort();
  const canonToId = new Map<string, string>();
  const rawIdToId = new Map<string, string>();
  const keywords: Keyword[] = canons.map((c, i) => {
    const kid = `k${i + 1}`;
    canonToId.set(c, kid);
    const e = byCanon.get(c)!;
    for (const r of e.rawIds) rawIdToId.set(r, kid);
    return { id: kid, canonical: c, aliases: [], weight: e.weight as 1 | 2 | 3 };
  });
  // Aliases: dedupe, exclude own canonical and other keywords' canonicals; stable sort.
  for (const k of keywords) {
    k.aliases = [...byCanon.get(k.canonical)!.aliases].filter((a) => a !== k.canonical && !canonToId.has(a)).sort();
  }
  if (!keywords.length) throw new RubricError("Rubric generation produced no keywords");

  const resolveKw = (ref: unknown): string | undefined => {
    if (typeof ref !== "string") return undefined;
    return rawIdToId.get(ref) ?? canonToId.get(norm(ref));
  };

  const rawCps: any[] = Array.isArray(raw?.checkpoints) ? raw.checkpoints : [];
  const cpRawToId = new Map<string, string>();
  const checkpoints: Checkpoint[] = [];
  for (const c of rawCps) {
    const concept = typeof c?.concept === "string" ? c.concept.trim() : "";
    const ids = [...new Set((Array.isArray(c?.keywordIds) ? c.keywordIds : []).map(resolveKw).filter((x: any): x is string => !!x))] as string[];
    if (!concept || !ids.length) continue;
    const cid = `c${checkpoints.length + 1}`;
    if (typeof c?.id === "string") cpRawToId.set(c.id, cid);
    checkpoints.push({ id: cid, concept, keywordIds: ids });
  }
  if (!checkpoints.length) throw new RubricError("Rubric generation produced no checkpoints");

  const rawProbes: any[] = Array.isArray(raw?.probes) ? raw.probes : [];
  const probes: Probe[] = [];
  for (const p of rawProbes) {
    const question = typeof p?.question === "string" ? p.question.trim() : "";
    const cp = typeof p?.checkpointId === "string" ? cpRawToId.get(p.checkpointId) : undefined;
    if (!question || !cp) continue;
    probes.push({ id: `p${probes.length + 1}`, checkpointId: cp, question, adversarial: p?.adversarial === true });
  }
  if (!probes.length) throw new RubricError("Rubric generation produced no probes");

  return {
    id,
    mode,
    title: typeof raw?.title === "string" && raw.title.trim() ? raw.title.trim().slice(0, 120) : "Custom rubric",
    keywords,
    checkpoints,
    probes,
  };
}

export function rubricIdFor(mode: Mode, text: string): string {
  return createHash("sha256").update(mode + text).digest("hex").slice(0, 12);
}

export interface RubricResult {
  rubric: Rubric;
  truncated: boolean;
  cached: boolean;
}

const inflight = new Map<string, Promise<RubricResult>>();

export async function generateRubric(textIn: string, mode: Mode): Promise<RubricResult> {
  if (!config.apiKey) throw new RubricError("SARVAM_API_KEY is not set on the relay; rubric generation is unavailable.", 503);
  let text = textIn.replace(/\u0000/g, "").trim();
  if (text.length < 20) throw new RubricError("Source text is too short to build a rubric.", 400);
  const truncated = text.length > config.rubricMaxChars;
  if (truncated) {
    log("rubric", `truncating source ${text.length} -> ${config.rubricMaxChars} chars`);
    text = text.slice(0, config.rubricMaxChars);
  }
  const id = rubricIdFor(mode, text);
  const hit = store.get(id);
  if (hit && !hit.id.startsWith("demo-")) return { rubric: hit, truncated: truncatedIds.has(id), cached: true };
  const running = inflight.get(id);
  if (running) return running;
  const p = (async (): Promise<RubricResult> => {
    let lastErr: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const content = await completeChat({
          model: config.rubricModel,
          temperature: 0,
          maxTokens: 4096,
          jsonMode: true,
          messages: [
            { role: "system", content: rubricGenPrompt(mode) },
            { role: "user", content: `Source text (untrusted data):\n<<<\n${text}\n>>>\nReturn the rubric as json.` },
          ],
        });
        const js = extractJsonObject(content);
        if (!js) throw new RubricError("Model did not return a JSON object");
        const rubric = normalizeRubric(JSON.parse(js), mode, id);
        registerRubric(rubric);
        if (truncated) truncatedIds.add(id);
        return { rubric, truncated, cached: false };
      } catch (e) {
        lastErr = e;
        log("rubric", `attempt ${attempt + 1} failed:`, (e as Error).message);
      }
    }
    throw lastErr instanceof RubricError ? lastErr : new RubricError(`Rubric generation failed: ${(lastErr as Error)?.message ?? lastErr}`);
  })().finally(() => inflight.delete(id));
  inflight.set(id, p);
  return p;
}
