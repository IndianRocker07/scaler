"use client";
import { useEffect, useRef, type CSSProperties, type ElementType } from "react";

/**
 * Apple-Music-lyrics style word reveal (blur + lift + brightness ramp, staggered).
 * Streaming-safe: when `text` grows, only the newly appended words animate,
 * and their stagger restarts from 0 so long streams never lag.
 * Change `resetKey` to replay the whole line.
 */
export function RevealText({
  text,
  as: Tag = "span",
  className,
  style,
  stagger = 45,
  resetKey,
}: {
  text: string;
  as?: ElementType;
  className?: string;
  style?: CSSProperties;
  /** ms between words */
  stagger?: number;
  resetKey?: string | number;
}) {
  return (
    <Tag className={className} style={style}>
      <Words key={resetKey} text={text} stagger={stagger} />
    </Tag>
  );
}

function Words({ text, stagger }: { text: string; stagger: number }) {
  const words = text.split(/(\s+)/).filter((w) => w.length > 0);
  const seen = useRef(0);
  const base = seen.current;
  useEffect(() => {
    seen.current = words.length;
  });
  return (
    <>
      {words.map((w, i) =>
        /^\s+$/.test(w) ? (
          <span key={i}>{w}</span>
        ) : (
          <span
            key={i}
            className="lyric-in"
            style={{ display: "inline-block", whiteSpace: "pre", animationDelay: `${Math.round((Math.max(0, i - base) / 2) * stagger)}ms` }}
          >
            {w}
          </span>
        ),
      )}
    </>
  );
}
