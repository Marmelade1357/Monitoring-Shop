import { useMemo, useRef, type ReactNode } from "react";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { NumberCell, type CellStatus } from "@/components/shared/number-cell";
import { formatNumber } from "@/lib/format";
import type { WeekDay } from "@/lib/week-days";

export interface GridRow {
  id: number;
  label: string;
  /** Kleines Extra hinter dem Namen (z. B. Info-Icon zu berechneten Produkten). */
  labelExtra?: ReactNode;
  dayQuantities: number[];
  totalDayQuantities?: number[];
  total: number;
  /** Speicherstatus-/Navigations-Key je Tag. */
  cellKey: (dayIndex: number) => string;
  /** Sprechender Kontext fürs aria-label, z. B. "Magenta Eins, Anna Muster". */
  ariaContext: string;
  /** Nicht in die Summenzeile einrechnen (berechnete Produkte zählen Komponenten schon mit). */
  excludeFromTotals?: boolean;
}

export interface GridGroup {
  /** Ohne Namen wird keine Gruppen-Zwischenzeile gerendert. */
  name?: string;
  rows: GridRow[];
}

interface EntryGridProps {
  editing?: boolean;
  days: WeekDay[];
  groups: GridGroup[];
  /** Überschrift der ersten Spalte ("Mitarbeiter" / "Produkt"). */
  rowHeader: string;
  /** Beschriftung der Summenzeile. */
  footerLabel?: string;
  statusOf: (key: string) => CellStatus;
  onCommit: (rowId: number, dayIndex: number, quantity: number) => void;
  /** Feste Höhe mit Scroll (für lange Listen) statt natürlicher Höhe. */
  scrollable?: boolean;
  className?: string;
}

const FUTURE_BG =
  "bg-[repeating-linear-gradient(135deg,transparent_0,transparent_5px,var(--muted)_5px,var(--muted)_6px)]";

/**
 * Editierbares Wochen-Grid (Zeilen × Mo–Sa × Woche) für die Aufschlüsselung.
 * Dieselbe Optik wie „Aktuelle Absätze": sticky Kopf/erste Spalte, Heute-Spalte getönt,
 * Zukunft gesperrt, Enter springt in die nächste Zeile, ↑/↓ = ±1, Esc verwirft.
 */
