"use client";
import { useEffect, useState } from "react";
import { useApp } from "@/lib/store";
import { Window } from "./Window";
import { CheckerBar } from "./CheckerBar";
import { PixelIcon } from "./PixelIcon";
import { Button } from "./Button";
import { stopFlashGrill } from "@/lib/session";

const TOTAL_MS = 3 * 60 * 1000;

export function FlashGrill() {
  const flash = useApp((s) => s.flash);
  const rubric = useApp((s) => s.rubric);
  const mode = useApp((s) => s.mode);
  const [now, setNow] = useState(0);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, []);

  if (!flash) return null;
  const left = Math.max(0, flash.endsAt - now);
  const s = Math.ceil(left / 1000);
  const clock = String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
  const cleared = flash.clearedIds.length;
  const total = flash.targetIds.length || 1;

  return (
    <Window
      title="FlashGrill.exe"
      tone="alert"
      status={
        <>
          <span>
            {cleared}/{flash.targetIds.length} cleared
          </span>
          <span>{mode === "viva" ? "one line each, keep moving" : "no padding"}</span>
        </>
      }
    >
      <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
        <span className="f-mono" style={{ fontSize: 72, lineHeight: 1 }} role="timer" aria-label={`${s} seconds left`}>
          {clock}
        </span>
        <div style={{ flex: 1, minWidth: 180, display: "grid", gap: 8 }}>
          <CheckerBar value={left / TOTAL_MS} color="var(--alert-coral)" label="Time left" animated height={20} />
          <CheckerBar value={cleared / total} color="var(--ok-cyan)" label="Targets cleared" height={14} />
        </div>
        <Button variant="danger" onClick={stopFlashGrill}>
          Stop
        </Button>
      </div>
      <ul style={{ margin: "16px 0 0", padding: 0, listStyle: "none", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 8 }}>
        {flash.targetIds.map((id) => {
          const ok = flash.clearedIds.includes(id);
          const k = rubric?.keywords.find((x) => x.id === id);
          return (
            <li
              key={id}
              aria-label={`${k?.canonical ?? id}, ${ok ? "cleared" : "pending"}`}
              style={{
                display: "flex",
                gap: 8,
                alignItems: "center",
                padding: "6px 10px",
                border: "2px solid var(--ink)",
                background: ok ? "var(--ok-cyan)" : "var(--chip-idle)",
                color: "var(--ink)",
              }}
            >
              {ok ? <PixelIcon name="check" size={14} /> : <PixelIcon name="flame" size={14} />}
              <span className="f-display" style={{ fontSize: 12 }}>
                {k?.canonical ?? id}
              </span>
            </li>
          );
        })}
      </ul>
    </Window>
  );
}
