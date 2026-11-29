"use client";
import { useEffect } from "react";
import { useApp, hydrateFromStorage } from "@/lib/store";
import { TopBar } from "@/components/TopBar";
import { VoiceDock } from "@/components/VoiceDock";
import { UploadPanel } from "@/components/UploadPanel";
import { HowItWorks } from "@/components/HowItWorks";
import { KeywordHUD } from "@/components/KeywordHUD";
import { Transcript } from "@/components/Transcript";
import { ExaminerCaption } from "@/components/ExaminerCaption";
import { BridgeCard } from "@/components/BridgeCard";
import { Scorecard } from "@/components/Scorecard";
import { FlashGrill } from "@/components/FlashGrill";
import { UpgradeSheet } from "@/components/UpgradeSheet";
import { ErrorToast } from "@/components/ErrorToast";

export default function Page() {
  const mode = useApp((s) => s.mode);
  const phase = useApp((s) => s.phase);
  const flash = useApp((s) => s.flash);

  useEffect(() => {
    hydrateFromStorage();
  }, []);
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") (window as unknown as { __app?: typeof useApp }).__app = useApp;
  }, []);
  useEffect(() => {
    document.documentElement.dataset.mode = mode;
  }, [mode]);

  return (
    <div className="app">
      <TopBar />
      <main className="desktop" key={mode} id="desktop">
        <div className="desktop-inner">
          {phase === "setup" && (
            <>
              <div className="span-7">
                <UploadPanel />
              </div>
              <div className="span-5">
                <HowItWorks />
              </div>
              <div className="span-12">
                <KeywordHUD title="Rubric.hud" />
              </div>
            </>
          )}

          {(phase === "connecting" || phase === "live") && (
            <>
              <div className="span-12">
                <KeywordHUD />
              </div>
              <div className="span-8" style={{ position: "relative" }}>
                <Transcript />
                <BridgeCard />
              </div>
              <div className="span-4">
                <ExaminerCaption />
              </div>
            </>
          )}

          {phase === "scorecard" && (
            <div className="span-12" style={{ display: "contents" }}>
              <Scorecard />
            </div>
          )}

          {phase === "flash" && (
            <>
              <div className="span-12">
                <FlashGrill />
              </div>
              <div className="span-8">
                <KeywordHUD title="Targets.hud" filterIds={flash?.targetIds ?? []} />
              </div>
              <div className="span-4">
                <ExaminerCaption />
              </div>
            </>
          )}
        </div>
      </main>
      <VoiceDock />
      <UpgradeSheet />
      <ErrorToast />
    </div>
  );
}
