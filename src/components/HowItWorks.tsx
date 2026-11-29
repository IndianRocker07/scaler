"use client";
import { useApp } from "@/lib/store";
import { Window } from "./Window";

export function HowItWorks() {
  const mode = useApp((s) => s.mode);
  const viva = mode === "viva";
  const steps = viva
    ? [
        ["1", "Load your material", "Upload it or use the demo. We pull out the keywords an examiner would expect."],
        ["2", "Talk, in any mix of languages", "Speak in English, Hindi, Kannada, Tamil or a blend. We understand all of it."],
        ["3", "Watch the wall light up", "Yellow when you say a term, cyan once it is confirmed, coral if you misuse it."],
        ["4", "Fix it with Flash-Grill", "Three minutes of rapid fire on exactly the terms you missed."],
      ]
    : [
        ["1", "Load your resume or repo", "We build the panel's question bank from it."],
        ["2", "Answer fast", "Hedge and the panel cuts in. Short, confident answers win."],
        ["3", "Say the right term", "Vague explanations trigger a bridge card with the exact phrase."],
        ["4", "Re-drill the misses", "Flash-Grill, three minutes, targets only."],
      ];
  return (
    <Window title="HowItWorks.txt" status={<span>{viva ? "takes about 10 minutes" : "takes about 8 minutes"}</span>}>
      <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 12 }}>
        {steps.map(([n, h, b]) => (
          <li key={n} style={{ display: "grid", gridTemplateColumns: "32px 1fr", gap: 10 }}>
            <span className="f-display" style={{ width: 28, height: 28, display: "grid", placeItems: "center", background: "var(--ds-accent)", color: "var(--ds-accent-fg)", border: "2px solid var(--ds-border)", fontSize: 12 }}>
              {n}
            </span>
            <span>
              <strong style={{ fontWeight: 600 }}>{h}</strong>
              <br />
              <span style={{ color: "var(--ds-muted)", fontSize: 16 }}>{b}</span>
            </span>
          </li>
        ))}
      </ol>
    </Window>
  );
}
