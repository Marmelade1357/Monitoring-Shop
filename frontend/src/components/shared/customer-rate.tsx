import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatCrPercent } from "@/lib/format";
import type { WeekSummaryItem } from "@/types/api";

export type RateTone = "none" | "good" | "ok" | "bad";

/**
 * Kundenrate (CR) laut Telekom-Glossar: Absatz / (Kunden der Woche / 1,5) * 100 - höher ist
 * besser. Das Ziel wird im Admin-Panel als "1 : N" gepflegt und auf dieselbe Einheit
 * umgerechnet (customerRateGoalPercent). pctCustomerRate = Ist / Soll: ≥ 100 % Soll
 * erreicht, 80–99 % knapp, darunter deutlich drunter.
 */
export function rateTone(
  item: Pick<WeekSummaryItem, "sumQty" | "customerRateGoalPercent" | "pctCustomerRate">
): RateTone {
  if (item.sumQty <= 0 || item.customerRateGoalPercent === null || item.pctCustomerRate === null) return "none";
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
  item: Pick<WeekSummaryItem, "sumQty" | "customerRate" | "customerRateGoalPercent" | "pctCustomerRate">;
  /** Nur Badge (Tabelle) oder mit Label (Karte). */
  compact?: boolean;
  className?: string;
}

/** "4,5 % · Soll 5 %" als Badge mit Ampelfarbe und Erklärung im Tooltip. */
export function CustomerRate({ item, compact, className }: CustomerRateProps) {
  const tone = rateTone(item);
  const hasGoal = item.customerRateGoalPercent !== null;
  const actual = item.sumQty > 0 && item.customerRate !== null ? formatCrPercent(item.customerRate) : "–";
  const goal = hasGoal ? formatCrPercent(item.customerRateGoalPercent) : "–";

  const explanation =
    item.sumQty <= 0
      ? "Noch keine Abschlüsse in dieser Woche - die Kundenrate lässt sich erst berechnen, wenn mindestens ein Abschluss vorliegt."
      : item.customerRate === null
        ? "Die Kundenanzahl dieser Woche ist nicht gepflegt. Für eine aussagekräftige Kundenrate muss sie eingetragen sein."
        : `${actual} der Kunden im Shop haben zu einem Abschluss geführt${
            hasGoal ? `, Soll sind ${goal}` : ""
          }. Je höher die Kundenrate, desto besser.`;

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
