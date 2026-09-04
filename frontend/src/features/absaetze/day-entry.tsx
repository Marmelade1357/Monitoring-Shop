import { useMemo, useState } from "react";
import { CircleCheckIcon, InfoIcon, TableIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { CategorySection, useCollapsedCategories } from "@/components/shared/category-section";
import type { CellStatus } from "@/components/shared/number-cell";
import { Stepper } from "@/components/shared/stepper";
import { formatDateRange, formatNumber } from "@/lib/format";
import { defaultDayIndex, type WeekDay } from "@/lib/week-days";
import type { HistoryItem, WeekSummaryItem } from "@/types/api";
import { cellKey } from "./use-absaetze";
import { WeekGrid } from "./week-grid";

export interface DayEntryProps {
  days: WeekDay[];
  items: HistoryItem[];
  teamByProductId: Map<number, WeekSummaryItem>;
  teamLoaded: boolean;
  statusOf: (key: string) => CellStatus;
  onIncrement: (productId: number, dayIndex: number, delta: number) => void;
  onSet: (productId: number, dayIndex: number, quantity: number) => void;
  className?: string;
}

/**
 * Mobile Tages-Erfassung: ein Tag auswählen, dann pro Produkt −/+ tippen.
 * Große Touch-Ziele, Kategorien klappbar, „Wochenansicht" als Sheet mit dem Desktop-Grid.
 */
export function DayEntry({
  days,
  items,
  teamByProductId,
  teamLoaded,
  statusOf,
  onIncrement,
  onSet,
  className,
}: DayEntryProps) {
  const [dayIndex, setDayIndex] = useState(() => defaultDayIndex(days));
  const day = days[dayIndex] ?? days[0];
  const { isCollapsed, toggle } = useCollapsedCategories();

  const groups = useMemo(() => {
    const out: { name: string; items: HistoryItem[]; dayTotal: number }[] = [];
    const byName = new Map<string, (typeof out)[number]>();
    for (const item of items) {
      let g = byName.get(item.groupName);
      if (!g) {
        g = { name: item.groupName, items: [], dayTotal: 0 };
        byName.set(item.groupName, g);
        out.push(g);
      }
      g.items.push(item);
      g.dayTotal += item.dayQuantities[dayIndex] ?? 0;
    }
    return out;
  }, [items, dayIndex]);

  const dayTotal = groups.reduce((acc, g) => acc + g.dayTotal, 0);

  return (
    <div className={cn("space-y-4", className)}>
      {/* Tagesleiste */}
      <ToggleGroup
        type="single"
        variant="outline"
        spacing={0}
        value={String(dayIndex)}
        onValueChange={(v) => v && setDayIndex(Number(v))}
        className="w-full"
        aria-label="Tag wählen"
      >
        {days.map((d) => (
          <ToggleGroupItem
            key={d.date}
            value={String(d.index)}
            disabled={d.isFuture}
            aria-label={`${d.longLabel} ${d.dayMonth}${d.isToday ? ", heute" : ""}${d.holiday ? `, ${d.holiday}` : ""}`}
            className={cn(
              "h-12 flex-1 flex-col gap-0 px-0 leading-none data-[state=on]:bg-primary data-[state=on]:text-primary-foreground",
              d.isToday && "data-[state=off]:text-primary"
            )}
          >
            <span className="text-sm font-semibold">{d.label}</span>
            <span className="text-[10px] opacity-80 tabular-nums">{d.dayMonth}</span>
            {d.holiday && <span className="absolute top-1 right-1 size-1.5 rounded-full bg-warning" aria-hidden="true" />}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      {day?.holiday && (
        <p className="text-xs text-muted-foreground">
          <span className="font-medium text-warning">{day.holiday}</span> – gesetzlicher Feiertag in NRW.
        </p>
      )}

      {/* Produktliste */}
      {groups.map((group) => (
        <CategorySection
          key={group.name}
          name={group.name}
          count={group.items.length}
          open={!isCollapsed(group.name)}
          onToggle={() => toggle(group.name)}
          meta={group.dayTotal > 0 ? <span className="font-semibold text-foreground">{formatNumber(group.dayTotal)}</span> : undefined}
        >
          <ul className="divide-y overflow-hidden rounded-xl border bg-card">
            {group.items.map((item) => {
              const key = cellKey(item.productId, dayIndex);
              const team = teamLoaded ? teamByProductId.get(item.productId) : undefined;
              const value = item.dayQuantities[dayIndex] ?? 0;
              return (
                <li key={item.productId} className="flex items-center gap-3 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-medium">{item.name}</span>
                      {item.isComputed && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button type="button" className="text-muted-foreground" aria-label="Hinweis zur Berechnung">
                              <InfoIcon className="size-3.5" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>Enthält automatisch Erstkarte PK und Zweitkarte PK.</TooltipContent>
                        </Tooltip>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground tabular-nums">
                      <span className="shrink-0">
                        Woche <span className="font-medium text-foreground">{formatNumber(item.total)}</span>
                      </span>
                      {team && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="shrink-0">Team {formatNumber(team.sumQty)}</span>
                          {team.targetQty > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              {team.remainingToTarget <= 0 ? (
                                <span className="inline-flex shrink-0 items-center gap-0.5 text-success">
                                  <CircleCheckIcon className="size-3" aria-hidden="true" /> Ziel erreicht
                                </span>
                              ) : (
                                <span className="shrink-0">noch {formatNumber(team.remainingToTarget)}</span>
                              )}
                            </>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                  <Stepper
                    value={value}
                    status={statusOf(key)}
                    ariaLabel={`${item.name}, ${day?.longLabel ?? ""}`}
                    onChange={(next) => {
                      const delta = next - value;
                      if (Math.abs(delta) === 1) onIncrement(item.productId, dayIndex, delta);
                      else onSet(item.productId, dayIndex, next);
                    }}
                  />
                </li>
              );
            })}
          </ul>
        </CategorySection>
      ))}

      {/* Sticky Fußleiste über der Bottom-Nav */}
      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 -mx-3 flex items-center justify-between gap-3 border-t bg-background/90 px-4 py-2 backdrop-blur supports-[backdrop-filter]:bg-background/75">
        <div className="leading-tight">
          <div className="text-[11px] text-muted-foreground">
            {day?.longLabel} {day?.dayMonth}
          </div>
          <div className="text-sm font-semibold tabular-nums">
            {formatNumber(dayTotal)} <span className="font-normal text-muted-foreground">Abschlüsse</span>
          </div>
        </div>
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline" size="sm">
              <TableIcon data-icon="inline-start" />
              Wochenansicht
            </Button>
          </SheetTrigger>
          <SheetContent side="bottom" className="gap-3 rounded-t-2xl px-3 pb-3 data-[side=bottom]:h-[92dvh]">
            <SheetHeader className="px-1 pt-1 pb-0">
              <SheetTitle>Meine Woche</SheetTitle>
              <SheetDescription>{formatDateRange(days.map((d) => d.date))} · zum Bearbeiten Zelle antippen</SheetDescription>
            </SheetHeader>
            <WeekGrid
              days={days}
              items={items}
              teamByProductId={teamByProductId}
              teamLoaded={teamLoaded}
              statusOf={statusOf}
              onCommit={onSet}
              className="min-h-0 max-h-full flex-1"
            />
          </SheetContent>
        </Sheet>
      </div>
    </div>
  );
}
