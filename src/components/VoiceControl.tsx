"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useAnimate, useReducedMotion } from "motion/react";
import { useApp, type AppState, type VoiceState } from "@/lib/store";
import { bargeIn, endSession, loadDemoRubric, startFlashGrill, startSession, stopFlashGrill } from "@/lib/session";
import styles from "./VoiceControl.module.css";

/* ------------------------------------------------------------------ */
/* Dial geometry (SVG user units == CSS px; the dial renders at 1:1)   */
/* ------------------------------------------------------------------ */
const N = 49; // ticks along the semicircle
const VB_W = 240;
const VB_H = 108;
const CX = 120;
const CY = 104;
const R0 = 76; // inner radius of every tick
const EXTRA = 16; // max extra length when fully lit
const ANG = Array.from({ length: N }, (_, i) => Math.PI + (Math.PI * i) / (N - 1));
const COS = ANG.map(Math.cos);
const SIN = ANG.map(Math.sin);
const BASE_LEN = Array.from({ length: N }, (_, i) => (i % 6 === 0 ? 9 : 6)); // major / minor ticks

const SPRING = { type: "spring", stiffness: 520, damping: 24, mass: 0.7 } as const;

type Tone = "idle" | "user" | "examiner" | "think" | "cut";

function fmt(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
}

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  // Space on a focused control activates that control natively; don't double-fire.
  if (tag === "BUTTON" || tag === "A" || tag === "SUMMARY") return true;
  const role = el.getAttribute("role");
  return role === "button" || role === "switch" || role === "checkbox" || role === "radio" || role === "tab" || role === "option" || role === "menuitem" || role === "slider";
}

/* ------------------------------------------------------------------ */
/* Icons                                                               */
/* ------------------------------------------------------------------ */
type IconKey = "mic" | "micLocked" | "listening" | "thinking" | "speaking" | "interrupted" | "connecting" | "again";

