"use client";
import { useSyncExternalStore, type ReactNode } from "react";
import { motion } from "motion/react";
import { useApp } from "@/lib/store";
import { startFlashGrill } from "@/lib/session";
import { Button } from "./Button";
import { Icon, type IconName } from "./ui/Icon";
import { RevealText } from "./ui/RevealText";
import { TickDial } from "./ui/TickDial";
import { CountUp } from "./ui/CountUp";
import styles from "./Scorecard.module.css";

const item = {
  hidden: { opacity: 0, y: 12, filter: "blur(6px)" },
  show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { type: "spring", stiffness: 300, damping: 28 } },
} as const;
const list = { hidden: {}, show: { transition: { staggerChildren: 0.05, delayChildren: 0.05 } } } as const;

const SHORT = "(max-height: 820px)";
function subscribeShort(cb: () => void) {
  const mq = window.matchMedia(SHORT);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
function useCompact() {
  return useSyncExternalStore(subscribeShort, () => window.matchMedia(SHORT).matches, () => false);
}

function Tile({
  label,
  value,
  of,
  sub,
  icon,
  hue,
  flag,
}: {
  label: string;
  value: number;
  of?: number;
  sub?: string;
  icon: IconName;
  hue: "mint" | "peri" | "pink" | "neutral";
  flag?: boolean;
}) {
  return (
    <motion.div variants={item} className={styles.tile}>
      <div className={styles.tileHead}>
        <span className={styles.chipIcon} data-hue={hue}>
          <Icon name={icon} size={13} strokeWidth={2.2} />
        </span>
        <span className={styles.tileLabel}>{label}</span>
      </div>
      <div className={styles.tileBody}>
        <span className={styles.tileVal} data-flag={flag ? 1 : undefined}>
          <CountUp value={value} />
          {of != null && <span className={styles.of}>/{of}</span>}
        </span>
        {sub && <span className={styles.sub}>{sub}</span>}
      </div>
    </motion.div>
  );
}

function Group({
  title,
  count,
  tone,
  empty,
  children,
  total,
}: {
  title: string;
  count: number;
  tone: "miss" | "hit";
  empty: string;
  children: ReactNode;
  total: number;
}) {
  return (
    <motion.section variants={item} className={styles.group} aria-label={title}>
      <div className={styles.groupHead}>
        <span className={styles.groupTitle}>{title}</span>
        {count > 0 && (
          <span className={styles.count} data-tone={tone}>
            {count}
          </span>
        )}
      </div>
      <ul className={styles.chips}>
        {total === 0 && <li className={styles.empty}>{empty}</li>}
        {children}
      </ul>
    </motion.section>
  );
}

export function Scorecard() {
  const compact = useCompact();
  const maxChips = compact ? 3 : 6;
  const sc = useApp((s) => s.scorecard);
  const rubric = useApp((s) => s.rubric);
  const plan = useApp((s) => s.plan);
  const mode = useApp((s) => s.mode);
  const setMode = useApp((s) => s.setMode);
  const set = useApp((s) => s.set);
  const resetSession = useApp((s) => s.resetSession);

  if (!sc) {
    return (
      <section className={`${styles.card} glass`} aria-busy="true">
        <div className={styles.loading}>
          <span className={styles.spinner} aria-hidden />
          <RevealText as="p" text="Scoring your session…" />
        </div>
      </section>
    );
  }

  const label = (id: string) => rubric?.keywords.find((k) => k.id === id)?.canonical ?? id.replace(/[-_]+/g, " ");
  const missed = [...sc.keywordsMissed, ...sc.keywordsFlagged.filter((id) => !sc.keywordsMissed.includes(id))];
  const mins = Math.max(1, Math.round(sc.durationMs / 60000));
  const topFillers = Object.entries(sc.metrics.fillers).sort((a, b) => b[1] - a[1]).slice(0, 2);
  const fillerSub = topFillers.map(([w, n]) => `${w} ${n}`).join(" · ");
  const pct = Math.round(sc.hitRate * 100);
  const headline = pct >= 80 ? "Examiner-proof." : pct >= 50 ? "Solid. A few gaps left." : pct > 0 ? "Let's tighten this up." : "Warm-up done. Now for real.";
  const chipDelay = (i: number) => ({ animationDelay: `${0.3 + i * 0.04}s` });

  const renderChips = (ids: string[], state: "miss" | "flag" | "hit") => {
    const shown = ids.slice(0, maxChips);
    const more = ids.length - shown.length;
    return (
      <>
        {shown.map((id, i) => {
          const st = state === "miss" && sc.keywordsFlagged.includes(id) ? "flag" : state;
          return (
            <li key={id} className={styles.chip} data-state={st} style={chipDelay(i)}>
              {st === "flag" ? <Icon name="alert" size={12} strokeWidth={2.4} /> : st === "hit" ? <Icon name="check" size={12} strokeWidth={2.8} /> : <span className={styles.dotIdle} />}
              {label(id)}
            </li>
          );
        })}
        {more > 0 && (
          <li className={styles.more} style={chipDelay(shown.length)}>
            +{more} more
          </li>
        )}
      </>
    );
  };

  return (
    <section className={`${styles.card} glass`} data-compact={compact ? 1 : undefined} aria-label="Session scorecard">
      <motion.div className={styles.inner} variants={list} initial="hidden" animate="show">
        <header className={styles.head}>
          <span className="eyebrow">
            Session report · {mins} min · {mode === "viva" ? "Viva" : "Placement"}
          </span>
          <RevealText as="h1" className={styles.title} text={headline} />
        </header>

        <div className={styles.hero}>
          <motion.div variants={item} className={styles.dialTile}>
            <TickDial value={sc.hitRate} width={compact ? 168 : 220} label="Weighted keyword hit rate">
              <span className={styles.pct}>
                <CountUp value={pct} />
                <span className={styles.pctSign}>%</span>
              </span>
            </TickDial>
            <span className={styles.dialLabel}>Keyword hit rate</span>
          </motion.div>
          <div className={styles.tiles}>
            <Tile label="Checkpoints" value={sc.checkpointsCovered} of={sc.checkpointsTotal} icon="check" hue="mint" />
            <Tile label="Fillers" value={sc.metrics.fillerCount} sub={fillerSub || undefined} icon="text" hue="peri" flag={sc.metrics.fillerCount > 8} />
            <Tile label="Pauses" value={sc.metrics.hesitationPauses} icon="mic" hue="neutral" />
            <Tile label="Bridges" value={sc.metrics.bridgesShown} icon="sparkle" hue="pink" />
          </div>
        </div>

        <div className={styles.groups}>
          <Group title="Missed or misused" count={missed.length} total={missed.length} tone="miss" empty="Nothing missed. Clean run.">
            {renderChips(missed, "miss")}
          </Group>
          <Group title="You nailed" count={sc.keywordsHit.length} total={sc.keywordsHit.length} tone="hit" empty="No keywords landed this time.">
            {renderChips(sc.keywordsHit, "hit")}
          </Group>
        </div>

        <motion.div variants={item} className={styles.actions}>
          <Button
            variant="primary"
            size={compact ? "md" : "lg"}
            disabled={missed.length === 0}
            onClick={() => startFlashGrill().catch((e) => set({ error: e instanceof Error ? e.message : "Flash-Grill could not start." }))}
          >
            <Icon name="flame" size={17} />
            Start Flash-Grill
            {missed.length > 0 && <span className={styles.flashBadge}>{Math.min(missed.length, 10)}</span>}
          </Button>
          {mode === "viva" && plan === "free" && (
            <Button size={compact ? "md" : "lg"} onClick={() => setMode("placement")}>
              <Icon name="bolt" size={15} />
              Try Placement
            </Button>
          )}
          <Button size={compact ? "md" : "lg"} onClick={resetSession}>
            <Icon name="refresh" size={16} />
            New session
          </Button>
        </motion.div>
      </motion.div>
    </section>
  );
}
