"use client";
import { useEffect, useState } from "react";
import { useApp } from "@/lib/store";
import { ModeSwitcher } from "./ModeSwitcher";
import { Sticker } from "./Sticker";

function Clock() {
  const [t, setT] = useState("");
  useEffect(() => {
    const tick = () => setT(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false }));
    tick();
    const id = setInterval(tick, 10000);
    return () => clearInterval(id);
  }, []);
  return (
    <span className="f-mono hide-sm" style={{ fontSize: 22 }} aria-label="Clock">
      {t || "--:--"}
    </span>
  );
}

export function TopBar() {
  const plan = useApp((s) => s.plan);
  const phase = useApp((s) => s.phase);
  const lat = useApp((s) => s.metrics.lastFirstAudioMs);
  const live = phase === "live" || phase === "connecting";

  return (
    <header className="menubar">
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span className="f-display logo" style={{ fontSize: 15, fontWeight: 700, letterSpacing: "0.04em" }}>
          GRILL<span style={{ color: "var(--ds-pink)" }}>.</span>SYS
        </span>
        {live && <Sticker rotate={-4} className="hide-sm">LIVE</Sticker>}
      </div>
      <ModeSwitcher />
      <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 12 }}>
        <span
          className="f-display"
          style={{
            fontSize: 10,
            padding: "3px 8px",
            border: "2px solid var(--ds-border)",
            background: plan === "pro" ? "var(--hl-yellow)" : "var(--ds-surface)",
            color: plan === "pro" ? "var(--ink)" : "var(--ds-fg)",
          }}
        >
          {plan === "pro" ? "PRO" : "FREE"}
        </span>
        <span className="f-mono hide-sm" style={{ fontSize: 20 }} aria-label="Last response latency" title="Time from end of your speech to first examiner audio">
          {lat != null ? `${Math.round(lat)}ms` : "-- ms"}
        </span>
        <Clock />
      </div>
    </header>
  );
}
