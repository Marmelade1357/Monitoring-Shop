import { useMemo } from "react";
import { CalendarRangeIcon, LayoutGridIcon, TableIcon, TargetIcon, TrendingUpIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CategorySection, useCollapsedCategories } from "@/components/shared/category-section";
import { KpiCard } from "@/components/shared/kpi-card";
import { KpiStrip } from "@/components/shared/kpi-strip";
import { CardGridSkeleton, EmptyState, ErrorState } from "@/components/shared/states";
import { WeekPicker } from "@/components/shared/week-picker";
import { useWeekSummary } from "@/features/absaetze/use-absaetze";
import { useAuth } from "@/hooks/use-auth";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { formatNumber, formatPercent } from "@/lib/format";
import { todayIso } from "@/lib/iso-week";
import { describeWeekDays } from "@/lib/week-days";
import { useWeekParam } from "@/lib/week-params";
import type { WeekSummaryItem } from "@/types/api";
import { CustomersKpi } from "./customers-kpi";
import { ProductCard } from "./product-card";
import { ProductTable, type SortState } from "./product-table";
import { useSetCustomers } from "./use-customers";

type View = "cards" | "table";
type Filter = "all" | "open" | "reached";

const isView = (v: unknown): v is View => v === "cards" || v === "table";
const isFilter = (v: unknown): v is Filter => v === "all" || v === "open" || v === "reached";
const isSort = (v: unknown): v is SortState =>
  typeof v === "object" &&
  v !== null &&
  ["order", "pct", "remaining", "name"].includes((v as SortState).key) &&
  ["asc", "desc"].includes((v as SortState).dir);

const SORT_OPTIONS: { value: string; label: string; state: SortState }[] = [
  { value: "order", label: "Reihenfolge", state: { key: "order", dir: "asc" } },
  { value: "pct-desc", label: "Zielerreichung ↓", state: { key: "pct", dir: "desc" } },
  { value: "pct-asc", label: "Zielerreichung ↑", state: { key: "pct", dir: "asc" } },
  { value: "remaining-desc", label: "Größter Rest zuerst", state: { key: "remaining", dir: "desc" } },
  { value: "name-asc", label: "Name A–Z", state: { key: "name", dir: "asc" } },
];

function sortValueOf(sort: SortState): string {
  return SORT_OPTIONS.find((o) => o.state.key === sort.key && o.state.dir === sort.dir)?.value ?? "order";
}

function compare(a: WeekSummaryItem, b: WeekSummaryItem, sort: SortState): number {
  const dir = sort.dir === "asc" ? 1 : -1;
  switch (sort.key) {
    case "name":
      return a.name.localeCompare(b.name, "de") * dir;
    case "pct":
      return ((a.pctTarget ?? -1) - (b.pctTarget ?? -1)) * dir;
    case "remaining":
      return (a.remainingToTarget - b.remainingToTarget) * dir;
    default:
      return 0;
  }
}

