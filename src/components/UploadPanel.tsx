"use client";
import { useRef, useState } from "react";
import { useApp } from "@/lib/store";
import { loadDemoRubric, uploadSource } from "@/lib/session";
import { Window } from "./Window";
import { Button } from "./Button";
import { PixelIcon } from "./PixelIcon";

export function UploadPanel() {
  const mode = useApp((s) => s.mode);
  const rubric = useApp((s) => s.rubric);
  const set = useApp((s) => s.set);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<null | "file" | "text" | "demo">(null);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const run = async (kind: "file" | "text" | "demo", fn: () => Promise<unknown>) => {
    setBusy(kind);
    set({ error: null });
    try {
      const r = (await fn()) as typeof rubric;
      if (r && typeof r === "object" && "keywords" in r) set({ rubric: r });
    } catch (e) {
      set({ error: e instanceof Error ? e.message : "Could not read that source. Try pasting the text instead." });
    } finally {
      setBusy(null);
    }
  };

  const onFile = (f: File | undefined | null) => {
    if (f) void run("file", () => uploadSource(f, mode));
  };

  const viva = mode === "viva";
  return (
    <Window
      title="Upload.dlg"
      tone="focus"
      status={<span>{rubric ? `loaded: ${rubric.title}` : "pdf, code, md or plain text"}</span>}
    >
      <p style={{ margin: "0 0 12px", fontSize: 19, lineHeight: 1.35 }}>
        {viva ? "Drop your lab manual, notes or code. The examiner will grill you on exactly that." : "Drop your resume, project README or code. Expect pointed questions."}
      </p>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          onFile(e.dataTransfer.files?.[0]);
        }}
        style={{
          border: "2px dashed var(--ds-border)",
          borderRadius: 6,
          padding: "22px 12px",
          textAlign: "center",
          background: drag ? "var(--hl-yellow)" : "var(--ds-bg)",
          color: drag ? "var(--ink)" : "var(--ds-fg)",
          display: "grid",
          gap: 10,
          justifyItems: "center",
        }}
      >
        <PixelIcon name="doc" size={32} />
        <span>{busy === "file" ? "Reading your file..." : "Drag a file here"}</span>
        <input ref={input} type="file" className="sr-only" id="src-file" accept=".pdf,.md,.txt,.c,.cpp,.py,.java,.js,.ts,.sql,.go,.rs,.json" onChange={(e) => onFile(e.target.files?.[0])} />
        <Button onClick={() => input.current?.click()} disabled={busy !== null}>
          Browse files
        </Button>
      </div>

      <label htmlFor="src-text" className="f-display" style={{ display: "block", fontSize: 10, margin: "16px 0 6px", color: "var(--ds-muted)" }}>
        OR PASTE TEXT
      </label>
      <textarea
        id="src-text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={4}
        placeholder={viva ? "Paste a lab procedure, a syllabus topic or your own notes..." : "Paste your resume bullets or README..."}
        style={{ width: "100%", resize: "vertical", background: "var(--ds-bg)", border: "2px solid var(--ds-border)", borderRadius: 6, padding: 10, fontSize: 17, boxSizing: "border-box" }}
      />

      <div style={{ display: "flex", gap: 10, marginTop: 14, flexWrap: "wrap" }}>
        <Button variant="primary" disabled={busy !== null || text.trim().length < 20} onClick={() => run("text", () => uploadSource(text, mode))}>
          {busy === "text" ? "Building rubric..." : "Build rubric"}
        </Button>
        <Button variant="ghost" disabled={busy !== null} onClick={() => run("demo", () => loadDemoRubric(mode))}>
          {busy === "demo" ? "Loading..." : "Use demo rubric"}
        </Button>
      </div>
    </Window>
  );
}
