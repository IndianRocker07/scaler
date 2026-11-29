"use client";
import { useApp } from "@/lib/store";
import { Window } from "./Window";

export function ErrorToast() {
  const error = useApp((s) => s.error);
  const set = useApp((s) => s.set);
  if (!error) return null;
  return (
    <div style={{ position: "fixed", top: 56, right: 16, zIndex: 60, width: "min(360px, calc(100vw - 32px))" }}>
      <Window title="Oops.exe" tone="alert" onClose={() => set({ error: null })} role="alert">
        <p style={{ margin: 0, fontSize: 18 }}>{error}</p>
      </Window>
    </div>
  );
}
