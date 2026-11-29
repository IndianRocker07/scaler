import { useId } from "react";

export type WindowTone = "default" | "focus" | "sticky" | "alert";

export function Window({
  title, tone = "default", status, actions, className = "", style, children, bodyClassName = "", onClose, role, ariaLive,
}: {
  title: string;
  tone?: WindowTone;
  status?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
  bodyClassName?: string;
  onClose?: () => void;
  role?: string;
  ariaLive?: "polite" | "assertive";
}) {
  const id = useId();
  return (
    <section className={`win ${className}`} data-tone={tone} style={style} aria-labelledby={id} role={role} aria-live={ariaLive}>
      <div className="bar">
        {onClose ? (
          <button className="box" onClick={onClose} aria-label={`Close ${title}`} style={{ cursor: "pointer", padding: 0 }} />
        ) : (
          <span className="box" aria-hidden />
        )}
        <h2 id={id} className="bar-title f-display" style={{ margin: 0, fontWeight: 400 }}>{title}</h2>
        {actions ? <span style={{ display: "flex", gap: 6 }}>{actions}</span> : <span className="box zoom" aria-hidden />}
      </div>
      <div className={`win-body ${bodyClassName}`}>{children}</div>
      {status ? <div className="win-status f-mono">{status}</div> : null}
    </section>
  );
}
