"use client";
import { useEffect, useRef } from "react";
import { useApp } from "@/lib/store";
import styles from "./SiriGlow.module.css";

/**
 * Apple-Intelligence-style glowing edge around the viewport.
 * Renders static DOM once; all animation is driven by a rAF loop that only runs while there is
 * something to show, writing CSS variables / opacity via refs (no React re-renders).
 * Colour flow = CSS @property angle animation; thickness = transform scale; brightness = opacity.
 */

const MIC_THRESHOLD = 0.06; // micLevel above this counts as "user is speaking"
const MIC_HOLD_MS = 420; // keep glowing briefly through tiny gaps between words
const HAZE_INSET = 40; // px the haze layer extends beyond the viewport (see CSS)
const GLOW_INSET = 24;
const HAZE_MAX_T = 26; // max extra thickness (px) pulled into view at full level
const GLOW_MAX_T = 12;

export function SiriGlow() {
  const rootRef = useRef<HTMLDivElement>(null);
  const warmRef = useRef<HTMLDivElement>(null);
  const coldRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const warm = warmRef.current;
    const cold = coldRef.current;
    if (!root || !warm || !cold) return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = mq.matches;
    const onMq = () => { reduced = mq.matches; };
    mq.addEventListener("change", onMq);

    let W = window.innerWidth;
    let H = window.innerHeight;
    const onResize = () => { W = window.innerWidth; H = window.innerHeight; };
    window.addEventListener("resize", onResize);

    let raf = 0;
    let last = 0;
    let presence = 0; // 0..1 overall fade
    let amp = 0; // smoothed audio level
    let coldMix = 0; // 0 = warm (speaking), 1 = cold (thinking)
    let lastMicAt = -1e9;
    let shown = false;

    const frame = (t: number) => {
      const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60;
      last = t;
      const s = useApp.getState();
      const live = s.phase === "live" || s.phase === "flash";

      let target = 0;
      let level = 0;
      let wantCold = coldMix > 0.5 ? 1 : 0;
      if (live) {
        if (s.voice === "speaking") {
          target = 1;
          level = Math.max(0.22, s.ttsLevel);
          wantCold = 0;
        } else if (s.voice === "listening" || s.voice === "interrupted") {
          if (s.micLevel > MIC_THRESHOLD) lastMicAt = t;
          if (t - lastMicAt < MIC_HOLD_MS) {
            target = 1;
            level = Math.max(0.18, s.micLevel);
            wantCold = 0;
          }
        } else if (s.voice === "thinking") {
          target = 0.7;
          level = 0.16 + 0.1 * Math.sin(t / 520); // slow breathing
          wantCold = 1;
        }
      }

      // ease in faster than out
      const kP = target > presence ? 4.2 : 2.4;
      presence += (target - presence) * (1 - Math.exp(-dt * kP));
      const kA = level > amp ? 16 : 5;
      amp += (level - amp) * (1 - Math.exp(-dt * kA));
      coldMix += (wantCold - coldMix) * (1 - Math.exp(-dt * 3));

      const vis = presence > 0.002;
      if (vis !== shown) {
        shown = vis;
        root.dataset.on = vis ? "true" : "false";
      }
      root.style.opacity = presence.toFixed(3);
      warm.style.opacity = (1 - coldMix).toFixed(3);
      cold.style.opacity = coldMix.toFixed(3);

      const a = Math.min(1, amp);
      root.style.setProperty("--amp", a.toFixed(3));
      if (!reduced) {
        const th = a * HAZE_MAX_T;
        const tg = a * GLOW_MAX_T;
        root.style.setProperty("--haze-sx", (1 - (2 * th) / (W + 2 * HAZE_INSET)).toFixed(5));
        root.style.setProperty("--haze-sy", (1 - (2 * th) / (H + 2 * HAZE_INSET)).toFixed(5));
        root.style.setProperty("--glow-sx", (1 - (2 * tg) / (W + 2 * GLOW_INSET)).toFixed(5));
        root.style.setProperty("--glow-sy", (1 - (2 * tg) / (H + 2 * GLOW_INSET)).toFixed(5));
      }

      if (target === 0 && presence < 0.002) {
        presence = 0;
        root.style.opacity = "0";
        root.dataset.on = "false";
        shown = false;
        raf = 0;
        last = 0;
        return;
      }
      raf = requestAnimationFrame(frame);
    };

    const kick = () => {
      if (raf) return;
      const s = useApp.getState();
      const live = s.phase === "live" || s.phase === "flash";
      // cheap early-out: nothing to show and nothing fading
      if (!live && presence === 0) return;
      raf = requestAnimationFrame(frame);
    };
    kick();
    const unsub = useApp.subscribe(kick);

    return () => {
      unsub();
      if (raf) cancelAnimationFrame(raf);
      mq.removeEventListener("change", onMq);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return (
    <div ref={rootRef} className={styles.root} data-on="false" aria-hidden="true">
      <div ref={warmRef} className={styles.group}>
        <div className={`${styles.haze} ${styles.warmFill}`} />
        <div className={`${styles.glow} ${styles.warmFill}`} />
        <div className={`${styles.edge} ${styles.warmFill}`} />
      </div>
      <div ref={coldRef} className={styles.group} style={{ opacity: 0 }}>
        <div className={`${styles.glow} ${styles.coldFill}`} />
        <div className={`${styles.edge} ${styles.coldFill}`} />
      </div>
    </div>
  );
}
