"use client";
import { useMemo } from "react";
import { useApp } from "@/lib/store";
import { Window } from "./Window";
import { KeywordChip } from "./KeywordChip";
import { CheckerBar } from "./CheckerBar";

export function KeywordHUD({ filterIds, title = "Rubric.hud" }: { filterIds?: string[]; title?: string }) {
  const rubric = useApp((s) => s.rubric);
  const states = useApp((s) => s.keywordStates);
  const mode = useApp((s) => s.mode);

  const keywords = useMemo(() => {
    if (!rubric) return [];
    return filterIds ? rubric.keywords.filter((k) => filterIds.includes(k.id)) : rubric.keywords;
  }, [rubric, filterIds]);

  if (!rubric) {
    return (
      <Window title={title} status={<span>0 keywords loaded</span>}>
        <p style={{ margin: 0, color: "var(--ds-muted)" }}>
          {mode === "viva"
            ? "No rubric yet. Upload your lab manual or tap the demo rubric to see your keyword wall."
            : "No rubric. Load a resume or project README."}
        </p>
      </Window>
    );
  }

  const done = (id: string) => states[id] === "verified" || states[id] === "hit";
  const weightTotal = keywords.reduce((a, k) => a + k.weight, 0) || 1;
  const weightHit = keywords.reduce((a, k) => a + (done(k.id) ? k.weight : 0), 0);
  const flagged = keywords.filter((k) => states[k.id] === "flagged").length;
  const showCheckpoints = !filterIds;

  return (
    <Window
      title={title}
      tone="focus"
      status={
        <>
          <span>{rubric.title}</span>
          <span>hit {Math.round((weightHit / weightTotal) * 100)}%</span>
          {flagged > 0 && <span>{flagged} flagged</span>}
        </>
      }
    >
      <div role="list" aria-label="Rubric keywords" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {keywords.map((k) => (
          <KeywordChip key={k.id} keyword={k} state={states[k.id] ?? "idle"} />
        ))}
      </div>
      {showCheckpoints && rubric.checkpoints.length > 0 && (
        <div style={{ marginTop: 16, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 10 }}>
          {rubric.checkpoints.map((c) => {
            const ids = c.keywordIds ?? [];
            const got = ids.filter(done).length;
            return (
              <div key={c.id}>
                <div
                  className="f-display"
                  style={{ fontSize: 10, marginBottom: 4, color: "var(--ds-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
                  title={c.concept}
                >
                  {c.concept}
                </div>
                <CheckerBar value={ids.length ? got / ids.length : 0} color="var(--ok-cyan)" label={`Checkpoint ${c.concept}`} height={12} />
              </div>
            );
          })}
        </div>
      )}
    </Window>
  );
}
