import { useMemo, useState } from "react";
import { SearchIcon, XIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/shared/states";
import { WeekPicker } from "@/components/shared/week-picker";
import { useWeekSummary } from "@/features/absaetze/use-absaetze";
import { useAuth } from "@/hooks/use-auth";
import { describeWeekDays } from "@/lib/week-days";
import { useWeekParam } from "@/lib/week-params";
import { CustomersKpi } from "./customers-kpi";
import { ProductTable, type SortState } from "./product-table";
import { useSetCustomers } from "./use-customers";

type Filter = "all" | "open" | "reached" | "none";

export default function WochenmonitoringPage() {
  const { week, isCurrent, isFuture } = useWeekParam();
  const { user } = useAuth();
  const summary = useWeekSummary(week);
  const setCustomers = useSetCustomers(week);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState<SortState>({ key: "order", dir: "asc" });
  const [showDays, setShowDays] = useState(false);
  const [showRates, setShowRates] = useState(false);
  const days = useMemo(() => describeWeekDays(summary.data?.dates ?? []), [summary.data?.dates]);
  const items = useMemo(() => summary.data?.items ?? [], [summary.data?.items]);
  const categories = [...new Set(items.map((i) => i.groupName))];
  const targets = items.filter((i) => i.targetQty > 0);
  const reached = targets.filter((i) => i.remainingToTarget <= 0).length;
  const open = targets.length - reached;
  const remainingDays = days.filter((d) => !d.isPast && !d.holiday).length;
  const active = filter !== "all" || search !== "" || category !== "all";
  const groups = useMemo(() => {
    const filtered = items.filter(
      (i) =>
        (category === "all" || i.groupName === category) &&
        i.name.toLocaleLowerCase("de").includes(search.trim().toLocaleLowerCase("de")) &&
        (filter === "all" ||
          (filter === "none"
            ? i.targetQty <= 0
            : i.targetQty > 0 && (filter === "open" ? i.remainingToTarget > 0 : i.remainingToTarget <= 0)))
    );
    const grouped = new Map<string, typeof items>();
    for (const item of filtered) grouped.set(item.groupName, [...(grouped.get(item.groupName) ?? []), item]);
    return [...grouped].map(([name, products]) => ({
      name,
      items: [...products].sort((a, b) => {
        const dir = sort.dir === "asc" ? 1 : -1;
        if (sort.key === "name") return a.name.localeCompare(b.name, "de") * dir;
        if (sort.key === "pct") return ((a.pctTarget ?? -1) - (b.pctTarget ?? -1)) * dir;
        if (sort.key === "remaining") return (a.remainingToTarget - b.remainingToTarget) * dir;
        return 0;
      }),
    }));
  }, [items, category, search, filter, sort]);
  const count = groups.reduce((sum, g) => sum + g.items.length, 0);
  function reset() {
    setSearch("");
    setCategory("all");
    setFilter("all");
  }

  return (
    <div className="page-stack">
      <PageHeader
        description="Der Teamstand im Überblick. Vergleiche Ziele und öffne ein Produkt für die Tageswerte."
        actions={<WeekPicker />}
        className="mb-0"
      />
      {!isCurrent && (
        <p className="rounded-lg border bg-muted/40 px-4 py-3 text-sm">
          {isFuture
            ? "Zukünftige Woche · noch keine abgeschlossene Auswertung."
            : "Vergangene Woche · die Auswertung verwendet die aktuell gültigen Produktziele."}
        </p>
      )}
      <section aria-label="Zusammenfassung der Woche" className="grid gap-4 lg:grid-cols-[1fr_280px]">
        <dl className="grid grid-cols-1 divide-y rounded-xl border bg-card min-[400px]:grid-cols-3 min-[400px]:divide-x min-[400px]:divide-y-0">
          <div className="p-5">
            <dt className="text-sm text-muted-foreground">Produktziele erreicht</dt>
            <dd className="mt-2 text-3xl font-semibold tracking-tight">
              {summary.isPending ? "–" : reached}
              <span className="ml-2 text-base font-normal text-muted-foreground">von {targets.length}</span>
            </dd>
          </div>
          <div className="p-5">
            <dt className="text-sm text-muted-foreground">Ziele noch offen</dt>
            <dd className="mt-2 text-3xl font-semibold tracking-tight">{summary.isPending ? "–" : open}</dd>
          </div>
          <div className="p-5">
            <dt className="text-sm text-muted-foreground">Werktage verbleibend</dt>
            <dd className="mt-2 text-3xl font-semibold tracking-tight">
              {summary.isPending ? "–" : remainingDays}
            </dd>
            <p className="mt-1 text-xs text-muted-foreground">
              {isCurrent
                ? "inkl. heute, ohne NRW-Feiertage"
                : isFuture
                  ? "Mo–Sa, ohne NRW-Feiertage"
                  : "Woche abgeschlossen"}
            </p>
          </div>
        </dl>
        <CustomersKpi
          key={`${week.isoYear}-${week.isoWeek}`}
          value={summary.data?.customersInWeek}
          loading={summary.isPending}
          editable={user?.role === "admin"}
          onSave={(n) => setCustomers.mutateAsync(n)}
          saving={setCustomers.isPending}
        />
      </section>
      <section aria-label="Produkte vergleichen" className="space-y-4">
        <div className="workspace-toolbar">
          <div className="relative w-full sm:w-64">
            <SearchIcon
              className="pointer-events-none absolute top-3 left-3 size-4 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label="Produkt suchen"
              placeholder="Produkt suchen…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-10 pl-9"
            />
          </div>
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger className="h-10 w-full sm:w-48" aria-label="Kategorie">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Alle Kategorien</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={sort.key + ":" + sort.dir}
            onValueChange={(v) => {
              const [key, dir] = v.split(":");
              setSort({ key: key as SortState["key"], dir: dir as SortState["dir"] });
            }}
          >
            <SelectTrigger className="h-10 w-full sm:w-56" aria-label="Sortierung innerhalb der Kategorien">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="order:asc">Produktreihenfolge</SelectItem>
              <SelectItem value="remaining:desc">Größte Fehlmenge zuerst</SelectItem>
              <SelectItem value="pct:asc">Niedrigster Fortschritt zuerst</SelectItem>
              <SelectItem value="pct:desc">Höchster Fortschritt zuerst</SelectItem>
              <SelectItem value="name:asc">Produktname A–Z</SelectItem>
            </SelectContent>
          </Select>
          {active && (
            <Button variant="ghost" onClick={reset}>
              <XIcon /> Zurücksetzen
            </Button>
          )}
        </div>
        <div className="workspace-toolbar justify-between">
          <ToggleGroup
            type="single"
            variant="outline"
            value={filter}
            onValueChange={(v) => v && setFilter(v as Filter)}
            aria-label="Produktziele filtern"
            className="flex-wrap justify-start"
          >
            <ToggleGroupItem value="all" className="h-10 px-3">
              Alle <span className="text-muted-foreground">{items.length}</span>
            </ToggleGroupItem>
            <ToggleGroupItem value="open" className="h-10 px-3">
              Offen <span className="text-muted-foreground">{open}</span>
            </ToggleGroupItem>
            <ToggleGroupItem value="reached" className="h-10 px-3">
              Erreicht <span className="text-muted-foreground">{reached}</span>
            </ToggleGroupItem>
            <ToggleGroupItem value="none" className="h-10 px-3">
              Ohne Ziel <span className="text-muted-foreground">{items.length - targets.length}</span>
            </ToggleGroupItem>
          </ToggleGroup>
          <div className="hidden items-center gap-4 text-sm md:flex">
            <label className="flex min-h-10 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={showDays}
                onChange={(e) => setShowDays(e.target.checked)}
                className="size-4 accent-primary"
              />
              Tageswerte
            </label>
            <label className="flex min-h-10 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={showRates}
                onChange={(e) => setShowRates(e.target.checked)}
                className="size-4 accent-primary"
              />
              Kundenraten
            </label>
          </div>
        </div>
        <p className="text-xs text-muted-foreground" role="status">
          {count} von {items.length} Produkten · Sortierung innerhalb der Kategorien
        </p>
        {summary.isPending ? (
          <TableSkeleton rows={8} cols={5} />
        ) : summary.isError && !summary.data ? (
          <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            title="Noch keine Produkte"
            description="Aktive Produkte erscheinen hier mit ihrem Teamfortschritt."
          />
        ) : count === 0 ? (
          <EmptyState
            title="Keine passenden Produkte"
            description="Passe die Suche an oder setze die Filter zurück."
            action={
              <Button variant="outline" onClick={reset}>
                Filter zurücksetzen
              </Button>
            }
          />
        ) : (
          <ProductTable
            groups={groups}
            days={days}
            sort={sort}
            onSort={setSort}
            showDays={showDays}
            showRates={showRates}
          />
        )}
        {summary.isError && summary.data && (
          <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />
        )}
        <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">
          Fortschritt beschreibt den erreichten Anteil am Wochenziel, keine Prognose. Summenprodukte und ihre
          Bestandteile sind eigene Produktziele. Tageswerte von 0 unterscheiden nicht zwischen keinem
          Abschluss und noch fehlender Erfassung.
        </p>
      </section>
    </div>
  );
}
