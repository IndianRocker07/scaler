"use client";
import { useApp } from "@/lib/store";
import { startFlashGrill } from "@/lib/session";
import { Window } from "./Window";
import { Button } from "./Button";
import { CheckerBar } from "./CheckerBar";
import { KeywordChip } from "./KeywordChip";
import { PixelIcon } from "./PixelIcon";
import { Sticker } from "./Sticker";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ border: "2px solid var(--ds-border)", padding: "8px 10px", background: "var(--ds-bg)" }}>
      <div className="f-display" style={{ fontSize: 10, color: "var(--ds-muted)" }}>
        {label}
      </div>
      <div className="f-mono" style={{ fontSize: 34, lineHeight: 1.1 }}>
        {value}
      </div>
    </div>
  );
}

export function Scorecard() {
  const sc = useApp((s) => s.scorecard);
  const rubric = useApp((s) => s.rubric);
  const plan = useApp((s) => s.plan);
  const mode = useApp((s) => s.mode);
  const setMode = useApp((s) => s.setMode);
  const set = useApp((s) => s.set);
  const resetSession = useApp((s) => s.resetSession);

  if (!sc) {
    return (
      <Window title="Score.card">
        <p style={{ margin: 0 }}>Scoring your session...</p>
      </Window>
    );
  }
  const kw = (id: string) => rubric?.keywords.find((k) => k.id === id);
  const missed = [...sc.keywordsMissed, ...sc.keywordsFlagged.filter((id) => !sc.keywordsMissed.includes(id))];
  const mins = Math.max(1, Math.round(sc.durationMs / 60000));
  const topFillers = Object.entries(sc.metrics.fillers).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const pct = Math.round(sc.hitRate * 100);

  return (
    <Window title="Score.card" tone="focus" className="span-12" status={<span>{mins} min session</span>}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12, marginBottom: 16 }}>
        <Stat label="KEYWORD HIT RATE" value={`${pct}%`} />
        <Stat label="CHECKPOINTS" value={`${sc.checkpointsCovered}/${sc.checkpointsTotal}`} />
        <Stat label="FILLER WORDS" value={String(sc.metrics.fillerCount)} />
        <Stat label="HESITATION PAUSES" value={String(sc.metrics.hesitationPauses)} />
        <Stat label="BRIDGE CARDS" value={String(sc.metrics.bridgesShown)} />
      </div>
      <CheckerBar value={sc.hitRate} color="var(--ok-cyan)" label="Weighted keyword hit rate" height={20} />
      {topFillers.length > 0 && (
        <p style={{ margin: "12px 0 0", color: "var(--ds-muted)" }}>
          Most used fillers: {topFillers.map(([w, n]) => `${w} (${n})`).join(", ")}
        </p>
      )}

      <h3 className="f-display" style={{ fontSize: 11, margin: "20px 0 8px", fontWeight: 400 }}>
        MISSED OR MISUSED <Sticker rotate={-2}>{missed.length}</Sticker>
      </h3>
      <div role="list" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {missed.length === 0 && <span>Nothing missed. Clean run.</span>}
        {missed.map((id) => {
          const k = kw(id);
          return k ? <KeywordChip key={id} keyword={k} state={sc.keywordsFlagged.includes(id) ? "flagged" : "idle"} /> : null;
        })}
      </div>

      <h3 className="f-display" style={{ fontSize: 11, margin: "20px 0 8px", fontWeight: 400 }}>
        YOU NAILED
      </h3>
      <div role="list" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {sc.keywordsHit.length === 0 && <span>No keywords landed this time.</span>}
        {sc.keywordsHit.map((id) => {
          const k = kw(id);
          return k ? <KeywordChip key={id} keyword={k} state="verified" /> : null;
        })}
      </div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 22 }}>
        <Button
          variant="primary"
          disabled={missed.length === 0}
          onClick={() => startFlashGrill().catch((e) => set({ error: e instanceof Error ? e.message : "Flash-Grill could not start." }))}
        >
          <PixelIcon name="flame" size={14} />
          Start Flash-Grill
        </Button>
        {mode === "viva" && plan === "free" && (
          <Button onClick={() => setMode("placement")}>
            <PixelIcon name="bolt" size={14} />
            Try Placement Grill
          </Button>
        )}
        <Button variant="ghost" onClick={resetSession}>
          New session
        </Button>
      </div>
    </Window>
  );
}