export function EntryGrid({
  editing = false,
  days,
  groups,
  rowHeader,
  footerLabel = "Summe je Tag",
  statusOf,
  onCommit,
  scrollable,
  className,
}: EntryGridProps) {
  const tableRef = useRef<HTMLTableElement>(null);
  const rows = useMemo(() => groups.flatMap((g) => g.rows), [groups]);
  const rowIndexOf = useMemo(() => new Map(rows.map((r, i) => [r.id, i])), [rows]);

  const dayTotals = useMemo(
    () =>
      days.map((_, i) =>
        rows.reduce(
          (acc, r) =>
            acc + (r.totalDayQuantities?.[i] ?? (r.excludeFromTotals ? 0 : (r.dayQuantities[i] ?? 0))),
          0
        )
      ),
    [days, rows]
  );
  const weekTotal = dayTotals.reduce((a, b) => a + b, 0);

  function focusCell(rowIndex: number, dayIndex: number) {
    const target = rows[rowIndex];
    if (!target) return;
    tableRef.current
      ?.querySelector<HTMLInputElement>(`[data-cell="${target.cellKey(dayIndex)}"] input`)
      ?.focus();
  }

  const colCount = days.length + 2;

  return (
    <div
      className={cn(
        "relative overflow-auto rounded-xl border bg-card shadow-xs",
        scrollable && "max-h-[calc(100dvh-18rem)] min-h-48",
        className
      )}
    >
      <table ref={tableRef} className="w-full min-w-[640px] border-separate border-spacing-0 text-sm">
        <thead className="sticky top-0 z-20">
          <tr className="[&>th]:border-b [&>th]:bg-card [&>th]:px-2 [&>th]:py-2 [&>th]:text-xs [&>th]:font-medium [&>th]:text-muted-foreground">
            <th scope="col" className="sticky left-0 z-30 min-w-40 text-left !pl-4 md:min-w-52">
              {rowHeader}
            </th>
            {days.map((day) => (
              <th
                key={day.date}
                scope="col"
                aria-label={`${day.longLabel} ${day.dayMonth}${day.isToday ? ", heute" : ""}${day.holiday ? `, ${day.holiday}` : ""}`}
                className={cn(
                  "min-w-[4.5rem] text-center",
                  day.isToday && "!bg-primary/8 !text-primary",
                  day.isFuture && FUTURE_BG
                )}
              >
                <span className="flex flex-col items-center leading-tight">
                  <span className={cn("font-semibold", day.isToday && "text-primary")}>{day.label}</span>
                  <span className="text-[11px] tabular-nums">{day.dayMonth}</span>
                  {day.holiday && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Badge
                          variant="outline"
                          className="mt-1 h-4 px-1 text-[10px] text-warning border-warning/40"
                        >
                          Feiertag
                        </Badge>
                      </TooltipTrigger>
                      <TooltipContent>{day.holiday} – gesetzlicher Feiertag in NRW</TooltipContent>
                    </Tooltip>
                  )}
                </span>
              </th>
            ))}
            <th scope="col" className="min-w-16 text-right !pr-4 text-foreground">
              Woche
            </th>
          </tr>
        </thead>

        <tbody>
          {groups.map((group, gi) => (
            <GroupRows key={group.name ?? gi} name={group.name} colCount={colCount}>
              {group.rows.map((row) => (
                <tr
                  key={row.id}
                  className="group/row transition-colors hover:bg-muted/30 [&>td]:border-b [&>td]:px-1.5 [&>td]:py-1"
                >
                  <th
                    scope="row"
                    className="sticky left-0 z-10 max-w-40 bg-card !pl-4 pr-3 text-left text-sm font-medium group-hover/row:bg-muted/30 md:max-w-none"
                  >
                    <span className="flex items-center gap-1.5">
                      <span className="truncate" title={row.label}>
                        {row.label}
                      </span>
                      {row.labelExtra}
                    </span>
                  </th>
                  {days.map((day) => {
                    const key = row.cellKey(day.index);
                    return (
                      <td
                        key={day.date}
                        data-cell={key}
                        className={cn(
                          "text-center",
                          day.isToday && "bg-primary/5",
                          day.isFuture && FUTURE_BG
                        )}
                      >
                        {editing ? (
                          <NumberCell
                            size="sm"
                            value={row.dayQuantities[day.index] ?? 0}
                            disabled={day.isFuture}
                            status={statusOf(key)}
                            ariaLabel={`${row.ariaContext}, ${day.longLabel} ${day.dayMonth}`}
                            onCommit={(next) => onCommit(row.id, day.index, next)}
                            onNavigate={(direction) => {
                              const idx = rowIndexOf.get(row.id);
                              if (idx === undefined) return;
                              focusCell(direction === "down" ? idx + 1 : idx - 1, day.index);
                            }}
                            className="w-full"
                          />
                        ) : (
                          <span className="flex min-h-11 items-center justify-end px-3 tabular-nums">
                            {formatNumber(row.dayQuantities[day.index] ?? 0)}
                          </span>
                        )}
                      </td>
                    );
                  })}
                  <td className="!pr-4 text-right text-sm font-semibold tabular-nums">
                    {row.total > 0 ? (
                      formatNumber(row.total)
                    ) : (
                      <span className="font-normal text-muted-foreground/50">–</span>
                    )}
                  </td>
                </tr>
              ))}
            </GroupRows>
          ))}
        </tbody>

        {rows.length > 1 && (
          <tfoot className="sticky bottom-0 z-20">
            <tr className="[&>td]:border-t [&>td]:bg-muted/60 [&>td]:px-2 [&>td]:py-2 [&>td]:text-xs [&>td]:font-medium [&>td]:backdrop-blur">
              <td className="sticky left-0 z-30 !bg-muted !pl-4 text-muted-foreground">{footerLabel}</td>
              {dayTotals.map((total, i) => (
                <td key={i} className={cn("text-center tabular-nums", days[i]?.isToday && "text-primary")}>
                  {total > 0 ? formatNumber(total) : <span className="text-muted-foreground/50">–</span>}
                </td>
              ))}
              <td className="!pr-4 text-right text-sm font-semibold tabular-nums">
                {formatNumber(weekTotal)}
              </td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

function GroupRows({ name, colCount, children }: { name?: string; colCount: number; children: ReactNode }) {
  if (!name) return <>{children}</>;
  return (
    <>
      <tr className="bg-muted/40">
        <td
          colSpan={colCount}
          className="sticky left-0 border-y px-4 py-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
        >
          {name}
        </td>
      </tr>
      {children}
    </>
  );
}