function Svg({ children, size = 28 }: { children: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

const MicGlyph = () => (
  <>
    <rect x="8.5" y="2.75" width="7" height="12" rx="3.5" />
    <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0" />
    <path d="M12 18v3" />
  </>
);

function Icon({ name, clipId }: { name: IconKey; clipId: string }) {
  switch (name) {
    case "mic":
      return <Svg><MicGlyph /></Svg>;
    case "micLocked":
      return (
        <Svg>
          <MicGlyph />
          <path d="M3.5 3.5l17 17" />
        </Svg>
      );
    case "listening":
      // mic capsule fills with the live mic level (--lvl, written by the rAF loop)
      return (
        <Svg>
          <defs>
            <clipPath id={clipId}>
              <rect x="8.5" y="2.75" width="7" height="12" rx="3.5" />
            </clipPath>
          </defs>
          <g clipPath={`url(#${clipId})`}>
            <rect className={styles.micFill} x="8.5" y="2.75" width="7" height="12" fill="currentColor" stroke="none" />
          </g>
          <MicGlyph />
        </Svg>
      );
    case "thinking":
      return (
        <Svg>
          <g className={styles.orbit}>
            <circle cx="12" cy="5.5" r="1.6" fill="currentColor" stroke="none" />
            <circle cx="17.6" cy="15.2" r="1.25" fill="currentColor" stroke="none" opacity=".7" />
            <circle cx="6.4" cy="15.2" r="0.95" fill="currentColor" stroke="none" opacity=".45" />
          </g>
        </Svg>
      );
    case "speaking":
      return (
        <Svg>
          <rect x="7" y="7" width="10" height="10" rx="2.6" fill="currentColor" stroke="none" />
        </Svg>
      );
    case "interrupted":
      return (
        <Svg>
          <path d="M8.5 11V5.75a1.5 1.5 0 0 1 3 0V11" />
          <path d="M11.5 10.5v-6a1.5 1.5 0 0 1 3 0v6" />
          <path d="M14.5 10.5v-4a1.5 1.5 0 0 1 3 0v7.25A7.25 7.25 0 0 1 10.25 21h-.5a6 6 0 0 1-4.9-2.55L3.4 16.3a1.6 1.6 0 0 1 2.5-2l2.6 2.2V8" />
        </Svg>
      );
    case "connecting":
      return (
        <Svg>
          <circle cx="12" cy="12" r="8" opacity=".18" />
          <path className={styles.spin} d="M12 4a8 8 0 0 1 8 8" />
        </Svg>
      );
    case "again":
      return (
        <Svg>
          <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" />
          <path d="M4.5 3.75v3.5h3.5" />
          <rect x="10.25" y="8" width="3.5" height="6" rx="1.75" />
        </Svg>
      );
  }
}

const XIcon = () => (
  <Svg size={20}>
    <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
  </Svg>
);
const PlusIcon = () => (
  <Svg size={20}>
    <path d="M12 5.5v13M5.5 12h13" />
  </Svg>
);
const SkipIcon = () => (
  <Svg size={20}>
    <path d="M5.5 6.5l6.5 5.5-6.5 5.5z" fill="currentColor" stroke="none" />
    <path d="M12 6.5l6.5 5.5L12 17.5z" fill="currentColor" stroke="none" />
  </Svg>
);
const FlameIcon = () => (
  <Svg size={20}>
    <path d="M12 21c-3.6 0-6.25-2.55-6.25-5.95 0-3.3 2.4-5.15 3.55-7.55.35 1.55 1.2 2.6 2.2 3.1C11.4 7.3 12.85 4.6 15.2 3c-.2 2.6.9 4.4 2.05 6.05.95 1.35 1.5 2.75 1.5 4.5C18.75 17.95 15.95 21 12 21z" />
  </Svg>
);

/* ------------------------------------------------------------------ */
/* Timer: isolated so its 4Hz tick never re-renders the whole dock     */
/* ------------------------------------------------------------------ */
function Timer() {
  const phase = useApp((s) => s.phase);
  const startedAt = useApp((s) => s.startedAt);
  const scorecard = useApp((s) => s.scorecard);
  const flashEndsAt = useApp((s) => s.flash?.endsAt ?? null);
  const [now, setNow] = useState(0);
  const running = phase === "connecting" || phase === "live" || phase === "flash";

  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [running]);

  let ms = 0;
  if (phase === "flash" && flashEndsAt) ms = Math.max(0, flashEndsAt - now + 999); // countdown
  else if ((phase === "live" || phase === "connecting") && startedAt) ms = now - startedAt;
  else if (phase === "scorecard" && scorecard) ms = scorecard.durationMs;
  const text = fmt(ms);
  const label = phase === "flash" ? "Flash-Grill time left" : "Session time";

  return (
    <span className={styles.timer} role="timer" aria-label={`${label} ${text}`}>
      <span className={styles.timerDigits} aria-hidden="true">{text}</span>
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* VoiceControl                                                        */
/* ------------------------------------------------------------------ */
const countHit = (s: AppState) => {
  if (s.phase === "flash") return s.flash?.clearedIds.length ?? 0;
  let n = 0;
  for (const k in s.keywordStates) if (s.keywordStates[k] === "hit" || s.keywordStates[k] === "verified") n++;
  return n;
};

export function VoiceControl() {
  const phase = useApp((s) => s.phase);
  const voiceRaw = useApp((s) => s.voice);
  const hasRubric = useApp((s) => !!s.rubric);
  const kwTotal = useApp((s) => (s.phase === "flash" ? s.flash?.targetIds.length ?? 0 : s.rubric?.keywords.length ?? 0));
  const hitCount = useApp(countHit);
  const turns = useApp((s) => s.metrics.turns);
  const mode = useApp((s) => s.mode);
  const set = useApp((s) => s.set);
  const resetSession = useApp((s) => s.resetSession);
  const upgradeOpen = useApp((s) => s.upgradeOpen);
  const serverStatus = useApp((s) => s.server.status);

  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const reduced = useReducedMotion();
  const [micScope, animateMic] = useAnimate<HTMLButtonElement>();

  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const clipId = `vc-clip-${uid}`;

  const wrapRef = useRef<HTMLDivElement>(null);
  const ticksRef = useRef<SVGGElement>(null);
  const indRef = useRef<SVGGElement>(null);

  const running = phase === "connecting" || phase === "live" || phase === "flash";
  const live = phase === "live" || phase === "flash";
  const voice: VoiceState = live ? voiceRaw : "idle";
  const serverBlock = serverStatus === "no_key" ? "Key not set" : serverStatus === "unreachable" ? "Server offline" : null;
  const canStart = hasRubric && !serverBlock && (phase === "setup" || phase === "scorecard") && !busy;
  const canEnd = running;
  const canBarge = live && voice === "speaking";

  /* ---------------- actions ---------------- */
  const onStart = async () => {
    if (phase === "scorecard") resetSession();
    setBusy(true);
    try {
      await startSession();
    } catch (e) {
      set({ error: e instanceof Error ? e.message : "Could not start the session. Check mic permission and try again." });
    } finally {
      setBusy(false);
    }
  };
  const onEnd = () => {
    if (phase === "flash") stopFlashGrill();
    else endSession();
  };
  const onFlash = async () => {
    try {
      await startFlashGrill();
    } catch (e) {
      set({ error: e instanceof Error ? e.message : "Flash-Grill could not start." });
    }
  };
  const onDemo = async () => {
    setDemoBusy(true);
    try {
      await loadDemoRubric(mode);
    } catch (e) {
      // unreachable relay is explained by the on-screen notice; skip the toast
      if (useApp.getState().server.status !== "unreachable") set({ error: e instanceof Error ? e.message : "Could not load the demo rubric." });
    } finally {
      setDemoBusy(false);
    }
  };
  const nudge = () => {
    if (!micScope.current || reduced) return;
    void animateMic(micScope.current, { x: [0, -7, 6, -4, 3, 0] }, { duration: 0.42, ease: "easeOut" });
  };

  const onMic = () => {
    if (canStart) return void onStart();
    if (canBarge) return bargeIn();
    if (phase === "setup" && (!hasRubric || serverBlock)) return nudge();
  };

  // Latest handler for the global keyboard shortcut.
  const micRef = useRef(onMic);
  const blockedRef = useRef(upgradeOpen);
  useEffect(() => {
    micRef.current = onMic;
    blockedRef.current = upgradeOpen;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" && e.key !== " ") return;
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || blockedRef.current) return;
      if (isTypingTarget(e.target)) return;
      e.preventDefault();
      micRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* ---------------- level-meter physics (no React renders) ---------------- */
  useEffect(() => {
    const g = ticksRef.current;
    const ind = indRef.current;
    const wrap = wrapRef.current;
    if (!g || !ind || !wrap) return;
    const lines = Array.from(g.querySelectorAll("line"));
    const on = new Array<boolean>(N).fill(false);
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let raf = 0;
    let last = 0;
    let x = 0; // spring position (displayed level)
    let v = 0; // spring velocity
    let peak = 0;
    let holdUntil = 0;
    let think = 0; // 0..1 thinking shimmer mix

    const frame = (t: number) => {
      const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60;
      last = t;
      const s = useApp.getState();
      const isLive = s.phase === "live" || s.phase === "flash";
      const vs: VoiceState = isLive ? s.voice : "idle";
      const raw = vs === "speaking" ? s.ttsLevel : vs === "listening" || vs === "interrupted" ? s.micLevel : 0;
      const target = Math.pow(Math.min(1, Math.max(0, raw)), 0.72);

      // slightly under-damped spring: lively but never jumpy
      const k = prefersReduced ? 260 : 165;
      const c = prefersReduced ? 34 : 16.5;
      v += ((target - x) * k - v * c) * dt;
      x = Math.min(1.08, Math.max(0, x + v * dt));

      // VU-style peak hold for the red indicator
      if (x > peak) {
        peak = x;
        holdUntil = t + 480;
      } else if (t > holdUntil) {
        peak = Math.max(x, peak - 0.42 * dt);
      }
      think += ((vs === "thinking" ? 1 : 0) - think) * (1 - Math.exp(-dt * 5));

      const time = t / 1000;
      const lit = Math.min(1, x) * N;
      const sweep = (time * 0.75) % 2;
      const p = sweep < 1 ? sweep : 2 - sweep;
      const pos = p * p * (3 - 2 * p); // smoothstep ping-pong
      const energy = Math.min(1, 0.35 + x);

      for (let i = 0; i < N; i++) {
        const f = Math.min(1, Math.max(0, lit - i));
        const wob = prefersReduced ? 1 : 0.74 + 0.26 * Math.sin(i * 0.77 + time * 7.3) * Math.sin(i * 0.29 - time * 3.1);
        const d = i / (N - 1) - pos;
        const sh = think > 0.002 && !prefersReduced ? think * Math.exp(-(d * d) / 0.0045) : 0;
        const len = BASE_LEN[i] + EXTRA * f * wob * energy + sh * 7;
        const r1 = R0 + len;
        const el = lines[i];
        el.setAttribute("x2", (CX + r1 * COS[i]).toFixed(2));
        el.setAttribute("y2", (CY + r1 * SIN[i]).toFixed(2));
        el.style.opacity = Math.min(1, 0.22 + 0.78 * f + sh * 0.7).toFixed(3);
        const nowOn = f > 0.2 || sh > 0.35;
        if (nowOn !== on[i]) {
          on[i] = nowOn;
          el.classList.toggle(styles.tickOn, nowOn);
        }
      }
      ind.setAttribute("transform", `rotate(${(Math.min(1, peak) * 180).toFixed(2)} ${CX} ${CY})`);
      wrap.style.setProperty("--lvl", Math.min(1, x).toFixed(3));

      const settled = !isLive && x < 0.002 && Math.abs(v) < 0.002 && peak < 0.002 && think < 0.01;
      if (settled) {
        raf = 0;
        last = 0;
        return;
      }
      raf = requestAnimationFrame(frame);
    };

    const kick = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    kick();
    const unsub = useApp.subscribe(kick);
    return () => {
      unsub();
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  /* ---------------- derived UI ---------------- */
  const tone: Tone =
    voice === "speaking" ? "examiner" : voice === "listening" ? "user" : voice === "thinking" ? "think" : voice === "interrupted" ? "cut" : "idle";

  let icon: IconKey;
  if (phase === "connecting" || busy) icon = "connecting";
  else if (live) icon = voice === "idle" ? "mic" : voice;
  else if (phase === "scorecard") icon = "again";
  else icon = hasRubric && !serverBlock ? "mic" : "micLocked";

  let status: string;
  if (phase === "connecting" || busy) status = "Connecting…";
  else if (live) {
    status =
      voice === "listening"
        ? phase === "flash"
          ? "Listening — hit the targets"
          : "Listening…"
        : voice === "thinking"
          ? "Thinking…"
          : voice === "speaking"
            ? "Speaking — tap to interrupt"
            : voice === "interrupted"
              ? "Go ahead — you have the floor"
              : "Listening…";
  } else if (phase === "scorecard") status = "Tap to grill again";
  else if (serverBlock && (phase === "setup" || phase === "scorecard")) status = serverBlock;
  else if (!hasRubric) status = mode === "viva" ? "Load a rubric to unlock the mic" : "Load a rubric first";
  else status = mode === "viva" ? "Tap to start" : "Tap to start. Then go.";

  const micLabel = canStart
    ? phase === "scorecard"
      ? "Start a new session"
      : "Start session"
    : canBarge
      ? "Interrupt the examiner"
      : serverBlock && (phase === "setup" || phase === "scorecard")
        ? `Microphone locked: ${serverBlock.toLowerCase()}`
      : phase === "setup" && !hasRubric
        ? "Microphone locked: load a rubric first"
        : `Microphone, ${status.replace("…", "")}`;
  const micActionable = canStart || canBarge || (phase === "setup" && (!hasRubric || !!serverBlock));

  const phaseLabel =
    phase === "flash"
      ? "Flash-Grill"
      : phase === "connecting"
        ? "Connecting"
        : phase === "live"
          ? mode === "placement"
            ? "Live · Placement"
            : "Live · Viva"
          : phase === "scorecard"
            ? "Session done"
            : "Ready";

  // Secondary (right) round button: context-dependent.
  let secondary: { icon: ReactNode; label: string; onClick: () => void; disabled: boolean; key: string };
  if (phase === "scorecard") secondary = { key: "flash", icon: <FlameIcon />, label: "Flash-Grill: re-drill what you missed", onClick: () => void onFlash(), disabled: false };
  else if (running) secondary = { key: "skip", icon: <SkipIcon />, label: "Interrupt the examiner", onClick: bargeIn, disabled: !canBarge };
  else if (!hasRubric) secondary = { key: "demo", icon: <PlusIcon />, label: "Use the demo rubric", onClick: () => void onDemo(), disabled: demoBusy };
  else secondary = { key: "plus", icon: <PlusIcon />, label: "Rubric loaded", onClick: () => {}, disabled: true };

  const iconMotion = reduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : {
        initial: { opacity: 0, scale: 0.55, rotate: -25, filter: "blur(4px)" },
        animate: { opacity: 1, scale: 1, rotate: 0, filter: "blur(0px)" },
        exit: { opacity: 0, scale: 0.55, rotate: 25, filter: "blur(4px)" },
      };
  const textMotion = reduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : {
        initial: { opacity: 0, y: 6, filter: "blur(6px)" },
        animate: { opacity: 1, y: 0, filter: "blur(0px)" },
        exit: { opacity: 0, y: -6, filter: "blur(6px)" },
      };

  const tap = reduced ? undefined : { scale: 0.9 };
  const hover = reduced ? undefined : { scale: 1.05 };

  return (
    <section className={styles.dock} data-phase={phase} data-voice={voice} role="group" aria-label="Voice controls">
      {/* left: timer + phase */}
      <div className={styles.side}>
        <div className={styles.timeBlock}>
          <span className={styles.eyebrow}>
            {running && <span className={styles.recDot} aria-hidden="true" />}
            {phaseLabel}
          </span>
          <Timer />
        </div>
      </div>

      {/* center: × · dial+mic · secondary, status under */}
      <div className={styles.center}>
        <div className={styles.row}>
          <motion.button
            type="button"
            className={styles.neu}
            onClick={onEnd}
            disabled={!canEnd}
            aria-label={phase === "flash" ? "Stop Flash-Grill" : "End session"}
            title={phase === "flash" ? "Stop Flash-Grill" : "End session"}
            whileTap={canEnd ? tap : undefined}
            whileHover={canEnd ? hover : undefined}
            transition={SPRING}
          >
            <XIcon />
          </motion.button>

          <div ref={wrapRef} className={styles.dial} data-tone={tone}>
            <svg className={styles.dialSvg} viewBox={`0 0 ${VB_W} ${VB_H}`} width={VB_W} height={VB_H} aria-hidden="true">
              <g ref={ticksRef}>
                {ANG.map((_, i) => (
                  <line
                    key={i}
                    className={styles.tick}
                    x1={(CX + R0 * COS[i]).toFixed(2)}
                    y1={(CY + R0 * SIN[i]).toFixed(2)}
                    x2={(CX + (R0 + BASE_LEN[i]) * COS[i]).toFixed(2)}
                    y2={(CY + (R0 + BASE_LEN[i]) * SIN[i]).toFixed(2)}
                  />
                ))}
              </g>
              <g ref={indRef}>
                <line className={styles.indicator} x1={CX - R0 + 6} y1={CY} x2={CX - R0 - EXTRA - 8} y2={CY} />
              </g>
            </svg>

            <span className={styles.halo} aria-hidden="true" />

            <motion.button
              ref={micScope}
              type="button"
              className={styles.mic}
              onClick={onMic}
              aria-label={micLabel}
              aria-disabled={!micActionable}
              title={micLabel}
              whileTap={micActionable ? tap : undefined}
              whileHover={micActionable ? hover : undefined}
              transition={SPRING}
              data-actionable={micActionable}
            >
              <span className={styles.micShimmer} aria-hidden="true" />
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={icon} className={styles.micIcon} {...iconMotion} transition={{ type: "spring", stiffness: 420, damping: 26 }}>
                  <Icon name={icon} clipId={clipId} />
                </motion.span>
              </AnimatePresence>
            </motion.button>

            <AnimatePresence>
              {hitCount > 0 && (
                <motion.span
                  key="badge"
                  className={styles.badge}
                  initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.3 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.3 }}
                  transition={SPRING}
                  aria-label={phase === "flash" ? `${hitCount} targets cleared` : `${hitCount} keywords hit`}
                  title={phase === "flash" ? "Targets cleared" : "Keywords hit"}
                >
                  <motion.span
                    key={hitCount}
                    initial={reduced ? false : { y: -8, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={SPRING}
                    style={{ display: "inline-block" }}
                  >
                    {hitCount}
                  </motion.span>
                </motion.span>
              )}
            </AnimatePresence>
          </div>

          <motion.button
            key={secondary.key}
            type="button"
            className={styles.neu}
            data-kind={secondary.key}
            onClick={secondary.onClick}
            disabled={secondary.disabled}
            aria-label={secondary.label}
            title={secondary.label}
            whileTap={secondary.disabled ? undefined : tap}
            whileHover={secondary.disabled ? undefined : hover}
            initial={reduced ? false : { scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={SPRING}
          >
            {secondary.key === "demo" && demoBusy ? <span className={styles.miniSpin} aria-hidden="true" /> : secondary.icon}
          </motion.button>
        </div>

        <div className={styles.status} aria-live="polite" aria-atomic="true">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={status} className={styles.statusText} {...textMotion} transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}>
              {status}
            </motion.span>
          </AnimatePresence>
        </div>
      </div>

      {/* right: turns + keyword progress */}
      <div className={`${styles.side} ${styles.sideRight}`}>
        <div className={styles.stat}>
          <span className={styles.eyebrow}>Turns</span>
          <span className={styles.statNum}>{String(turns).padStart(2, "0")}</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.eyebrow}>{phase === "flash" ? "Cleared" : "Keywords"}</span>
          <span className={styles.statNum}>
            {String(hitCount).padStart(2, "0")}
            <span className={styles.statOf}>/{String(kwTotal).padStart(2, "0")}</span>
          </span>
        </div>
      </div>
    </section>
  );
}
