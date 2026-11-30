/**
 * DustEngine — "Thanos snap" disintegration for conversation rows.
 *
 * A row whose top crosses the threshold line near the top of the scroller is
 * progressively converted to particles, band by band:
 *   1. the row is rasterized once (text glyphs via fillText at each word span's
 *      measured rect, plus box fills — bubble / card / highlighter — on a
 *      separate low-density layer) into an offscreen canvas and cached;
 *   2. as the scroll moves, the newly crossed band [done, cut) is sampled on a
 *      ~2px grid and every opaque sample becomes a particle on the overlay canvas;
 *   3. the same band is hidden in the DOM with a CSS mask (`--cut` on the row).
 * Scrolling back down shrinks the mask, and a row that comes back from being
 * fully dissolved replays its lyric reveal.
 *
 * Particles are stored struct-of-arrays in typed arrays (hard cap), simulated
 * with drift + curl-ish turbulence, and drawn with fillRect. The RAF loop only
 * runs while there are particles or a pending layout check.
 */
import { EMPHASIS } from "./rows";
import { replayReveal } from "./reveal";

const MAX = 4600;
const TEXT_GRID = 2.2; // css px between text samples
const BOX_GRID = 6; // css px between box/background samples
const MAX_RASTERS_PER_CHECK = 3;
const CACHE_ROWS = 14;
const PREWARM_PX = 220;

const schedule = (fn: () => void): number =>
  typeof requestIdleCallback === "function" ? requestIdleCallback(fn, { timeout: 250 }) : (setTimeout(fn, 60) as unknown as number);

interface Raster {
  key: string;
  w: number;
  h: number;
  text: Uint8ClampedArray;
  box: Uint8ClampedArray;
  /** fraction of text samples that are opaque (for budget estimates) */
  density: number;
}

interface RowState {
  done: number; // visual px dissolved from the top
  max: number;
  applied: number; // local px currently written to --cut
}

export interface DustOptions {
  /** threshold line, px below the scroller's top edge */
  threshold: number;
  reduced: boolean;
}

export class DustEngine {
  private ctx: CanvasRenderingContext2D | null;
  private scratch: HTMLCanvasElement;
  private sctx: CanvasRenderingContext2D | null;
  private dpr = 1;
  private cw = 0;
  private ch = 0;

  private px = new Float32Array(MAX);
  private py = new Float32Array(MAX);
  private vx = new Float32Array(MAX);
  private vy = new Float32Array(MAX);
  private age = new Float32Array(MAX);
  private life = new Float32Array(MAX);
  private delay = new Float32Array(MAX);
  private size = new Float32Array(MAX);
  private alpha = new Float32Array(MAX);
  private seed = new Float32Array(MAX);
  private col = new Uint16Array(MAX);
  private col2 = new Uint16Array(MAX);
  private n = 0;

  private palette: string[] = [];
  private paletteIdx = new Map<number, number>();
  private accent: [number, number, number] = [201, 193, 248];

  private raf = 0;
  private last = 0;
  private time = 0;
  private needsCheck = true;
  private priming = true;
  private drawn = false;
  private destroyed = false;

  private rows = new WeakMap<HTMLElement, RowState>();
  private dirty = new Set<HTMLElement>();
  private cache = new Map<HTMLElement, Raster>();

  constructor(
    private canvas: HTMLCanvasElement,
    private scroller: HTMLElement,
    private content: HTMLElement,
    private opts: DustOptions,
  ) {
    this.ctx = canvas.getContext("2d");
    this.scratch = document.createElement("canvas");
    this.sctx = this.scratch.getContext("2d", { willReadFrequently: true });
    this.readAccent();
    this.resize();
  }

  setReduced(reduced: boolean) {
    this.opts.reduced = reduced;
    if (reduced) this.n = 0;
    this.invalidate();
  }

