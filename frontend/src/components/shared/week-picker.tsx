import { useState } from "react";
import { CalendarDaysIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDateRange, formatWeekLabel } from "@/lib/format";
import { currentIsoWeek, shiftIsoWeek, weekDatesOf } from "@/lib/iso-week";
import { isSameWeek, useWeekParam, type IsoWeekRef } from "@/lib/week-params";

interface WeekPickerProps {
  className?: string;
  /** Anzahl vergangener Wochen in der Schnellauswahl. */
  historyWeeks?: number;
  /** Anzahl kommender Wochen in der Schnellauswahl. 0 = Zukunft gesperrt. */
  upcomingWeeks?: number;
}

/**
 * Wochen-Navigation: ‹ › + Label + Schnellauswahl (Popover) + "Heute".
 * Liest/schreibt den gemeinsamen `?kw=`-Parameter (siehe lib/week-params.ts).
 * Touch-Ziele ≥ 44 px auf Mobil, kompakter auf Desktop. Tastatur: ← → über die Buttons.
 */
export function WeekPicker({ className, historyWeeks = 12, upcomingWeeks = 0 }: WeekPickerProps) {
  const { week, setWeek, shift, isCurrent, isFuture, goToCurrent } = useWeekParam();
  const [open, setOpen] = useState(false);
  const dates = weekDatesOf(week.isoYear, week.isoWeek);
  const now = currentIsoWeek();

  const nextLocked = upcomingWeeks === 0 && (isCurrent || isFuture);

  const options: IsoWeekRef[] = Array.from({ length: upcomingWeeks + historyWeeks }, (_, i) =>
    shiftIsoWeek(now.isoYear, now.isoWeek, upcomingWeeks - i)
  );

  return (
    <div
      className={cn("flex max-w-full flex-wrap items-center gap-1", className)}
      role="group"
      aria-label="Kalenderwoche wählen"
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="outline"
            size="icon"
            className="size-11 md:size-8"
            onClick={() => shift(-1)}
            aria-label="Vorherige Woche"
          >
            <ChevronLeftIcon />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Vorherige Woche</TooltipContent>
      </Tooltip>

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className="h-11 min-w-44 justify-start gap-2 px-3 md:h-8"
            aria-label={`${formatWeekLabel(week.isoYear, week.isoWeek)}, ${formatDateRange(dates)}. Woche wählen`}
          >
            <CalendarDaysIcon className="text-muted-foreground" />
            <span className="flex flex-col items-start leading-none md:flex-row md:items-baseline md:gap-2">
              <span className="text-sm font-semibold">{formatWeekLabel(week.isoYear, week.isoWeek)}</span>
              <span className="text-xs text-muted-foreground tabular-nums">{formatDateRange(dates)}</span>
            </span>
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72 p-1">
          <ul className="max-h-80 overflow-y-auto" aria-label="Kalenderwochen">
            {options.map((opt) => {
              const optDates = weekDatesOf(opt.isoYear, opt.isoWeek);
              const active = isSameWeek(opt, week);
              const current = isSameWeek(opt, now);
              return (
                <li key={`${opt.isoYear}-${opt.isoWeek}`}>
                  <button
                    type="button"
                    aria-current={active ? "true" : undefined}
                    onClick={() => {
                      setWeek(opt);
                      setOpen(false);
                    }}
                    className={cn(
                      "flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none",
                      active && "bg-primary/10 text-primary hover:bg-primary/15"
                    )}
                  >
                    <span className="font-medium">
                      {formatWeekLabel(opt.isoYear, opt.isoWeek)}
                      {current && (
                        <span className="ml-2 text-xs font-normal text-muted-foreground">aktuell</span>
                      )}
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {formatDateRange(optDates)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </PopoverContent>
      </Popover>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="outline"
            size="icon"
            className="size-11 md:size-8"
            onClick={() => shift(1)}
            disabled={nextLocked}
            aria-label="Nächste Woche"
          >
            <ChevronRightIcon />
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          {nextLocked ? "Zukünftige Wochen sind nicht verfügbar" : "Nächste Woche"}
        </TooltipContent>
      </Tooltip>

      {!isCurrent && (
        <Button variant="ghost" className="h-11 md:h-8" onClick={goToCurrent}>
          Heute
        </Button>
      )}
    </div>
  );
}
