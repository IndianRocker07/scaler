import type { Rubric } from "@shared/rubric";

export interface Span { start: number; end: number; keywordId: string }
interface Tok { t: string; start: number; end: number }

const TOKEN_RE = /[\p{L}\p{N}+#]+/gu;

function tokenize(text: string): Tok[] {
  const out: Tok[] = [];
  const lower = text.toLowerCase();
  for (const m of lower.matchAll(TOKEN_RE)) {
    out.push({ t: m[0], start: m.index!, end: m.index! + m[0].length });
  }
  return out;
}

/** lowercase, hyphens/punctuation -> single spaces */
export function normalize(text: string): string {
  return tokenize(text).map((x) => x.t).join(" ");
}

function stem(t: string): string {
  if (t.length > 4 && t.endsWith("ies")) return t.slice(0, -3) + "y";
  if (t.length > 4 && t.endsWith("es")) return t.slice(0, -2);
  if (t.length > 3 && t.endsWith("s") && !t.endsWith("ss")) return t.slice(0, -1);
  return t;
}

function lev1(a: string, b: string): boolean {
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) return a.slice(i + 1) === b.slice(i + 1); // substitution
  if (la > lb) return a.slice(i + 1) === b.slice(i);
  return a.slice(i) === b.slice(i + 1);
}

function tokEq(a: string, b: string): boolean {
  if (a === b) return true;
  const sa = stem(a), sb = stem(b);
  if (sa === sb || sa === b || a === sb || (a.endsWith("s") && a.slice(0, -1) === b) || (b.endsWith("s") && b.slice(0, -1) === a)) return true;
  if (a.length >= 6 && b.length >= 6) return lev1(a, b) || lev1(sa, sb);
  return false;
}

interface Pattern { id: string; toks: string[] }

function buildPatterns(rubric: Rubric): Pattern[] {
  const ps: Pattern[] = [];
  for (const k of rubric.keywords) {
    for (const form of [k.canonical, ...k.aliases]) {
      const toks = tokenize(form).map((x) => x.t);
      if (toks.length) ps.push({ id: k.id, toks });
    }
  }
  return ps;
}

const cache = new WeakMap<Rubric, Pattern[]>();
function patternsFor(r: Rubric): Pattern[] {
  let p = cache.get(r);
  if (!p) { p = buildPatterns(r); cache.set(r, p); }
  return p;
}

/** Returns match length in text tokens at position i, or 0. */
function matchAt(toks: Tok[], i: number, p: string[]): number {
  const n = p.length;
  if (i + n <= toks.length) {
    let ok = true;
    for (let j = 0; j < n; j++) if (!tokEq(toks[i + j].t, p[j])) { ok = false; break; }
    if (ok) return n;
  }
  // "time complexity" in rubric vs "timecomplexity" in text
  if (n >= 2 && n <= 3 && i < toks.length && tokEq(toks[i].t, p.join(""))) return 1;
  // "multithreading" in rubric vs "multi threading" in text
  if (n === 1 && p[0].length >= 6) {
    for (const k of [2, 3]) {
      if (i + k <= toks.length && tokEq(toks.slice(i, i + k).map((x) => x.t).join(""), p[0])) return k;
    }
  }
  return 0;
}

export function highlightSpans(text: string, rubric: Rubric | null): Span[] {
  if (!rubric || !text) return [];
  const toks = tokenize(text);
  const pats = patternsFor(rubric);
  const found: Span[] = [];
  for (let i = 0; i < toks.length; i++) {
    let best: { len: number; id: string } | null = null;
    for (const p of pats) {
      const len = matchAt(toks, i, p.toks);
      if (len && (!best || len > best.len)) best = { len, id: p.id };
    }
    if (best) {
      found.push({ start: toks[i].start, end: toks[i + best.len - 1].end, keywordId: best.id });
      i += best.len - 1;
    }
  }
  return found;
}

export function matchKeywords(text: string, rubric: Rubric | null): string[] {
  const seen = new Set<string>();
  for (const s of highlightSpans(text, rubric)) seen.add(s.keywordId);
  return [...seen];
}
