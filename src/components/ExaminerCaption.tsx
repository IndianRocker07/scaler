"use client";
import { useApp, type VoiceState } from "@/lib/store";
import { Window } from "./Window";

const LABEL: Record<VoiceState, string> = {
  idle: "standing by",
  listening: "listening to you",
  thinking: "thinking...",
  speaking: "speaking",
  interrupted: "you cut in",
};

export function ExaminerCaption() {
  const line = useApp((s) => s.examinerLine);
  const voice = useApp((s) => s.voice);
  const mode = useApp((s) => s.mode);
  return (
    <Window title="Examiner.exe" className="nudge tilt" status={<span>{LABEL[voice]}</span>}>
      <p className="f-display" style={{ margin: "0 0 8px", fontSize: 10, color: "var(--ds-muted)" }}>
        {mode === "viva" ? "EXTERNAL EXAMINER" : "PANEL INTERVIEWER"}
      </p>
      <p aria-live="polite" style={{ margin: 0, fontSize: 22, lineHeight: 1.35, minHeight: 90 }}>
        {line || (
          <span style={{ color: "var(--ds-muted)", fontSize: 18 }}>
            {voice === "thinking" ? "..." : mode === "viva" ? "The examiner will ask the first question here." : "Awaiting your answer."}
          </span>
        )}
      </p>
    </Window>
  );
}
