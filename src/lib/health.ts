"use client";
import { useEffect } from "react";
import { checkHealth } from "./api";
import { useApp } from "./store";

const POLL_MS = 3000;
const POLL_MAX_MS = 60_000;

let pollTimer: ReturnType<typeof setTimeout> | null = null;
let pollStart = 0;
let inflight = false;

function stopPolling() {
  if (pollTimer) clearTimeout(pollTimer);
  pollTimer = null;
}

/** Probe the relay; when unreachable keep retrying every ~3s for up to ~60s. */
export async function recheckServer(manual = false): Promise<void> {
  if (inflight) return;
  inflight = true;
  if (manual) { stopPolling(); pollStart = 0; }
  const cur = useApp.getState().server;
  if (cur.status === "unreachable" || cur.status === "checking") useApp.setState({ server: { status: cur.status, keys: cur.keys, retrying: true } });
  const info = await checkHealth();
  inflight = false;
  if (info.status !== "unreachable") {
    stopPolling();
    pollStart = 0;
    useApp.setState({ server: info });
    return;
  }
  if (!pollStart) pollStart = Date.now();
  const keepGoing = Date.now() - pollStart < POLL_MAX_MS;
  useApp.setState({ server: { status: "unreachable", retrying: keepGoing } });
  stopPolling();
  if (keepGoing) pollTimer = setTimeout(() => void recheckServer(), POLL_MS);
}

/** Mount once on the page: check on load and on window focus. */
export function useServerHealth() {
  useEffect(() => {
    void recheckServer();
    const onFocus = () => void recheckServer();
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      stopPolling();
    };
  }, []);
}
