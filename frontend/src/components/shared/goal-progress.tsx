import { cn } from "cn";
import { formatPercent } from "@/lib/format";

export type GoalTone = "none" | "low" | "mid" | "reached";

/** Semantik der Zielerreichung: < 60 % rot, 60–99 % amber, ≥ 100 % grün. */
export function goalTone(pct: number | null): GoalTone {
  if (pct === null || !Number.isFinite(pct)) return "none";
  if (pct >= 1) return "reached";
  if (pct >= 0.6) return "mid";
  return "low";
}

const fillClass: Record<GoalTone, string> = {
  none: "bg-muted-foreground/30",
  low: "bg-destructive",
  mid: "bg-warning",
  reached: "bg-success",
};

export const goalTextClass: Record<GoalTone, string> = {
  none: "text-muted-foreground",
  low: "text-destructive",
  mid: "text-warning",
  reached: "text-success",
};

interface GoalProgressProps {
  /** Zielerreichung als Verhältnis (0.83 = 83 %), null = kein Ziel gesetzt. */
  pct: number | null;
  label?: string;
  showValue?: boolean;
  size?: "sm" | "md";
  className?: string;
}

export function GoalProgress({ pct, label, showValue = false, size = "md", className }: GoalProgressProps) {
  const tone = goalTone(pct);
  const clamped = pct === null ? 0 : Math.max(0, Math.min(1, pct));
  const valueNow = pct === null ? 0 : Math.round(pct * 100);
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div
        role="progressbar"
        aria-label={label ?? "Zielerreichung"}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={valueNow}
        aria-valuetext={pct === null ? "Kein Ziel gesetzt" : `${valueNow} % des Wochenziels`}
        className={cn(
          "relative w-full overflow-hidden rounded-full bg-muted",
          size === "sm" ? "h-1.5" : "h-2"
        )}
      >
        <div
          className={cn("h-full rounded-full transition-[width] duration-300 ease-out", fillClass[tone])}
          style={{ width: `${clamped * 100}%` }}
        />
      </div>
      {showValue && (
        <span className={cn("shrink-0 text-xs font-semibold tabular-nums", goalTextClass[tone])}>
          {formatPercent(pct)}
        </span>
      )}
    </div>
  );
}
