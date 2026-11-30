/**
 * Word-reveal scheduling for the Apple-Music-lyrics style text motion.
 *
 * Every word span gets a CSS animation delay (`--d`) assigned ONCE, the first
 * time it renders, and that value is then stable across re-renders (so the
 * running animation is never restarted). Delays are scheduled against a
 * per-row clock so bursty streaming deltas still come out as an even,
 * word-by-word flow instead of clumps.
 */

/** Damped spring (zeta .62) sampled into a CSS linear() easing. ~8% overshoot. */
export const SPRING_LIFT =
  "linear(0, 0.046, 0.1589, 0.3069, 0.4655, 0.6176, 0.7521, 0.8634, 0.9496, 1.0115, 1.0519, 1.0744, 1.0831, 1.0817, 1.0737, 1.062, 1.0489, 1.0359, 1.0241, 1.0142, 1.0063, 1.0005, 0.9966, 0.9942, 0.9932, 0.9931, 0.9936, 0.9945, 0.9956, 0.9967, 1)";

interface Clock {
  delays: number[];
  /** performance.now() at which the next word may start */
  next: number;
  /** words [0, firm) were already on screen as the ghost partial -> "firm up" instead of reveal */
  firm: number;
}

const clocks = new Map<string, Clock>();

/** Max lag we let the stream build up before compressing (ms). */
const MAX_BACKLOG = 360;
/** A single batch never takes longer than this to fully appear (ms). */
const MAX_BATCH = 900;

export interface WordPlan {
  delays: readonly number[];
  firm: number;
}

/**
 * Returns stable per-word delays (ms, relative to the word's mount) for `n` words of row `key`.
 * Idempotent for the same n, so it is safe under StrictMode double render.
 */
export function planWords(key: string, n: number, stagger: number, firmUpTo = 0): WordPlan {
  const now = typeof performance !== "undefined" ? performance.now() : 0;
  let c = clocks.get(key);
  if (!c) {
    c = { delays: [], next: now, firm: firmUpTo };
    clocks.set(key, c);
  }
  if (c.delays.length < n) {
    // firm words appear instantly (they were visible as the ghost line already)
    while (c.delays.length < Math.min(n, c.firm)) c.delays.push(0);
    const count = n - c.delays.length;
    if (count > 0) {
      let start = Math.max(now, c.next);
      if (start - now > MAX_BACKLOG) start = now + MAX_BACKLOG;
      const st = Math.min(stagger, MAX_BATCH / count);
      for (let k = 0; k < count; k++) c.delays.push(Math.round(start - now + k * st));
      c.next = start + count * st;
    }
  }
  return c;
}

/** Number of words a row has shown so far (used to firm-up a ghost line into its final segment). */
export function shownWords(key: string): number {
  return clocks.get(key)?.delays.length ?? 0;
}

export function resetClocks() {
  clocks.clear();
}

let reducedCache: boolean | null = null;
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  if (reducedCache === null) {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedCache = mq.matches;
    mq.addEventListener?.("change", (e) => { reducedCache = e.matches; });
  }
  return reducedCache;
}

/** Replays the lyric reveal on every word of a row (used when a dissolved row re-materializes). */
export function replayReveal(row: HTMLElement) {
  const words = row.querySelectorAll<HTMLElement>("[data-w]");
  const n = words.length;
  if (!n) return;
  const st = Math.min(22, 520 / n);
  let easing = SPRING_LIFT;
  words.forEach((w, i) => {
    const opts: KeyframeAnimationOptions = { duration: 640, delay: i * st, easing, fill: "backwards" };
    const kf: Keyframe[] = [
      { opacity: 0, filter: "blur(7px)", transform: "translateY(8px)" },
      { opacity: 1, filter: "blur(0px)", transform: "translateY(0px)" },
    ];
    try {
      w.animate(kf, opts);
    } catch {
      easing = "cubic-bezier(.22,1,.36,1)";
      w.animate(kf, { ...opts, easing });
    }
  });
}