export default function WochenmonitoringPage() {
  const { week, isCurrent } = useWeekParam();
  const { user } = useAuth();
  const summary = useWeekSummary(week);
  const setCustomers = useSetCustomers(week);
  const { isCollapsed, toggle } = useCollapsedCategories();

  const [view, setView] = useLocalStorage<View>("monitoring-shop-wm-view", "cards", isView);
  const [filter, setFilter] = useLocalStorage<Filter>("monitoring-shop-wm-filter", "all", isFilter);
  const [sort, setSort] = useLocalStorage<SortState>("monitoring-shop-wm-sort", { key: "order", dir: "asc" }, isSort);

  const today = todayIso();
  const days = useMemo(() => describeWeekDays(summary.data?.dates ?? []), [summary.data?.dates]);
  const items = useMemo(() => summary.data?.items ?? [], [summary.data?.items]);

  // KPIs
  const withTarget = items.filter((i) => i.targetQty > 0);
  const reachedCount = withTarget.filter((i) => i.remainingToTarget <= 0).length;
  const avgPct = withTarget.length > 0 ? withTarget.reduce((acc, i) => acc + (i.pctTarget ?? 0), 0) / withTarget.length : null;
  const remainingDays = days.filter((d) => !d.isPast && !d.holiday).length;

  // Filter + Sortierung + Gruppierung
  const groups = useMemo(() => {
    const filtered = items.filter((i) => {
      if (filter === "open") return i.targetQty > 0 && i.remainingToTarget > 0;
      if (filter === "reached") return i.targetQty > 0 && i.remainingToTarget <= 0;
      return true;
    });
    if (sort.key !== "order") {
      return [{ name: "Alle Produkte", items: [...filtered].sort((a, b) => compare(a, b, sort)) }];
    }
    const out: { name: string; items: WeekSummaryItem[] }[] = [];
    const byName = new Map<string, WeekSummaryItem[]>();
    for (const item of filtered) {
      let list = byName.get(item.groupName);
      if (!list) {
        list = [];
        byName.set(item.groupName, list);
        out.push({ name: item.groupName, items: list });
      }
      list.push(item);
    }
    return out;
  }, [items, filter, sort]);

  const filteredCount = groups.reduce((acc, g) => acc + g.items.length, 0);

  return (
    <div className="space-y-4">
      <PageHeader actions={<WeekPicker />} className="mb-0">
        <KpiStrip>
          <CustomersKpi
            value={summary.data?.customersInWeek}
            loading={summary.isPending}
            editable={user?.role === "admin"}
            onSave={(n) => setCustomers.mutate(n)}
            saving={setCustomers.isPending}
          />
          <KpiCard
            label="Produkte im Ziel"
            value={withTarget.length > 0 ? `${reachedCount} / ${withTarget.length}` : "–"}
            hint={withTarget.length > 0 ? "Wochenziel erreicht" : "keine Ziele gesetzt"}
            icon={<TargetIcon />}
            loading={summary.isPending}
            tone={withTarget.length > 0 && reachedCount === withTarget.length ? "success" : "default"}
          />
          <KpiCard
            label="Ø Zielerreichung"
            value={formatPercent(avgPct)}
            hint="über alle Produkte mit Ziel"
            icon={<TrendingUpIcon />}
            loading={summary.isPending}
            tone={avgPct !== null && avgPct >= 1 ? "success" : "default"}
          />
          <KpiCard
            label="Verbleibende Tage"
            value={isCurrent ? formatNumber(remainingDays) : remainingDays > 0 ? formatNumber(remainingDays) : "0"}
            hint={remainingDays > 0 ? "inkl. heute, ohne Feiertage" : "Woche abgeschlossen"}
            icon={<CalendarRangeIcon />}
            loading={summary.isPending}
          />
        </KpiStrip>
      </PageHeader>

      {/* Werkzeugleiste */}
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup
          type="single"
          variant="outline"
          spacing={0}
          value={view}
          onValueChange={(v) => isView(v) && setView(v)}
          aria-label="Ansicht"
        >
          <ToggleGroupItem value="cards" aria-label="Karten" className="h-9 gap-1.5 px-3 md:h-8">
            <LayoutGridIcon className="size-4" />
            <span className="hidden sm:inline">Karten</span>
          </ToggleGroupItem>
          <ToggleGroupItem value="table" aria-label="Tabelle" className="h-9 gap-1.5 px-3 md:h-8">
            <TableIcon className="size-4" />
            <span className="hidden sm:inline">Tabelle</span>
          </ToggleGroupItem>
        </ToggleGroup>

        <ToggleGroup
          type="single"
          variant="outline"
          spacing={0}
          value={filter}
          onValueChange={(v) => isFilter(v) && setFilter(v)}
          aria-label="Filter"
        >
          <ToggleGroupItem value="all" className="h-9 px-3 md:h-8">
            Alle
          </ToggleGroupItem>
          <ToggleGroupItem value="open" className="h-9 px-3 md:h-8">
            Offen
          </ToggleGroupItem>
          <ToggleGroupItem value="reached" className="h-9 px-3 md:h-8">
            Erreicht
          </ToggleGroupItem>
        </ToggleGroup>

        <Select value={sortValueOf(sort)} onValueChange={(v) => setSort(SORT_OPTIONS.find((o) => o.value === v)?.state ?? { key: "order", dir: "asc" })}>
          <SelectTrigger className="h-9 w-auto min-w-40 md:h-8" aria-label="Sortierung">
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            {SORT_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {!summary.isPending && (
          <span className="ml-auto text-xs text-muted-foreground tabular-nums">
            {filteredCount} von {items.length} Produkten
          </span>
        )}
      </div>

      {summary.isPending ? (
        <CardGridSkeleton />
      ) : summary.isError ? (
        <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title="Keine aktiven Produkte" description="Sobald ein Admin Produkte anlegt, erscheint hier der Team-Fortschritt." />
      ) : filteredCount === 0 ? (
        <EmptyState
          title={filter === "reached" ? "Noch kein Ziel erreicht" : "Alle Ziele erreicht"}
          description={filter === "reached" ? "Sobald ein Produkt sein Wochenziel erreicht, taucht es hier auf." : "Stark - für diese Woche ist kein Ziel mehr offen."}
        />
      ) : view === "table" ? (
        <ProductTable groups={groups} days={days} sort={sort} onSort={setSort} />
      ) : sort.key !== "order" ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {groups[0]?.items.map((item) => (
            <ProductCard key={item.productId} item={item} dates={summary.data.dates} todayIso={today} />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => (
            <CategorySection
              key={group.name}
              name={group.name}
              count={group.items.length}
              open={!isCollapsed(group.name)}
              onToggle={() => toggle(group.name)}
              meta={
                <span>
                  {group.items.filter((i) => i.targetQty > 0 && i.remainingToTarget <= 0).length} /{" "}
                  {group.items.filter((i) => i.targetQty > 0).length} im Ziel
                </span>
              }
            >
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {group.items.map((item) => (
                  <ProductCard key={item.productId} item={item} dates={summary.data.dates} todayIso={today} />
                ))}
              </div>
            </CategorySection>
          ))}
        </div>
      )}
    </div>
  );
}
