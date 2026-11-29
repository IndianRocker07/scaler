"use client";
import { useApp } from "@/lib/store";
import { Window } from "./Window";
import { Sticker } from "./Sticker";

function boldKeywords(text: string, keywords: string[]) {
  const ks = keywords
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!ks.length) return text;
  return text.split(new RegExp("(" + ks.join("|") + ")", "gi")).map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} style={{ background: "#fff6e4", padding: "0 3px", border: "1px solid #1c1520" }}>
        {part}
      </strong>
    ) : (
      part
    ),
  );
}

export function BridgeCard() {
  const bridge = useApp((s) => s.bridge);
  const mode = useApp((s) => s.mode);
  const set = useApp((s) => s.set);
  if (!bridge) return null;
  return (
    <div className="bridge-overlay tilt" key={bridge.id}>
      <Window
        title="Bridge.txt"
        tone="sticky"
        onClose={() => set({ bridge: null })}
        role="status"
        ariaLive="polite"
        style={{ position: "relative" }}
        status={<span>{mode === "viva" ? "say it again, in English" : "restate. now."}</span>}
      >
        <div style={{ position: "absolute", top: -14, right: 14 }}>
          <Sticker>REPEAT THIS</Sticker>
        </div>
        <p className="f-display" style={{ margin: "0 0 4px", fontSize: 10, color: "#4a3c20" }}>
          YOU SAID
        </p>
        <p style={{ margin: "0 0 12px", fontSize: 18, lineHeight: 1.35, fontStyle: "italic" }}>{bridge.said}</p>
        <p className="f-display" style={{ margin: "0 0 4px", fontSize: 10, color: "#4a3c20" }}>
          SAY IT LIKE
        </p>
        <p style={{ margin: 0, fontSize: 20, lineHeight: 1.4 }}>{boldKeywords(bridge.sayItLike, bridge.keywords)}</p>
      </Window>
    </div>
  );
}
