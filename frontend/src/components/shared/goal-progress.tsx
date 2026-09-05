import { cn } from "cn";
import { formatPercent } from "@/lib/format";

export type GoalTone = "none" | "low" | "mid" | "reached";

/** Offene Ziele bleiben neutral; erst bestätigte Zielerreichung wird grün. */
export function goalTone(pct: number | null): GoalTone {
  if (pct === null || !Number.isFinite(pct)) return "none";
  if (pct >= 1) return "reached";
  if (pct >= 0.6) return "mid";
  return "low";
}

const fillClass: Record<GoalTone, string> = {
  none: "bg-muted-foreground/30",
  low: "bg-foreground/65",
  mid: "bg-foreground/65",
  reached: "bg-success",
};

export const goalTextClass: Record<GoalTone, string> = {
  none: "text-muted-foreground",
  low: "text-foreground",
  mid: "text-foreground",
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
  const finite = pct !== null && Number.isFinite(pct);
  const clamped = finite ? Math.max(0, Math.min(1, pct)) : 0;
  const valueNow = finite ? Math.round(pct * 100) : 0;
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div
        role="progressbar"
        aria-label={label ?? "Zielerreichung"}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(clamped * 100)}
        aria-valuetext={!finite ? "Kein Ziel gesetzt" : `${valueNow} % des Wochenziels`}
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
