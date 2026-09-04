import { useMemo } from "react";
import { CalendarClockIcon } from "lucide-react";
import { cn } from "cn";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDayMonth } from "@/lib/format";
import { remainingWorkdaysToQuarterEnd } from "@/lib/holidays";

interface QuarterCountdownProps {
  variant?: "header" | "card";
  className?: string;
}

/**
 * Verbleibende Werktage (Mo–Sa, ohne NRW-Feiertage, inkl. heute) bis zum Quartalsende.
 * Fachlich eine Kern-Kennzahl - deshalb große Zahl, nicht Nebeninfo.
 * Als Button umgesetzt, damit der Tooltip auch per Tastatur/Touch erreichbar ist.
 */
export function QuarterCountdown({ variant = "header", className }: QuarterCountdownProps) {
  const { count, quarterEndIso, quarter } = useMemo(() => remainingWorkdaysToQuarterEnd(new Date()), []);
  const endLabel = formatDayMonth(quarterEndIso);
  const tooltip = `Werktage Montag bis Samstag ohne gesetzliche Feiertage in NRW, heute eingeschlossen. ${quarter} endet am ${endLabel}.`;
  const label = `Noch ${count} Werktage bis ${quarter}-Ende am ${endLabel}`;

  if (variant === "card") {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={label}
            className={cn(
              "flex cursor-default items-center gap-3 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
              className
            )}
          >
            <CalendarClockIcon className="size-5 shrink-0 text-primary" aria-hidden="true" />
            <span className="flex flex-col leading-none">
              <span className="text-xs font-medium text-muted-foreground">Werktage bis Quartalsende</span>
              <span className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-semibold text-primary tabular-nums">{count}</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {quarter} · bis {endLabel}
                </span>
              </span>
            </span>
          </button>
        </TooltipTrigger>
        <TooltipContent className="max-w-64">{tooltip}</TooltipContent>
      </Tooltip>
    );
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className={cn(
            "flex cursor-default items-center gap-2 rounded-full border border-primary/20 bg-primary/5 py-1 pr-3 pl-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
            className
          )}
        >
          <CalendarClockIcon className="size-4 text-primary" aria-hidden="true" />
          <span className="text-xl font-semibold leading-none text-primary tabular-nums">{count}</span>
          <span className="flex flex-col leading-none">
            <span className="text-[11px] font-medium">Werktage bis Quartalsende</span>
            <span className="text-[10px] text-muted-foreground tabular-nums">
              {quarter} · bis {endLabel}
            </span>
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">{tooltip}</TooltipContent>
    </Tooltip>
  );
}
