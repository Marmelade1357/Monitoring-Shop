import { useMemo, useRef, type ReactNode } from "react";
import { ChevronDownIcon, CircleCheckIcon } from "lucide-react";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ComputedHint } from "@/components/shared/computed-hint";
import { GoalProgress } from "@/components/shared/goal-progress";
import { NumberCell, type CellStatus } from "@/components/shared/number-cell";
import { useCollapsedCategories } from "@/components/shared/category-section";
import { formatNumber } from "@/lib/format";
import type { WeekDay } from "@/lib/week-days";
import type { HistoryItem, WeekSummaryItem } from "@/types/api";
import { cellKey } from "./use-absaetze";
import { directDays, directTotal } from "@/lib/direct-quantities";

export interface WeekGridProps {
  days: WeekDay[];
  items: HistoryItem[];
  teamByProductId: Map<number, WeekSummaryItem>;
  teamLoaded: boolean;
  statusOf: (key: string) => CellStatus;
  onCommit: (productId: number, dayIndex: number, quantity: number) => void;
  className?: string;
}

interface Group {
  name: string;
  items: HistoryItem[];
  total: number;
}

function groupItems(items: HistoryItem[]): Group[] {
  const groups: Group[] = [];
  const byName = new Map<string, Group>();
  for (const item of items) {
    let g = byName.get(item.groupName);
    if (!g) {
      g = { name: item.groupName, items: [], total: 0 };
      byName.set(item.groupName, g);
      groups.push(g);
    }
    g.items.push(item);
    g.total += directTotal(item);
  }
  return groups;
}

const FUTURE_BG =
  "bg-[repeating-linear-gradient(135deg,transparent_0,transparent_5px,var(--muted)_5px,var(--muted)_6px)]";

/**
 * Desktop-Grid „Aktuelle Absätze": Produkte × Mo–Sa, rechts Woche / meine Absätze / bis Ziel.
 * - Sticky Kopfzeile + sticky Produktspalte, Kategorien zusammenklappbar
 * - Heute-Spalte getönt, Zukunft schraffiert und gesperrt, Feiertage markiert
 * - Enter springt in dieselbe Spalte der nächsten Zeile, ↑/↓ = ±1, Esc verwirft
 */
