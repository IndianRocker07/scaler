export function CheckerBar({
  value, color, animated, label, height,
}: { value: number; color?: string; animated?: boolean; label: string; height?: number }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div
      className="checker"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      data-anim={animated ? 1 : 0}
      style={{ ...(height ? { height } : null), ...(color ? ({ "--c": color } as React.CSSProperties) : null) }}
    >
      <i style={{ width: `${pct}%` }} />
    </div>
  );
}