  /** Re-read the accent colour (mode switch re-themes tokens). */
  readAccent() {
    const raw = getComputedStyle(this.canvas).getPropertyValue("--peri").trim();
    const rgb = parseColor(raw, this.sctx);
    if (rgb) this.accent = [rgb[0], rgb[1], rgb[2]];
    this.palette = [];
    this.paletteIdx.clear();
    this.n = 0;
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cw = r.width;
    this.ch = r.height;
    this.canvas.width = Math.max(1, Math.round(r.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * this.dpr));
    this.ctx?.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.drawn = true; // force a redraw of whatever is alive
    this.invalidate();
  }

  /** Something moved (scroll / resize / content change): re-evaluate row cuts on the next frame. */
  invalidate() {
    this.needsCheck = true;
    this.kick();
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.cache.clear();
  }

  private kick() {
    if (!this.raf && !this.destroyed) this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (now: number) => {
    this.raf = 0;
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 1 / 60;
    this.last = now;
    if (this.needsCheck) {
      this.needsCheck = false;
      this.check();
      this.priming = false;
    }
    if (this.n > 0) {
      this.step(dt);
      this.draw();
      this.drawn = true;
    } else if (this.drawn) {
      this.ctx?.clearRect(0, 0, this.cw, this.ch);
      this.drawn = false;
    }
    if (this.n > 0 || this.needsCheck) this.kick();
    else this.last = 0;
  };

  // ------------------------------------------------------------------ rows
  private check() {
    const T = this.opts.threshold;
    const sTop = this.scroller.scrollTop;
    const reduced = this.opts.reduced;
    let rasters = 0;
    const writes: { el: HTMLElement; local: number }[] = [];
    const replays: HTMLElement[] = [];
    // Phase 1 — reads only (geometry, rasterization, particle spawn). No DOM writes until
    // the loop is done, so reading row N+1 never forces a style/layout flush.
    const kids = this.content.children;
    for (let i = 0; i < kids.length; i++) {
      const el = kids[i] as HTMLElement;
      if (el.dataset.row === undefined) continue;
      const top = el.offsetTop - sTop;
      let st = this.rows.get(el);
      if (top >= T && (!st || st.done === 0)) {
        // about to cross: rasterize while the main thread is idle so the crossing frame stays cheap
        if (!reduced && top < T + PREWARM_PX) this.prewarm(el);
        continue; // fully below the line, untouched
      }
      if (!st) {
        st = { done: 0, max: 0, applied: 0 };
        this.rows.set(el, st);
      }
      const scale = reduced ? 1 : (EMPHASIS[Number(el.dataset.d ?? 0)]?.s ?? 1);
      const hV = el.offsetHeight * scale;
      const cut = Math.max(0, Math.min(hV, T - top));

      if (cut > st.done + 0.5) {
        const band = cut - st.done;
        if (!reduced && !this.priming && band < 900 && rasters < MAX_RASTERS_PER_CHECK) {
          if (this.spawn(el, st.done, cut, scale)) rasters++;
        }
        st.done = cut;
        st.max = Math.max(st.max, cut);
      } else if (cut < st.done - 0.5) {
        const wasGone = st.done >= hV - 1;
        st.done = cut;
        if (wasGone && !reduced && st.max >= hV * 0.9) replays.push(el);
        if (cut === 0) st.max = 0;
      }

      const local = Math.round((st.done / scale) * 2) / 2;
      if (local !== st.applied) {
        st.applied = local;
        writes.push({ el, local });
      }
    }
    // Phase 2 — writes.
    for (const { el, local } of writes) {
      if (local <= 0) {
        el.style.removeProperty("--cut");
        el.removeAttribute("data-cut");
        this.dirty.delete(el);
      } else {
        el.style.setProperty("--cut", `${local}px`);
        el.setAttribute("data-cut", "");
        this.dirty.add(el);
      }
    }
    for (const el of replays) replayReveal(el);
    // rows removed from the DOM
    for (const el of this.dirty) if (!el.isConnected) this.dirty.delete(el);
  }

  // ----------------------------------------------------------- rasterize
  private prewarmQueue = new Set<HTMLElement>();
  private prewarmHandle = 0;

  private prewarm(el: HTMLElement) {
    if (this.prewarmQueue.has(el)) return;
    this.prewarmQueue.add(el);
    if (this.prewarmHandle) return;
    const run = () => {
      this.prewarmHandle = 0;
      if (this.destroyed) return;
      const T = this.opts.threshold;
      const sTop = this.scroller.scrollTop;
      for (const row of this.prewarmQueue) {
        this.prewarmQueue.delete(row);
        if (!row.isConnected) continue;
        const top = row.offsetTop - sTop;
        if (top < T || top > T + PREWARM_PX) continue;
        const scale = EMPHASIS[Number(row.dataset.d ?? 0)]?.s ?? 1;
        this.raster(row, row.getBoundingClientRect(), scale);
        break; // one row per idle slice
      }
      if (this.prewarmQueue.size) this.prewarmHandle = schedule(run);
    };
    this.prewarmHandle = schedule(run);
  }

  private raster(el: HTMLElement, rr: DOMRect, scale: number): Raster | null {
    const sctx = this.sctx;
    if (!sctx) return null;
    const w = Math.max(1, Math.ceil(rr.width));
    const h = Math.max(1, Math.ceil(rr.height));
    const key = `${w}x${h}:${el.dataset.ver ?? ""}:${this.accent.join(",")}`;
    const hit = this.cache.get(el);
    if (hit && hit.key === key) {
      this.cache.delete(el);
      this.cache.set(el, hit); // LRU bump
      return hit;
    }
    const c = this.scratch;
    if (c.width < w) c.width = w;
    if (c.height < h) c.height = h;

    // --- text layer
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, w, h);
    sctx.textBaseline = "alphabetic";
    // words share their parent's typography: resolve computed style once per parent
    const styles = new Map<Element, { font: string; ls: string; color: string; asc: number; desc: number }>();
    const hasLs = "letterSpacing" in sctx;
    const words = el.querySelectorAll<HTMLElement>("[data-w]");
    words.forEach((wEl) => {
      const txt = wEl.textContent ?? "";
      if (!txt.trim()) return;
      const r = wEl.getBoundingClientRect();
      if (r.width === 0) return;
      const parent = wEl.parentElement ?? wEl;
      let st = styles.get(parent);
      if (!st) {
        const cs = getComputedStyle(wEl);
        const fs = parseFloat(cs.fontSize) * scale;
        const font = `${cs.fontStyle} ${cs.fontWeight} ${fs}px ${cs.fontFamily}`;
        const lsN = parseFloat(cs.letterSpacing);
        sctx.font = font;
        const m = sctx.measureText("Hg");
        st = {
          font,
          ls: Number.isFinite(lsN) ? `${lsN * scale}px` : "0px",
          color: cs.color,
          asc: m.fontBoundingBoxAscent || fs * 0.8,
          desc: m.fontBoundingBoxDescent || fs * 0.2,
        };
        styles.set(parent, st);
      }
      sctx.font = st.font;
      if (hasLs) (sctx as unknown as { letterSpacing: string }).letterSpacing = st.ls;
      sctx.fillStyle = st.color;
      const baseline = r.top - rr.top + (r.height - (st.asc + st.desc)) / 2 + st.asc;
      sctx.fillText(txt, r.left - rr.left, baseline);
    });
    const text = sctx.getImageData(0, 0, w, h).data;

    // --- box layer (bubbles, cards, highlighter strokes)
    sctx.clearRect(0, 0, w, h);
    el.querySelectorAll<HTMLElement>("[data-dust-box]").forEach((b) => {
      const cs = getComputedStyle(b);
      const bg = cs.backgroundColor;
      if (!bg || bg === "transparent" || /rgba\([^)]*,\s*0\)$/.test(bg)) return;
      const r = b.getBoundingClientRect();
      const rad = (parseFloat(cs.borderTopLeftRadius) || 0) * scale;
      sctx.fillStyle = bg;
      sctx.beginPath();
      if (sctx.roundRect) sctx.roundRect(r.left - rr.left, r.top - rr.top, r.width, r.height, rad);
      else sctx.rect(r.left - rr.left, r.top - rr.top, r.width, r.height);
      sctx.fill();
    });
    el.querySelectorAll<HTMLElement>("[data-hl]").forEach((m) => {
      if (m.dataset.state === "idle") return;
      const color = getComputedStyle(m).getPropertyValue("--cv-hl").trim();
      if (!color) return;
      sctx.fillStyle = color;
      for (const r of m.getClientRects()) {
        const hh = r.height * 0.5;
        sctx.fillRect(r.left - rr.left, r.bottom - rr.top - hh - r.height * 0.06, r.width, hh);
      }
    });
    const box = sctx.getImageData(0, 0, w, h).data;