export function WeekGrid({
  days,
  items,
  teamByProductId,
  teamLoaded,
  statusOf,
  onCommit,
  className,
}: WeekGridProps) {
  const tableRef = useRef<HTMLTableElement>(null);
  const { isCollapsed, toggle } = useCollapsedCategories();
  const groups = useMemo(() => groupItems(items), [items]);

  // Sichtbare Produktzeilen in Reihenfolge - für die Tastatur-Navigation (Enter = nächste Zeile).
  const visibleRows = useMemo(
    () => groups.flatMap((g) => (isCollapsed(g.name) ? [] : g.items)),
    [groups, isCollapsed]
  );
  const rowIndexOf = useMemo(() => new Map(visibleRows.map((item, i) => [item.productId, i])), [visibleRows]);

  const dayTotals = useMemo(
    () => days.map((_, i) => items.reduce((acc, item) => acc + (directDays(item)[i] ?? 0), 0)),
    [days, items]
  );
  const weekTotal = dayTotals.reduce((a, b) => a + b, 0);

  function focusCell(rowIndex: number, dayIndex: number) {
    const target = visibleRows[rowIndex];
    if (!target) return;
    const el = tableRef.current?.querySelector<HTMLInputElement>(
      `[data-cell="${cellKey(target.productId, dayIndex)}"] input`
    );
    el?.focus();
  }

  const colCount = 1 + days.length + 3;

  return (
    <div
      className={cn(
        "relative max-h-[calc(100dvh-19rem)] min-h-64 overflow-auto rounded-xl border bg-card",
        className
      )}
    >
      <table ref={tableRef} className="w-full min-w-[880px] border-separate border-spacing-0 text-sm">
        <caption className="sr-only">
          Eigene Tagesabsätze. Rechts: Team-Woche, eigene Woche und fehlende Menge zum Teamziel.
        </caption>
        <thead className="sticky top-0 z-20">
          <tr className="[&>th]:border-b [&>th]:bg-card [&>th]:px-2 [&>th]:py-2 [&>th]:text-xs [&>th]:font-medium [&>th]:text-muted-foreground">
            <th scope="col" className="sticky left-0 z-30 min-w-40 text-left !pl-4 md:min-w-56">
              Produkt
            </th>
            {days.map((day) => (
              <DayHeader key={day.date} day={day} />
            ))}
            <th scope="col" className="min-w-16 text-right">
              <Tooltip>
                <TooltipTrigger className="cursor-help underline decoration-dotted underline-offset-4">
                  Woche <span className="block font-normal">Team</span>
                </TooltipTrigger>
                <TooltipContent>Team-Gesamtsumme des Produkts in dieser Woche</TooltipContent>
              </Tooltip>
            </th>
            <th scope="col" className="min-w-24 text-right text-foreground">
              meine Absätze
            </th>
            <th scope="col" className="min-w-24 text-right !pr-4">
              <Tooltip>
                <TooltipTrigger className="cursor-help underline decoration-dotted underline-offset-4">
                  bis Ziel
                </TooltipTrigger>
                <TooltipContent>Was dem Team bis zum Wochenziel noch fehlt</TooltipContent>
              </Tooltip>
            </th>
          </tr>
        </thead>

        <tbody>
          {groups.map((group) => {
            const collapsed = isCollapsed(group.name);
            return (
              <GroupRows
                key={group.name}
                group={group}
                collapsed={collapsed}
                onToggle={() => toggle(group.name)}
                colCount={colCount}
              >
                {group.items.map((item) => (
                  <ProductRow
                    key={item.productId}
                    item={item}
                    days={days}
                    team={teamByProductId.get(item.productId)}
                    teamLoaded={teamLoaded}
                    statusOf={statusOf}
                    onCommit={onCommit}
                    onNavigate={(direction, dayIndex) => {
                      const row = rowIndexOf.get(item.productId);
                      if (row === undefined) return;
                      focusCell(direction === "down" ? row + 1 : row - 1, dayIndex);
                    }}
                  />
                ))}
              </GroupRows>
            );
          })}
        </tbody>

        <tfoot className="sticky bottom-0 z-20">
          <tr className="[&>td]:border-t [&>td]:bg-muted/60 [&>td]:px-2 [&>td]:py-2 [&>td]:text-xs [&>td]:font-medium [&>td]:backdrop-blur">
            <td className="sticky left-0 z-30 !bg-muted !pl-4 text-muted-foreground">
              Summe sichtbarer Produkte
              <span className="block font-normal">direkte Einträge, ohne Doppelzählung</span>
            </td>
            {dayTotals.map((total, i) => (
              <td
                key={i}
                className={cn(
                  "text-center tabular-nums",
                  days[i]?.isToday && "text-primary border-x border-b border-primary/30"
                )}
              >
                {total > 0 ? formatNumber(total) : <span className="text-muted-foreground/50">–</span>}
              </td>
            ))}
            <td />
            <td className="text-right text-sm font-semibold tabular-nums">{formatNumber(weekTotal)}</td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function DayHeader({ day }: { day: WeekDay }) {
  const head = (
    <th
      scope="col"
      aria-label={`${day.longLabel} ${day.dayMonth}${day.isToday ? ", heute" : ""}${day.holiday ? `, ${day.holiday}` : ""}`}
      className={cn(
        "min-w-[4.5rem] text-center",
        // Border zusaetzlich zur Toenung - die ist allein (5-8% Deckkraft) im Hellmodus
        // kaum erkennbar. Zusammen mit dem border-x/border-b weiter unten (Zeilen +
        // Fusszeile) ergibt das einen durchgehenden Rahmen um die komplette Heute-Spalte.
        day.isToday && "!bg-primary/8 !text-primary border-x border-t border-primary/30",
        day.isFuture && FUTURE_BG
      )}
    >
      <span className="flex flex-col items-center leading-tight">
        <span className={cn("font-semibold", day.isToday && "text-primary")}>{day.label}</span>
        <span className="text-xs tabular-nums">{day.dayMonth}</span>
        {day.isFuture && <span className="text-xs font-normal">Gesperrt</span>}
        {day.holiday && (
          <Badge variant="outline" className="mt-1 h-4 px-1 text-[10px] text-warning border-warning/40">
            Feiertag
          </Badge>
        )}
      </span>
    </th>
  );
  if (!day.isFuture && !day.holiday) return head;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{head}</TooltipTrigger>
      <TooltipContent>
        {day.holiday
          ? `${day.holiday} – gesetzlicher Feiertag in NRW`
          : "Zukünftige Tage können nicht vorab erfasst werden"}
      </TooltipContent>
    </Tooltip>
  );
}

function GroupRows({
  group,
  collapsed,
  onToggle,
  colCount,
  children,
}: {
  group: Group;
  collapsed: boolean;
  onToggle: () => void;
  colCount: number;
  children: ReactNode;
}) {
  return (
    <>
      <tr className="bg-muted/40">
        <td colSpan={colCount} className="sticky left-0 border-y p-0">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={!collapsed}
            className="group flex min-h-11 w-full items-center gap-2 px-4 text-left text-sm font-semibold transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-inset"
          >
            <ChevronDownIcon
              className={cn("size-4 transition-transform duration-200", collapsed && "-rotate-90")}
              aria-hidden="true"
            />
            <span>{group.name}</span>
            <span className="rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground tabular-nums">
              {group.items.length}
            </span>
            {collapsed && group.total > 0 && (
              <span className="ml-auto font-normal normal-case tabular-nums">
                meine Absätze:{" "}
                <span className="font-semibold text-foreground">{formatNumber(group.total)}</span>
              </span>
            )}
          </button>
        </td>
      </tr>
      {!collapsed && children}
    </>
  );
}

function ProductRow({
  item,
  days,
  team,
  teamLoaded,
  statusOf,
  onCommit,
  onNavigate,
}: {
  item: HistoryItem;
  days: WeekDay[];
  team: WeekSummaryItem | undefined;
  teamLoaded: boolean;
  statusOf: (key: string) => CellStatus;
  onCommit: (productId: number, dayIndex: number, quantity: number) => void;
  onNavigate: (direction: "up" | "down", dayIndex: number) => void;
}) {
  return (
    <tr className="group/row transition-colors hover:bg-muted/30 [&>td]:border-b [&>td]:px-1.5 [&>td]:py-1">
      <th
        scope="row"
        className="sticky left-0 z-10 max-w-40 bg-card !pl-4 pr-3 text-left text-sm font-medium group-hover/row:bg-muted/30 md:max-w-none"
      >
        <span className="flex items-center gap-1.5">
          <span className="py-2 leading-snug" title={item.name}>
            {item.name}
          </span>
          {item.isComputed && <ComputedHint />}
        </span>
      </th>

      {days.map((day) => {
        const key = cellKey(item.productId, day.index);
        return (
          <td
            key={day.date}
            data-cell={key}
            className={cn(
              "text-center",
              day.isToday && "bg-primary/5 border-x border-primary/30",
              day.isFuture && FUTURE_BG
            )}
          >
            <NumberCell
              size="sm"
              value={item.dayQuantities[day.index] ?? 0}
              disabled={day.isFuture}
              status={statusOf(key)}
              ariaLabel={`${item.name}, ${day.longLabel} ${day.dayMonth}`}
              onCommit={(next) => onCommit(item.productId, day.index, next)}
              onNavigate={(direction) => onNavigate(direction, day.index)}
              className="w-full"
            />
          </td>
        );
      })}

      <td className="text-right text-sm tabular-nums text-muted-foreground">
        {teamLoaded && team && team.sumQty > 0 ? (
          formatNumber(team.sumQty)
        ) : (
          <span className="text-muted-foreground/50">–</span>
        )}
      </td>
      <td className="text-right text-sm font-semibold tabular-nums">
        {item.total > 0 ? (
          formatNumber(item.total)
        ) : (
          <span className="font-normal text-muted-foreground/50">–</span>
        )}
      </td>
      <td className="!pr-4 text-right">
        <TargetCell team={teamLoaded ? team : undefined} />
      </td>
    </tr>
  );
}

function TargetCell({ team }: { team: WeekSummaryItem | undefined }) {
  if (!team || team.targetQty <= 0) return <span className="text-sm text-muted-foreground/50">–</span>;
  const reached = team.remainingToTarget <= 0;
  return (
    <span className="flex flex-col items-end gap-1">
      {reached ? (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
          <CircleCheckIcon className="size-3.5" aria-hidden="true" />
          erreicht
        </span>
      ) : (
        <span className="text-sm tabular-nums">
          noch <span className="font-semibold">{formatNumber(team.remainingToTarget)}</span>
        </span>
      )}
      <GoalProgress
        pct={team.pctTarget}
        size="sm"
        className="w-10"
        label={`${team.name}: ${team.sumQty} von ${team.targetQty}`}
      />
    </span>
  );
}
