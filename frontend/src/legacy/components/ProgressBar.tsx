export default function ProgressBar({ pct }: { pct: number | null }) {
  const value = pct === null ? 0 : Math.max(0, Math.min(1, pct));
  const color =
    pct === null
      ? "var(--progress-track-empty)"
      : pct >= 1
        ? "var(--good)"
        : pct >= 0.6
          ? "var(--warn)"
          : "var(--bad)";
  return (
    <div className="progress-track">
      <div className="progress-fill" style={{ width: `${value * 100}%`, background: color }} />
    </div>
  );
}
