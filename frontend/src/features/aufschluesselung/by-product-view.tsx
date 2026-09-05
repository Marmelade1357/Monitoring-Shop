import { useMemo, useState } from "react";
import { ChevronDownIcon } from "lucide-react";
import { cn } from "cn";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { CategorySection, useCollapsedCategories } from "@/components/shared/category-section";
import { ComputedHint } from "@/components/shared/computed-hint";
import type { CellStatus } from "@/components/shared/number-cell";
import { EmptyState } from "@/components/shared/states";
import { formatNumber } from "@/lib/format";
import type { WeekDay } from "@/lib/week-days";
import type { BreakdownItem, WeekBreakdown } from "@/types/api";
import { EntryGrid, type GridRow } from "./entry-grid";
import { breakdownCellKey } from "./use-breakdown";

interface ByProductViewProps {
  editing: boolean;
  data: WeekBreakdown;
  days: WeekDay[];
  showEmpty: boolean;
  statusOf: (key: string) => CellStatus;
  onCommit: (userId: number, productId: number, dayIndex: number, quantity: number) => void;
}

interface ProductBlock {
  item: BreakdownItem;
  total: number;
  activeUsers: number;
}

interface Group {
  name: string;
  blocks: ProductBlock[];
  total: number;
}

/** Sicht „Nach Produkt": je Produkt eine klappbare Tabelle Mitarbeiter × Tage. */
export function ByProductView({ data, days, showEmpty, statusOf, onCommit, editing }: ByProductViewProps) {
  const { isCollapsed, toggle } = useCollapsedCategories();
  // Auf-/Zuklappen je Produkt - Standard: offen, wenn es Absätze gibt.
  const [overrides, setOverrides] = useState<Map<number, boolean>>(new Map());

  const groups = useMemo(() => {
    const result: Group[] = [];
    const byName = new Map<string, Group>();
    for (const item of data.items) {
      const total = item.byUser.reduce((a, u) => a + u.total, 0);
      if (total === 0 && !showEmpty) continue;
      let g = byName.get(item.groupName);
      if (!g) {
        g = { name: item.groupName, blocks: [], total: 0 };
        byName.set(item.groupName, g);
        result.push(g);
      }
      g.blocks.push({ item, total, activeUsers: item.byUser.filter((u) => u.total > 0).length });
      g.total += item.byUser.reduce((sum, u) => sum + (u.ownTotal ?? (item.isComputed ? 0 : u.total)), 0);
    }
    return result;
  }, [data.items, showEmpty]);

  if (groups.length === 0) {
    return (
      <EmptyState
        title="Noch keine Absätze in dieser Woche"
        description={
          <>
            Sobald Mitarbeiter eintragen, erscheinen die Produkte hier. Mit „Leere anzeigen“ siehst du alle
            Produkte.
          </>
        }
      />
    );
  }

  return (
    <div className="page-stack">
      {groups.map((group) => (
        <CategorySection
          key={group.name}
          name={group.name}
          count={group.blocks.length}
          open={!isCollapsed(group.name)}
          onToggle={() => toggle(group.name)}
          meta={
            <>
              direkte Einträge{" "}
              <span className="font-semibold text-foreground">{formatNumber(group.total)}</span>
            </>
          }
        >
          <div className="flex flex-col gap-4">
            {group.blocks.map((block) => {
              const open = overrides.get(block.item.productId) ?? block.total > 0;
              return (
                <ProductBlockCard
                  editing={editing}
                  key={block.item.productId}
                  block={block}
                  days={days}
                  open={open}
                  onToggle={() => setOverrides((prev) => new Map(prev).set(block.item.productId, !open))}
                  showEmpty={showEmpty}
                  statusOf={statusOf}
                  onCommit={onCommit}
                />
              );
            })}
          </div>
        </CategorySection>
      ))}
    </div>
  );
}

function ProductBlockCard({
  editing,
  block,
  days,
  open,
  onToggle,
  showEmpty,
  statusOf,
  onCommit,
}: {
  editing: boolean;
  block: ProductBlock;
  days: WeekDay[];
  open: boolean;
  onToggle: () => void;
  showEmpty: boolean;
  statusOf: (key: string) => CellStatus;
  onCommit: (userId: number, productId: number, dayIndex: number, quantity: number) => void;
}) {
  const { item, total, activeUsers } = block;

  const rows = useMemo<GridRow[]>(() => {
    // Alphabetisch, nicht nach Summe: sonst springen Zeilen während des Bearbeitens um.
    const users = [...item.byUser].sort((a, b) => a.displayName.localeCompare(b.displayName, "de"));
    return users
      .filter((u) => showEmpty || u.total > 0)
      .map((u) => ({
        id: u.userId,
        label: u.displayName,
        dayQuantities: u.dayQuantities,
        total: u.total,
        cellKey: (d) => breakdownCellKey(u.userId, item.productId, d),
        ariaContext: `${item.name}, ${u.displayName}`,
      }));
  }, [item, showEmpty]);

  return (
    <Collapsible open={open} onOpenChange={onToggle}>
      <div className={cn("rounded-xl border bg-card shadow-xs", open && "overflow-hidden")}>
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-inset"
          >
            <ChevronDownIcon
              className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-data-[state=closed]:-rotate-90"
              aria-hidden="true"
            />
            <span className="flex min-w-0 flex-1 items-center gap-1.5">
              <span className="text-sm font-semibold">{item.name}</span>
              {item.isComputed && <ComputedHint />}
            </span>
            <span className="hidden text-xs text-muted-foreground sm:inline">
              {activeUsers === 0
                ? "niemand"
                : activeUsers === 1
                  ? "1 Mitarbeiter"
                  : `${activeUsers} Mitarbeiter`}
            </span>
            <span
              className={cn(
                "text-base font-semibold tabular-nums",
                total === 0 && "text-muted-foreground/50"
              )}
            >
              {total > 0 ? formatNumber(total) : "–"}
            </span>
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          {rows.length === 0 ? (
            <p className="border-t px-4 py-3 text-sm text-muted-foreground">
              Noch keine Absätze. Werte lassen sich in der Sicht „Nach Mitarbeiter“ eintragen.
            </p>
          ) : (
            <EntryGrid
              editing={editing}
              days={days}
              groups={[{ rows }]}
              rowHeader="Mitarbeiter"
              footerLabel="Team je Tag"
              statusOf={statusOf}
              onCommit={(userId, dayIndex, qty) => onCommit(userId, item.productId, dayIndex, qty)}
              className="rounded-none border-0 border-t shadow-none"
            />
          )}
        </CollapsibleContent>
      </div>
    </Collapsible>
  );
}
