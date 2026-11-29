"use client";
import { useEffect, useState } from "react";
import { useApp, type VoiceState } from "@/lib/store";
import { startSession, endSession, startFlashGrill, stopFlashGrill } from "@/lib/session";
import { VoiceOrb } from "./VoiceOrb";
import { Button } from "./Button";
import { PixelIcon } from "./PixelIcon";

const LABEL: Record<VoiceState, string> = {
  idle: "IDLE",
  listening: "LISTENING",
  thinking: "THINKING",
  speaking: "SPEAKING",
  interrupted: "INTERRUPTED",
};

function fmt(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
}

export function VoiceDock() {
  const phase = useApp((s) => s.phase);
  const voice = useApp((s) => s.voice);
  const rubric = useApp((s) => s.rubric);
  const startedAt = useApp((s) => s.startedAt);
  const scorecard = useApp((s) => s.scorecard);
  const mode = useApp((s) => s.mode);
  const set = useApp((s) => s.set);
  const resetSession = useApp((s) => s.resetSession);
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);

  const running = phase === "connecting" || phase === "live";
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [running]);

  const elapsed = running && startedAt ? now - startedAt : phase === "scorecard" && scorecard ? scorecard.durationMs : 0;
  const canStart = !!rubric && (phase === "setup" || phase === "scorecard") && !busy;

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
  const onFlash = async () => {
    try {
      await startFlashGrill();
    } catch (e) {
      set({ error: e instanceof Error ? e.message : "Flash-Grill could not start." });
    }
  };

  const hint = !rubric
    ? mode === "viva"
      ? "Load a rubric to unlock the mic"
      : "Load a rubric first"
    : phase === "setup"
      ? mode === "viva"
        ? "Tap the mic when you're ready"
        : "Mic on. Go."
      : "";

  return (
    <div className="dock">
      <div className="dock-tray" role="group" aria-label="Voice controls">
        <div className="dock-left">
          <span className="f-mono" style={{ fontSize: 34, lineHeight: 1 }} aria-label="Session time">
            {fmt(elapsed)}
          </span>
          <span className="f-display" style={{ fontSize: 10, color: "var(--ds-muted)" }}>
            {phase === "flash" ? "FLASH-GRILL" : phase === "connecting" ? "CONNECTING" : LABEL[voice]}
          </span>
        </div>

        <div className="dock-center">
          <VoiceOrb />
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <Button variant="mint" square onClick={onStart} disabled={!canStart} aria-label={phase === "scorecard" ? "Start a new session" : "Start session"} title={!rubric ? "Load a rubric first" : "Start session"}>
              <PixelIcon name="mic" size={28} />
            </Button>
            <Button variant="danger" square onClick={() => (phase === "flash" ? stopFlashGrill() : endSession())} disabled={!running && phase !== "flash"} aria-label={phase === "flash" ? "Stop Flash-Grill" : "End session"}>
              <PixelIcon name="stop" size={28} />
            </Button>
          </div>
        </div>

        <div className="dock-right">
          {hint && (
            <span className="f-mono hide-sm" style={{ fontSize: 18, color: "var(--ds-muted)", maxWidth: 190, textAlign: "right", lineHeight: 1.1 }}>
              {hint}
            </span>
          )}
          <Button onClick={onFlash} disabled={phase !== "scorecard"} variant="primary" title={phase === "scorecard" ? "Re-drill what you missed" : "Unlocks after a session"}>
            <PixelIcon name="flame" size={14} />
            Flash-Grill
          </Button>
        </div>
      </div>
    </div>
  );
}
