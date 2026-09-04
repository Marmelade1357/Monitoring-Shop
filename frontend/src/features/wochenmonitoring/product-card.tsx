import { CircleCheckIcon, InfoIcon } from "lucide-react";
import { cn } from "cn";
import { Card } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { CustomerRate } from "@/components/shared/customer-rate";
import { DayBars } from "@/components/shared/day-bars";
import { GoalProgress, goalTextClass, goalTone } from "@/components/shared/goal-progress";
import { formatNumber, formatPercent } from "@/lib/format";
import type { WeekSummaryItem } from "@/types/api";

interface ProductCardProps {
  item: WeekSummaryItem;
  dates: string[];
  todayIso: string;
  className?: string;
}

/** Produktkarte im Wochenmonitoring: Ist/Ziel groß, Fortschritt, Tagesbalken, Rest + Kundenrate. */
export function ProductCard({ item, dates, todayIso, className }: ProductCardProps) {
  const tone = goalTone(item.pctTarget);
  const hasTarget = item.targetQty > 0;
  const reached = hasTarget && item.remainingToTarget <= 0;

  return (
    <Card
      className={cn(
        "gap-3 px-4 py-3 transition-colors",
        reached && "border-success/40 bg-success/[0.04]",
        className
      )}
      aria-label={`${item.name}: ${item.sumQty} von ${item.targetQty}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1.5">
          <h3 className="truncate text-sm font-semibold" title={item.name}>
            {item.name}
          </h3>
          {item.isComputed && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button type="button" className="shrink-0 text-muted-foreground hover:text-foreground" aria-label="Hinweis zur Berechnung">
                  <InfoIcon className="size-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Enthält automatisch Erstkarte PK und Zweitkarte PK.</TooltipContent>
            </Tooltip>
          )}
        </div>
        <div className="flex shrink-0 items-baseline gap-1 tabular-nums">
          <span className={cn("text-2xl font-semibold leading-none tracking-tight", reached && "text-success")}>
            {formatNumber(item.sumQty)}
          </span>
          {hasTarget && <span className="text-sm text-muted-foreground">/ {formatNumber(item.targetQty)}</span>}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <GoalProgress pct={item.pctTarget} label={`${item.name}: Zielerreichung`} className="flex-1" />
        <span className={cn("w-11 shrink-0 text-right text-xs font-semibold tabular-nums", goalTextClass[tone])}>
          {hasTarget ? formatPercent(item.pctTarget) : "–"}
        </span>
      </div>

      <DayBars quantities={item.dayQuantities} dates={dates} todayIso={todayIso} />

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
        {!hasTarget ? (
          <span className="text-muted-foreground">Kein Wochenziel gesetzt</span>
        ) : reached ? (
          <span className="inline-flex items-center gap-1 font-medium text-success">
            <CircleCheckIcon className="size-3.5" aria-hidden="true" />
            Ziel erreicht
          </span>
        ) : (
          <span className="text-muted-foreground">
            Noch <span className="font-semibold text-foreground tabular-nums">{formatNumber(item.remainingToTarget)}</span> bis Ziel
          </span>
        )}
        <CustomerRate item={item} compact />
      </div>
    </Card>
  );
}
