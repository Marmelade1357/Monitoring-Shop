import { cn } from "cn";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DAY_LABELS, DAY_LABELS_LONG, formatDayMonth } from "@/lib/format";
import { holidayName } from "@/lib/holidays";

interface DayBarsProps {
  quantities: number[];
  dates: string[];
  todayIso: string;
  className?: string;
}

/** Sechs Mini-Balken Mo–Sa mit Wert darunter; heute hervorgehoben, Feiertage markiert. */
export function DayBars({ quantities, dates, todayIso, className }: DayBarsProps) {
  const max = Math.max(1, ...quantities);
  return (
    <ul className={cn("grid grid-cols-6 gap-1", className)} aria-label="Tageswerte Montag bis Samstag">
      {quantities.map((q, i) => {
        const date = dates[i];
        const isToday = date === todayIso;
        const isFuture = date > todayIso;
        const holiday = date ? holidayName(date) : null;
        const height = q === 0 ? 2 : Math.max(4, Math.round((q / max) * 28));
        return (
          <li key={i} className="contents">
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={`${DAY_LABELS_LONG[i]} ${date ? formatDayMonth(date) : ""}: ${q}${holiday ? `, ${holiday}` : ""}`}
                  className={cn(
                    "flex cursor-default flex-col items-center gap-1 rounded-md py-1 outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                    isToday && "bg-primary/6 ring-1 ring-primary/15 ring-inset"
                  )}
                >
                  <div className="flex h-7 items-end">
                    <div
                      className={cn(
                        "w-4 rounded-sm transition-[height] duration-300",
                        q === 0 ? "bg-muted-foreground/25" : isToday ? "bg-primary" : "bg-chart-2",
                        isFuture && "opacity-40"
                      )}
                      style={{ height }}
                    />
                  </div>
                  <span
                    className={cn(
                      "text-[11px] leading-none tabular-nums",
                      isToday ? "font-semibold text-primary" : "text-muted-foreground",
                      holiday && "underline decoration-dotted underline-offset-2"
                    )}
                  >
                    {DAY_LABELS[i]}
                  </span>
                  <span
                    className={cn("text-xs leading-none tabular-nums", q === 0 && "text-muted-foreground/60")}
                  >
                    {q}
                  </span>
                </button>
              </TooltipTrigger>
              <TooltipContent>
                {DAY_LABELS_LONG[i]}
                {date ? `, ${formatDayMonth(date)}` : ""}
                {holiday ? ` · ${holiday}` : ""}
                {isToday ? " · heute" : ""}
              </TooltipContent>
            </Tooltip>
          </li>
        );
      })}
    </ul>
  );
}
