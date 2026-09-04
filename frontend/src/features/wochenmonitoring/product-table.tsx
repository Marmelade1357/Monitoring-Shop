import type { ReactNode } from "react";
import { ArrowDownIcon, ArrowUpIcon, ArrowUpDownIcon, CircleCheckIcon } from "lucide-react";
import { cn } from "cn";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CustomerRate } from "@/components/shared/customer-rate";
import { GoalProgress, goalTextClass, goalTone } from "@/components/shared/goal-progress";
import { DAY_LABELS, formatNumber, formatPercent } from "@/lib/format";
import type { WeekDay } from "@/lib/week-days";
import type { WeekSummaryItem } from "@/types/api";

export type SortKey = "order" | "pct" | "remaining" | "name";
export type SortDir = "asc" | "desc";

export interface SortState {
  key: SortKey;
  dir: SortDir;
}

interface ProductTableProps {
  groups: { name: string; items: WeekSummaryItem[] }[];
  days: WeekDay[];
  sort: SortState;
  onSort: (next: SortState) => void;
  className?: string;
}

function SortHeader({
  label,
  sortKey,
  sort,
  onSort,
  align = "left",
  className,
}: {
  label: ReactNode;
  sortKey: SortKey;
  sort: SortState;
  onSort: (next: SortState) => void;
  align?: "left" | "right";
  className?: string;
}) {
  const active = sort.key === sortKey;
  const Icon = !active ? ArrowUpDownIcon : sort.dir === "asc" ? ArrowUpIcon : ArrowDownIcon;
  return (
    <TableHead className={cn(align === "right" && "text-right", className)} aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      <button
        type="button"
        onClick={() =>
          onSort(active ? { key: sortKey, dir: sort.dir === "asc" ? "desc" : "asc" } : { key: sortKey, dir: sortKey === "name" ? "asc" : "desc" })
        }
        className={cn(
          "inline-flex h-8 items-center gap-1 rounded-md px-1 -mx-1 text-xs font-medium transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none",
          active ? "text-foreground" : "text-muted-foreground",
          align === "right" && "flex-row-reverse"
        )}
      >
        {label}
        <Icon className={cn("size-3.5", !active && "opacity-50")} aria-hidden="true" />
      </button>
    </TableHead>
  );
}

/** Kompakte Vergleichstabelle: Produkt · Mo–Sa · Ist/Ziel · % · Rest · Kundenrate. */
export function ProductTable({ groups, days, sort, onSort, className }: ProductTableProps) {
  const colCount = 1 + days.length + 4;
  return (
    <div className={cn("overflow-hidden rounded-xl border bg-card shadow-xs", className)}>
      <Table className="min-w-[840px]">
        <TableHeader className="bg-muted/40">
          <TableRow className="hover:bg-transparent">
            <SortHeader label="Produkt" sortKey="name" sort={sort} onSort={onSort} className="pl-4" />
            {days.map((d) => (
              <TableHead
                key={d.date}
                className={cn("w-12 text-center text-xs text-muted-foreground", d.isToday && "text-primary")}
                aria-label={`${d.longLabel} ${d.dayMonth}`}
              >
                {DAY_LABELS[d.index]}
              </TableHead>
            ))}
            <TableHead className="text-right text-xs text-muted-foreground">Ist / Ziel</TableHead>
            <SortHeader label="Zielerreichung" sortKey="pct" sort={sort} onSort={onSort} align="right" />
            <SortHeader label="Rest" sortKey="remaining" sort={sort} onSort={onSort} align="right" />
            <TableHead className="pr-4 text-right text-xs text-muted-foreground">Kundenrate</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {groups.map((group) => (
            <GroupBlock key={group.name} name={group.name} colCount={colCount} show={sort.key === "order"}>
              {group.items.map((item) => {
                const tone = goalTone(item.pctTarget);
                const hasTarget = item.targetQty > 0;
                const reached = hasTarget && item.remainingToTarget <= 0;
                return (
                  <TableRow key={item.productId} className="[&>td]:py-1.5">
                    <TableCell className="pl-4 font-medium">{item.name}</TableCell>
                    {item.dayQuantities.map((q, i) => (
                      <TableCell
                        key={i}
                        className={cn("text-center tabular-nums", days[i]?.isToday && "bg-primary/5 font-medium text-primary", q === 0 && "text-muted-foreground/50")}
                      >
                        {q === 0 ? "–" : formatNumber(q)}
                      </TableCell>
                    ))}
                    <TableCell className="text-right tabular-nums">
                      <span className="font-semibold">{formatNumber(item.sumQty)}</span>
                      {hasTarget && <span className="text-muted-foreground"> / {formatNumber(item.targetQty)}</span>}
                    </TableCell>
                    <TableCell className="text-right">
                      <span className="inline-flex items-center justify-end gap-2">
                        <GoalProgress pct={item.pctTarget} size="sm" className="w-16" label={`${item.name}: Zielerreichung`} />
                        <span className={cn("w-10 text-xs font-semibold tabular-nums", goalTextClass[tone])}>
                          {hasTarget ? formatPercent(item.pctTarget) : "–"}
                        </span>
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {!hasTarget ? (
                        <span className="text-muted-foreground/50">–</span>
                      ) : reached ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
                          <CircleCheckIcon className="size-3.5" aria-hidden="true" />
                          erreicht
                        </span>
                      ) : (
                        formatNumber(item.remainingToTarget)
                      )}
                    </TableCell>
                    <TableCell className="pr-4 text-right">
                      <CustomerRate item={item} compact className="justify-end" />
                    </TableCell>
                  </TableRow>
                );
              })}
            </GroupBlock>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function GroupBlock({ name, colCount, show, children }: { name: string; colCount: number; show: boolean; children: ReactNode }) {
  return (
    <>
      {show && (
        <TableRow className="bg-muted/30 hover:bg-muted/30">
          <TableCell colSpan={colCount} className="py-1.5 pl-4 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {name}
          </TableCell>
        </TableRow>
      )}
      {children}
    </>
  );
}
