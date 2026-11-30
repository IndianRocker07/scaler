"use client";
import { useApp } from "@/lib/store";
import { RELAY_HOST } from "@/lib/api";
import { recheckServer } from "@/lib/health";
import styles from "./ServerNotice.module.css";

/** Small flat pill-card explaining why voice is unavailable. Renders nothing when the server is fine. */
export function ServerNotice() {
  const server = useApp((s) => s.server);
  if (server.status === "ok" || server.status === "checking") return null;

  if (server.status === "no_key") {
    return (
      <div className={styles.notice} data-kind="no_key" role="status">
        <span className={styles.dot} aria-hidden />
        <p className={styles.text}>
          <strong>Voice is off</strong> — SARVAM_API_KEY not set on the server. Add it to <code>.env</code> (see <code>.env.example</code>) and restart. Demo rubrics still work.
        </p>
      </div>
    );
  }

  return (
    <div className={styles.notice} data-kind="unreachable" role="status">
      <span className={styles.dot} data-pulse={server.retrying ? 1 : 0} aria-hidden />
      <p className={styles.text}>
        {server.retrying ? (
          <>
            <strong>Connecting to the examiner server…</strong> waking it up, this can take a few seconds.
          </>
        ) : (
          <>
            <strong>Can&apos;t reach the examiner server</strong> at {RELAY_HOST}. Is the relay running?
          </>
        )}
      </p>
      <button type="button" className={styles.retry} onClick={() => void recheckServer(true)}>
        Retry
      </button>
    </div>
  );
}
