"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useServerHealth } from "@/lib/health";
import { useApp, hydrateFromStorage, type SessionPhase } from "@/lib/store";
import { TopBar } from "@/components/TopBar";
import { ChecklistPanel } from "@/components/ChecklistPanel";
import { ConversationPanel } from "@/components/ConversationPanel";
import { InsightsPanel } from "@/components/InsightsPanel";
import { VoiceControl } from "@/components/VoiceControl";
import { SiriGlow } from "@/components/SiriGlow";
import { UploadPanel } from "@/components/UploadPanel";
import { Scorecard } from "@/components/Scorecard";
import { FlashGrill } from "@/components/FlashGrill";
import { UpgradeSheet } from "@/components/UpgradeSheet";
import { ErrorToast } from "@/components/ErrorToast";
import styles from "./page.module.css";

type Center = "setup" | "live" | "scorecard" | "flash";
const centerFor = (p: SessionPhase): Center => (p === "connecting" || p === "live" ? "live" : p);

function CenterStage({ kind }: { kind: Center }) {
  switch (kind) {
    case "setup":
      return <UploadPanel />;
    case "live":
      return <ConversationPanel />;
    case "scorecard":
      return <Scorecard />;
    case "flash":
      return <FlashGrill />;
  }
}

export default function Page() {
  const mode = useApp((s) => s.mode);
  const phase = useApp((s) => s.phase);
  const [drawer, setDrawer] = useState<null | "left" | "right">(null);
  const center = centerFor(phase);

  useServerHealth();
  useEffect(() => {
    hydrateFromStorage();
  }, []);
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") (window as unknown as { __app?: typeof useApp }).__app = useApp;
  }, []);
  useEffect(() => {
    document.documentElement.dataset.mode = mode;
  }, [mode]);
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer]);

  const toggle = (d: "left" | "right") => setDrawer((cur) => (cur === d ? null : d));

  return (
    <MotionConfig reducedMotion="user">
      <div className={styles.shell} data-phase={phase}>
        <TopBar />

        <div className={styles.chips} role="toolbar" aria-label="Panels">
          <button type="button" className={`${styles.chip} press`} aria-expanded={drawer === "left"} aria-controls="panel-left" onClick={() => toggle("left")}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="m4 7 2 2 4-4M4 16l2 2 4-4M14 7h6M14 16h6" />
            </svg>
            Checklist
          </button>
          <button type="button" className={`${styles.chip} press`} aria-expanded={drawer === "right"} aria-controls="panel-right" onClick={() => toggle("right")}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 3.5c.6 4.3 2.4 6.3 7.5 7.5-5.1 1.2-6.9 3.2-7.5 8.5-.6-5.3-2.4-7.3-7.5-8.5 5.1-1.2 6.9-3.2 7.5-7.5Z" />
            </svg>
            Insights
          </button>
        </div>

        <main className={styles.bento}>
          <aside id="panel-left" className={`${styles.cell} ${styles.left}`} data-open={drawer === "left" ? 1 : 0} aria-label="Checklist">
            <ChecklistPanel />
          </aside>

          <section className={`${styles.cell} ${styles.center}`} aria-label="Session">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={center}
                className={styles.stage}
                initial={{ opacity: 0, scale: 0.975, y: 10, filter: "blur(10px)" }}
                animate={{ opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, scale: 0.985, y: -8, filter: "blur(8px)", transition: { duration: 0.18, ease: [0.65, 0, 0.35, 1] } }}
                transition={{ type: "spring", stiffness: 260, damping: 28 }}
              >
                <CenterStage kind={center} />
              </motion.div>
            </AnimatePresence>
          </section>

          <aside id="panel-right" className={`${styles.cell} ${styles.right}`} data-open={drawer === "right" ? 1 : 0} aria-label="Insights">
            <InsightsPanel />
          </aside>

          {drawer && <button type="button" className={styles.scrim} aria-label="Close panel" onClick={() => setDrawer(null)} />}
        </main>

        <div className={styles.dock}>
          <VoiceControl />
        </div>
      </div>

      <SiriGlow />
      <UpgradeSheet />
      <ErrorToast />
    </MotionConfig>
  );
}
