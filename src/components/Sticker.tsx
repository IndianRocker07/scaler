export function Sticker({ children, rotate = -3, className = "" }: { children: React.ReactNode; rotate?: number; className?: string }) {
  return (
    <span className={`sticker f-display ${className}`} style={{ transform: `rotate(${rotate}deg)` }}>
      {children}
    </span>
  );
}