    // density estimate
    let hits = 0;
    let tot = 0;
    for (let y = 1; y < h; y += 4) for (let x = 1; x < w; x += 4) {
      tot++;
      if (text[(y * w + x) * 4 + 3] > 60) hits++;
    }
    const ras: Raster = { key, w, h, text, box, density: tot ? hits / tot : 0 };
    this.cache.delete(el);
    this.cache.set(el, ras);
    while (this.cache.size > CACHE_ROWS) this.cache.delete(this.cache.keys().next().value as HTMLElement);
    return ras;
  }

  // --------------------------------------------------------------- spawn
  private spawn(el: HTMLElement, y0: number, y1: number, scale: number): boolean {
    const rr = el.getBoundingClientRect();
    const ras = this.raster(el, rr, scale);
    if (!ras) return false;
    const cr = this.canvas.getBoundingClientRect();
    const ox = rr.left - cr.left;
    const oy = rr.top - cr.top;
    const rowAlpha = parseFloat(getComputedStyle(el).opacity) || 1;
    const ya = Math.max(0, Math.floor(y0));
    const yb = Math.min(ras.h, Math.ceil(y1));
    if (yb <= ya) return true;

    const room = MAX - this.n;
    if (room < 40) return true;
    const estText = (ras.density * ras.w * (yb - ya)) / (TEXT_GRID * TEXT_GRID);
    const estBox = (ras.w * (yb - ya)) / (BOX_GRID * BOX_GRID) * 0.5;
    const keep = Math.min(1, (room * 0.7) / Math.max(1, estText + estBox));

    this.sample(ras.text, ras, ya, yb, TEXT_GRID, keep, ox, oy, rowAlpha, 1);
    this.sample(ras.box, ras, ya, yb, BOX_GRID, keep, ox, oy, rowAlpha * 0.65, 0.5);
    this.kick();
    return true;
  }

  private sample(
    data: Uint8ClampedArray, ras: Raster, ya: number, yb: number, grid: number, keep: number,
    ox: number, oy: number, rowAlpha: number, sizeMul: number,
  ) {
    const w = ras.w;
    // align grid to absolute row coordinates so successive bands tile cleanly
    const startY = Math.ceil(ya / grid) * grid;
    for (let y = startY; y < yb; y += grid) {
      for (let x = (y / grid) % 2 ? grid / 2 : 0; x < w; x += grid) {
        if (this.n >= MAX) return;
        if (keep < 1 && Math.random() > keep) continue;
        const sx = Math.min(w - 1, Math.round(x + (Math.random() - 0.5) * grid * 0.5));
        const sy = Math.min(ras.h - 1, Math.round(y + (Math.random() - 0.5) * grid * 0.5));
        const p = (sy * w + sx) * 4;
        const a = data[p + 3];
        if (a < 40) continue;
        this.add(ox + sx, oy + sy, data[p], data[p + 1], data[p + 2], (a / 255) * rowAlpha, grid * sizeMul, sx / w);
      }
    }
  }

  private colorIndex(r: number, g: number, b: number): number {
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    let i = this.paletteIdx.get(key);
    if (i === undefined) {
      i = this.palette.length;
      this.palette.push(`rgb(${(r >> 3) << 3},${(g >> 3) << 3},${(b >> 3) << 3})`);
      this.paletteIdx.set(key, i);
    }
    return i;
  }

  private add(x: number, y: number, r: number, g: number, b: number, a: number, grid: number, rel: number) {
    const i = this.n++;
    const [ar, ag, ab] = this.accent;
    this.px[i] = x;
    this.py[i] = y;
    this.vx[i] = 8 + Math.random() * 46;
    this.vy[i] = -(6 + Math.random() * 34);
    this.age[i] = 0;
    this.life[i] = 0.85 + Math.random() * 0.95;
    // left-to-right release wave, with a little grain
    this.delay[i] = rel * 0.2 + Math.random() * 0.12;
    this.size[i] = grid * (0.7 + Math.random() * 0.35);
    this.alpha[i] = a;
    this.seed[i] = Math.random() * Math.PI * 2;
    this.col[i] = this.colorIndex(r, g, b);
    this.col2[i] = this.colorIndex((r + ar) >> 1, (g + ag) >> 1, (b + ab) >> 1);
  }

  // ---------------------------------------------------------------- sim
  private step(dt: number) {
    this.time += dt;
    const t = this.time;
    const drag = Math.exp(-1.1 * dt);
    let n = this.n;
    const { px, py, vx, vy, age, life, delay, seed } = this;
    for (let i = 0; i < n; i++) {
      if (delay[i] > 0) {
        delay[i] -= dt;
        continue;
      }
      age[i] += dt;
      if (age[i] >= life[i]) {
        n--;
        this.move(n, i);
        i--;
        continue;
      }
      const sd = seed[i];
      vx[i] = (vx[i] + (38 + Math.sin(py[i] * 0.036 + t * 2.3 + sd) * 95) * dt) * drag;
      vy[i] = (vy[i] + (-52 + Math.cos(px[i] * 0.031 - t * 1.9 + sd * 1.7) * 85) * dt) * drag;
      px[i] += vx[i] * dt;
      py[i] += vy[i] * dt;
    }
    this.n = n;
  }

  private move(from: number, to: number) {
    if (from === to) return;
    this.px[to] = this.px[from];
    this.py[to] = this.py[from];
    this.vx[to] = this.vx[from];
    this.vy[to] = this.vy[from];
    this.age[to] = this.age[from];
    this.life[to] = this.life[from];
    this.delay[to] = this.delay[from];
    this.size[to] = this.size[from];
    this.alpha[to] = this.alpha[from];
    this.seed[to] = this.seed[from];
    this.col[to] = this.col[from];
    this.col2[to] = this.col2[from];
  }

  private draw() {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.clearRect(0, 0, this.cw, this.ch);
    const { px, py, age, life, delay, size, alpha, col, col2, palette } = this;
    // two passes (fresh dust in source colour, aged dust tinted toward the accent) keep fillStyle switches rare
    for (let pass = 0; pass < 2; pass++) {
      const cols = pass === 0 ? col : col2;
      let lastC = -1;
      for (let i = 0; i < this.n; i++) {
        const k = delay[i] > 0 ? 0 : age[i] / life[i];
        if ((k > 0.4) !== (pass === 1)) continue;
        const inv = 1 - k;
        const a = alpha[i] * inv * Math.sqrt(inv);
        if (a < 0.01) continue;
        const c = cols[i];
        if (c !== lastC) {
          ctx.fillStyle = palette[c];
          lastC = c;
        }
        ctx.globalAlpha = a;
        const sz = size[i] * (1 - 0.6 * k);
        ctx.fillRect(px[i] - sz / 2, py[i] - sz / 2, sz, sz);
      }
    }
    ctx.globalAlpha = 1;
  }
}

function parseColor(raw: string, ctx: CanvasRenderingContext2D | null): [number, number, number] | null {
  if (!raw || !ctx) return null;
  ctx.fillStyle = "#000";
  ctx.fillStyle = raw;
  const v = String(ctx.fillStyle);
  if (v.startsWith("#") && v.length === 7) return [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)];
  const m = v.match(/(\d+(?:\.\d+)?)/g);
  return m && m.length >= 3 ? [+m[0], +m[1], +m[2]] : null;
}
