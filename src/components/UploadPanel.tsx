"use client";
import { useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useApp } from "@/lib/store";
import { loadDemoRubric, startSession, uploadSource } from "@/lib/session";
import { Button } from "./Button";
import { Icon } from "./ui/Icon";
import { ServerNotice } from "./ServerNotice";
import { RevealText } from "./ui/RevealText";
import styles from "./UploadPanel.module.css";

const SPRING = { type: "spring", stiffness: 380, damping: 30 } as const;
const ACCEPT = ".pdf,.md,.txt,.c,.cpp,.py,.java,.js,.ts,.sql,.go,.rs,.json";

export function UploadPanel() {
  const mode = useApp((s) => s.mode);
  const rubric = useApp((s) => s.rubric);
  const set = useApp((s) => s.set);
  const serverStatus = useApp((s) => s.server.status);
  const noKey = serverStatus === "no_key";
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<null | "file" | "text" | "demo">(null);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);

  const run = async (kind: "file" | "text" | "demo", fn: () => Promise<unknown>) => {
    setBusy(kind);
    set({ error: null });
    try {
      const r = (await fn()) as typeof rubric;
      if (r && typeof r === "object" && "keywords" in r) set({ rubric: r });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Could not read that source. Try pasting the text instead.";
      // Network / key problems are explained by the notice card; don't also throw a toast.
      const offline = useApp.getState().server.status === "unreachable" || /failed to fetch/i.test(msg);
      if (offline) set({ server: { status: "unreachable" } });
      else set({ error: msg });
    } finally {
      setBusy(null);
    }
  };

  const onFile = (f: File | undefined | null) => {
    if (f) void run("file", () => uploadSource(f, mode));
  };

  const viva = mode === "viva";
  const canBuild = text.trim().length >= 20 && !noKey;
  const steps = viva
    ? ["Load material", "Talk in any language", "Re-drill misses"]
    : ["Load resume", "Answer fast", "Re-drill misses"];

  return (
    <section className={`${styles.card} glass scroll-soft`} aria-label="Load material">
      <div className={styles.inner}>
        <header className={styles.head}>
          <span className="eyebrow">{viva ? "Lab viva · Step 1" : "Placement grill · Step 1"}</span>
          <RevealText
            as="h1"
            className={styles.title}
            resetKey={mode + (rubric ? "r" : "")}
            text={rubric ? "Rubric locked in." : viva ? "What's your viva on?" : "What are we defending?"}
          />
          <RevealText
            as="p"
            className={styles.sub}
            stagger={18}
            resetKey={mode + (rubric ? "r" : "") + "sub"}
            text={
              rubric
                ? "Hit start and talk it through. Every keyword you land lights up live."
                : viva
                  ? "Drop your lab manual, notes or code. The examiner will question you on exactly that."
                  : "Drop your resume, project README or code. Expect pointed follow-ups."
            }
          />
        </header>

        <ServerNotice />

        <AnimatePresence mode="popLayout" initial={false}>
          {rubric ? (
            <motion.div
              key="ready"
              className={styles.ready}
              initial={{ opacity: 0, scale: 0.92, y: 14, filter: "blur(8px)" }}
              animate={{ opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, scale: 0.95, y: -10, filter: "blur(8px)" }}
              transition={SPRING}
            >
              <div className={styles.readyTop}>
                <div className={styles.readyMeta}>
                  <span className={styles.readyEyebrow}>Rubric</span>
                  <strong className={styles.readyTitle}>{rubric.title}</strong>
                </div>
                <button type="button" className="neu-btn" style={{ ["--size" as string]: "36px" }} aria-label="Clear rubric" onClick={() => set({ rubric: null })}>
                  <Icon name="x" size={16} strokeWidth={2.2} />
                </button>
              </div>
              <div className={styles.readyStats}>
                <div>
                  <span className={`dot-num ${styles.big}`}>{String(rubric.keywords.length).padStart(2, "0")}</span>
                  <span className={styles.statLabel}>keywords</span>
                </div>
                <div>
                  <span className={`dot-num ${styles.big}`}>{String(rubric.checkpoints.length).padStart(2, "0")}</span>
                  <span className={styles.statLabel}>checkpoints</span>
                </div>
                <div>
                  <span className={`dot-num ${styles.big}`}>{String(rubric.probes.length).padStart(2, "0")}</span>
                  <span className={styles.statLabel}>probes</span>
                </div>
              </div>
              <div className={styles.readyActions}>
                <Button variant="primary" size="lg" disabled={noKey || serverStatus === "unreachable"} onClick={() => void startSession()}>
                  <Icon name="mic" size={18} />
                  {noKey ? "Key not set" : serverStatus === "unreachable" ? "Server offline" : "Start grilling"}
                </Button>
                <span className={styles.readyHint}>or tap the mic below</span>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="load"
              className={styles.load}
              initial={{ opacity: 0, y: 14, filter: "blur(8px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -10, filter: "blur(8px)" }}
              transition={SPRING}
            >
              <motion.button
                type="button"
                className={styles.drop}
                data-drag={drag ? 1 : 0}
                data-busy={busy === "file" ? 1 : 0}
                disabled={busy !== null || noKey}
                title={noKey ? "Key not set" : undefined}
                aria-label="Upload a file: PDF, code, markdown or text"
                whileHover={busy ? undefined : { scale: 1.012 }}
                whileTap={busy ? undefined : { scale: 0.985 }}
                animate={{ scale: drag ? 1.025 : 1 }}
                transition={{ type: "spring", stiffness: 420, damping: 24 }}
                onClick={() => input.current?.click()}
                onDragEnter={(e) => {
                  e.preventDefault();
                  dragDepth.current += 1;
                  setDrag(true);
                }}
                onDragOver={(e) => e.preventDefault()}
                onDragLeave={() => {
                  dragDepth.current = Math.max(0, dragDepth.current - 1);
                  if (dragDepth.current === 0) setDrag(false);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  dragDepth.current = 0;
                  setDrag(false);
                  onFile(e.dataTransfer.files?.[0]);
                }}
              >
                <svg className={styles.dash} aria-hidden preserveAspectRatio="none">
                  <rect x="1" y="1" />
                </svg>
                <span className={styles.dropIcon}>
                  <Icon name={busy === "file" ? "sparkle" : "upload"} size={22} />
                </span>
                <span className={styles.dropTitle}>{busy === "file" ? "Reading your file…" : drag ? "Let go — we've got it" : "Drop a file here"}</span>
                <span className={styles.dropSub}>PDF, code, markdown or text · or click to browse</span>
                {busy === "file" && <span className={styles.progress} aria-hidden />}
              </motion.button>
              <input ref={input} type="file" className="sr-only" id="src-file" tabIndex={-1} accept={ACCEPT} onChange={(e) => onFile(e.target.files?.[0])} />

              <div className={styles.or}>
                <span>or paste</span>
              </div>

              <div className={styles.paste}>
                <label htmlFor="src-text" className="sr-only">
                  Paste text
                </label>
                <textarea
                  id="src-text"
                  className="scroll-soft"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  rows={3}
                  placeholder={viva ? "A lab procedure, syllabus topic or your own notes…" : "Your resume bullets or project README…"}
                />
                <div className={styles.pasteBar}>
                  <span className={styles.count} data-ok={canBuild ? 1 : 0}>
                    {text.trim().length < 20 && text.length > 0 ? `${20 - text.trim().length} more characters` : text.length ? `${text.trim().length} chars` : ""}
                  </span>
                  <Button variant="primary" size="sm" disabled={busy !== null || !canBuild} onClick={() => run("text", () => uploadSource(text, mode))}>
                    {busy === "text" ? "Building…" : noKey ? "Key not set" : "Build rubric"}
                    {busy !== "text" && <Icon name="arrowRight" size={14} strokeWidth={2.2} />}
                  </Button>
                </div>
              </div>

              <div className={styles.demoRow}>
                <span className={styles.demoText}>No file handy?</span>
                <Button variant="default" size="sm" disabled={busy !== null} onClick={() => run("demo", () => loadDemoRubric(mode))}>
                  <Icon name="sparkle" size={14} />
                  {busy === "demo" ? "Loading…" : viva ? "Use demo viva" : "Use demo resume"}
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <ol className={styles.steps} aria-label="How it works">
          {steps.map((s, i) => (
            <li key={s} className={styles.step} data-done={i === 0 && rubric ? 1 : 0}>
              <span className={styles.stepN}>{i === 0 && rubric ? <Icon name="check" size={11} strokeWidth={2.8} /> : i + 1}</span>
              {s}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
