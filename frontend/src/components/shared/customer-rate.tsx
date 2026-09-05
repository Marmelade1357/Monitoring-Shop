import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatCustomerRate, formatNumber } from "@/lib/format";
import type { WeekSummaryItem } from "@/types/api";

export type RateTone = "none" | "good" | "ok" | "bad";

/**
 * Kundenrate = Kunden pro Abschluss (kleiner ist besser). pctCustomerRate = Soll / Ist:
 * ≥ 100 % Soll erreicht, 80–99 % knapp, darunter deutlich drunter.
 */
export function rateTone(
  item: Pick<WeekSummaryItem, "sumQty" | "customerRateGoal" | "pctCustomerRate">
): RateTone {
  if (item.sumQty <= 0 || item.customerRateGoal <= 0 || item.pctCustomerRate === null) return "none";
  if (item.pctCustomerRate >= 1) return "good";
  if (item.pctCustomerRate >= 0.8) return "ok";
  return "bad";
}

const toneClass: Record<RateTone, string> = {
  none: "border-transparent bg-muted text-muted-foreground",
  good: "border-success/30 bg-success/10 text-success",
  ok: "border-warning/30 bg-warning/10 text-warning",
  bad: "border-destructive/30 bg-destructive/10 text-destructive",
};

interface CustomerRateProps {
  item: Pick<WeekSummaryItem, "sumQty" | "customerRate" | "customerRateGoal" | "pctCustomerRate">;
  /** Nur Badge (Tabelle) oder mit Label (Karte). */
  compact?: boolean;
  className?: string;
}

/** "1 : 48 · Soll 1 : 50" als Badge mit Ampelfarbe und Erklärung im Tooltip. */
export function CustomerRate({ item, compact, className }: CustomerRateProps) {
  const tone = rateTone(item);
  const hasGoal = item.customerRateGoal > 0;
  const actual = item.sumQty > 0 && item.customerRate > 0 ? formatCustomerRate(item.customerRate) : "–";
  const goal = hasGoal ? formatCustomerRate(item.customerRateGoal) : "–";

  const explanation =
    item.sumQty <= 0
      ? "Noch keine Abschlüsse in dieser Woche - die Kundenrate lässt sich erst berechnen, wenn mindestens ein Abschluss vorliegt."
      : item.customerRate <= 0
        ? "Die Kundenbasis ist 0. Für eine aussagekräftige Kundenrate muss die Kundenanzahl dieser Woche gepflegt sein."
        : `Ein Abschluss je ${formatNumber(Math.round(item.customerRate))} Kunden im Shop${
            hasGoal
              ? `, Soll ist ein Abschluss je ${formatNumber(Math.round(item.customerRateGoal))} Kunden`
              : ""
          }. Je weniger Kunden pro Abschluss, desto besser.`;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex min-h-8 cursor-help flex-wrap items-center gap-2 rounded-md text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
            className
          )}
          aria-label={`Kundenrate ${actual}${hasGoal ? `, Soll ${goal}` : ""}`}
        >
          {!compact && <span className="text-muted-foreground">Kundenrate</span>}
          <Badge variant="outline" className={cn("tabular-nums", toneClass[tone])}>
            {actual}
          </Badge>
          {hasGoal && <span className="text-muted-foreground tabular-nums">Soll {goal}</span>}
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">{explanation}</TooltipContent>
    </Tooltip>
  );
}
