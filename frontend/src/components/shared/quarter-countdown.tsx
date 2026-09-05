import { useEffect, useMemo, useState } from "react";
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
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const { count, quarterEndIso, quarter } = useMemo(() => remainingWorkdaysToQuarterEnd(now), [now]);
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
            "flex min-h-12 cursor-default items-center gap-3 border-l border-border pl-6 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
            className
          )}
        >
          <CalendarClockIcon className="size-4 text-primary" aria-hidden="true" />
          <span className="text-3xl font-semibold leading-none text-primary tabular-nums">{count}</span>
          <span className="flex flex-col leading-none">
            <span className="text-xs font-medium">Werktage bis Quartalsende</span>
            <span className="mt-1 text-xs text-muted-foreground tabular-nums">
              {quarter} · bis {endLabel}
            </span>
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">{tooltip}</TooltipContent>
    </Tooltip>
  );
}
