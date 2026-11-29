"use client";
import { useEffect, useRef } from "react";
import { useApp } from "@/lib/store";
import { Window } from "./Window";
import { Button } from "./Button";
import { PixelIcon } from "./PixelIcon";
import { Sticker } from "./Sticker";

export function UpgradeSheet() {
  const open = useApp((s) => s.upgradeOpen);
  const set = useApp((s) => s.set);
  const setPlan = useApp((s) => s.setPlan);
  const setMode = useApp((s) => s.setMode);
  const primary = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    primary.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") set({ upgradeOpen: false });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, set]);

  if (!open) return null;
  const close = () => set({ upgradeOpen: false });
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Placement needs Pro"
      style={{ position: "fixed", inset: 0, zIndex: 50, display: "grid", placeItems: "center", background: "color-mix(in srgb, var(--ds-bg) 70%, transparent)", padding: 16 }}
      onMouseDown={(e) => e.target === e.currentTarget && close()}
    >
      <Window title="Placement.exe needs Pro" tone="alert" className="" style={{ width: "min(460px, 100%)", position: "relative" }} onClose={close}>
        <div style={{ position: "absolute", top: -16, right: 16 }}>
          <Sticker>⚡PRO</Sticker>
        </div>
        <p style={{ margin: "0 0 12px", fontSize: 20, lineHeight: 1.35 }}>
          Placement mode is the hard one. Faster cut-ins, hedge-hunting, and a panel that does not wait for you to finish.
        </p>
        <ul style={{ margin: "0 0 18px", padding: 0, listStyle: "none", display: "grid", gap: 6 }}>
          {["Placement grill with interruptions", "Unlimited sessions", "Flash-Grill in both modes"].map((t) => (
            <li key={t} style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <PixelIcon name="check" size={14} /> {t}
            </li>
          ))}
        </ul>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Button
            ref={primary}
            variant="primary"
            onClick={() => {
              setPlan("pro");
              set({ upgradeOpen: false });
              setMode("placement");
            }}
          >
            <PixelIcon name="bolt" size={14} />
            Start Pro trial
          </Button>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
        </div>
      </Window>
    </div>
  );
}
