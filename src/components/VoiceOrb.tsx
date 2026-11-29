"use client";
import { useEffect, useRef } from "react";
import { useApp, type VoiceState } from "@/lib/store";
import { bargeIn } from "@/lib/session";

const N = 44;
const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

// 4-colour palette per state: dark -> light
const PALETTES: Record<VoiceState, [string, string, string, string]> = {
  idle: ["#1c1520", "#7d6670", "#c9b4bd", "#fff6e4"],
  listening: ["#1c1520", "#2f8f7c", "#8fe9c9", "#fff6e4"],
  thinking: ["#1c1520", "#5b6fb0", "#86b4f2", "#fff6e4"],
  speaking: ["#1c1520", "#c2569a", "#ffb5c9", "#fff6e4"],
  interrupted: ["#1c1520", "#b23a3a", "#ff6b6b", "#fff6e4"],
};

const STATE_TEXT: Record<VoiceState, string> = {
  idle: "idle",
  listening: "listening",
  thinking: "thinking",
  speaking: "speaking, tap to interrupt",
  interrupted: "interrupted",
};

function draw(ctx: CanvasRenderingContext2D, voice: VoiceState, level: number, t: number) {
  const pal = PALETTES[voice];
  const img = ctx.createImageData(N, N);
  const c = (N - 1) / 2;
  const base = voice === "idle" ? 14 : 14 + level * 5;
  // light direction orbits slowly while active
  const ang = voice === "idle" ? -0.8 : t * 0.0008 - 0.8;
  const lx = Math.cos(ang), ly = Math.sin(ang) - 0.2;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const dx = x - c, dy = y - c;
      const d = Math.hypot(dx, dy);
      let color: string | null = null;
      if (d <= base) {
        const nz = Math.sqrt(Math.max(0, 1 - (d / base) ** 2));
        let v = (dx / base) * lx * -0.6 + (dy / base) * ly * -0.6 + nz * 0.55 + 0.2;
        if (voice === "thinking") {
          // rotating checker
          const a = Math.atan2(dy, dx) + t * 0.004;
          v = ((Math.floor((a / Math.PI) * 4) + Math.floor(d / 4)) & 1) ? 0.78 : 0.3;
        }
        const th = (BAYER[y & 3][x & 3] + 0.5) / 16;
        const lvl = Math.floor(Math.min(3.99, Math.max(0, v * 3 + th)));
        color = pal[lvl];
        if (voice === "interrupted" && Math.floor(t / 120) % 2 === 0) color = pal[Math.min(3, lvl + 1)];
      } else if (voice === "listening" && d <= base + 3 + level * 3 && d > base + 1) {
        color = (x + y) % 2 === 0 ? pal[2] : null;
      } else if (voice === "speaking" && d <= base + 2 + level * 4 && d > base + 1 && (x + y) % 3 === 0) {
        color = pal[1];
      }
      if (color) {
        const n = parseInt(color.slice(1), 16);
        const i = (y * N + x) * 4;
        img.data[i] = (n >> 16) & 255;
        img.data[i + 1] = (n >> 8) & 255;
        img.data[i + 2] = n & 255;
        img.data[i + 3] = 255;
      }
    }
  }
  ctx.clearRect(0, 0, N, N);
  ctx.putImageData(img, 0, 0);
}

export function VoiceOrb() {
  const voice = useApp((s) => s.voice);
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const levelNow = () => {
      const s = useApp.getState();
      return Math.min(1, voice === "speaking" ? s.ttsLevel : voice === "listening" ? s.micLevel : 0);
    };
    if (voice === "idle" || reduced) {
      draw(ctx, voice, reduced ? levelNow() * 0.5 : 0, 0);
      return;
    }
    let raf = 0;
    let last = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (t - last < 83) return; // ~12fps
      last = t;
      draw(ctx, voice, levelNow(), t);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [voice]);

  return (
    <button
      type="button"
      onClick={() => {
        if (useApp.getState().voice === "speaking") bargeIn();
      }}
      aria-label={`Voice orb, ${STATE_TEXT[voice]}`}
      aria-live="polite"
      className="orb-btn"
      style={{ width: 88, height: 88, padding: 0, border: "2px solid var(--ds-border)", borderRadius: 6, background: "var(--ds-bg)", boxShadow: "var(--shadow-md)", cursor: voice === "speaking" ? "pointer" : "default", flex: "none" }}
    >
      <canvas ref={ref} width={N} height={N} style={{ width: "100%", height: "100%", imageRendering: "pixelated", display: "block" }} />
    </button>
  );
}
