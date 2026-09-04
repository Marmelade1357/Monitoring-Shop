import { useCallback, useMemo, useState } from "react";
import { DownloadIcon, LayoutListIcon, TrophyIcon, UsersIcon, TrendingUpIcon, CalendarDaysIcon, UserIcon } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { KpiCard } from "@/components/shared/kpi-card";
import { KpiStrip } from "@/components/shared/kpi-strip";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/shared/states";
import { WeekPicker } from "@/components/shared/week-picker";
import { useCellStatus } from "@/hooks/use-cell-status";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { downloadCsv } from "@/lib/csv";
import { DAY_LABELS, formatNumber } from "@/lib/format";
import { describeWeekDays } from "@/lib/week-days";
import { useWeekParam } from "@/lib/week-params";
import type { WeekBreakdown } from "@/types/api";
import { ByProductView } from "./by-product-view";
import { ByUserView } from "./by-user-view";
import { breakdownCellKey, useAdminEntryMutation, useBreakdown } from "./use-breakdown";

type View = "product" | "user";
const isView = (v: unknown): v is View => v === "product" || v === "user";
const isBool = (v: unknown): v is boolean => typeof v === "boolean";

function buildCsv(data: WeekBreakdown): (string | number)[][] {
  const head = ["Produkt", "Kategorie", "Mitarbeiter", ...data.dates, "Woche"];
  const rows: (string | number)[][] = [head];
  for (const item of data.items) {
    for (const u of item.byUser) {
      if (u.total === 0) continue;
      rows.push([item.name, item.groupName, u.displayName, ...u.dayQuantities, u.total]);
    }
  }
  return rows;
}

export default function AufschluesselungPage() {
  const { week } = useWeekParam();
  const breakdown = useBreakdown(week);
  const mutation = useAdminEntryMutation(week);
  const { statusOf, track } = useCellStatus();

  const [view, setView] = useLocalStorage<View>("monitoring-shop-bd-view", "product", isView);
  const [showEmpty, setShowEmpty] = useLocalStorage<boolean>("monitoring-shop-bd-show-empty", false, isBool);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);

  const data = breakdown.data;
  const days = useMemo(() => describeWeekDays(data?.dates ?? []), [data?.dates]);

  const onCommit = useCallback(
    (userId: number, productId: number, dayIndex: number, quantity: number) => {
      const p = mutation.mutateAsync({ userId, productId, dayIndex, quantity });
      track(breakdownCellKey(userId, productId, dayIndex), p);
      p.catch(() => {});
    },
    [mutation, track]
  );

  // KPIs - berechnete Produkte (Postpaid) zählen Komponenten mit und werden hier nicht doppelt gezählt.
  const kpis = useMemo(() => {
    if (!data) return null;
    const plain = data.items.filter((i) => !i.isComputed);
    const total = plain.reduce((acc, i) => acc + i.byUser.reduce((a, u) => a + u.total, 0), 0);
    const byDay = data.dates.map((_, d) =>
      plain.reduce((acc, i) => acc + i.byUser.reduce((a, u) => a + (u.dayQuantities[d] ?? 0), 0), 0)
    );
    const bestDayIdx = byDay.reduce((best, v, i) => (v > byDay[best] ? i : best), 0);
    const productTotals = data.items.map((i) => ({ name: i.name, total: i.byUser.reduce((a, u) => a + u.total, 0) }));
    const top = productTotals.reduce<{ name: string; total: number } | null>(
      (best, p) => (p.total > 0 && (!best || p.total > best.total) ? p : best),
      null
    );
    const activeUserIds = new Set<number>();
    for (const item of data.items) for (const u of item.byUser) if (u.total > 0) activeUserIds.add(u.userId);
    return {
      total,
      bestDay: byDay[bestDayIdx] > 0 ? { label: DAY_LABELS[bestDayIdx], value: byDay[bestDayIdx] } : null,
      top,
      activeUsers: activeUserIds.size,
      users: data.users.length,
    };
  }, [data]);

  function exportCsv() {
    if (!data) return;
    const rows = buildCsv(data);
    if (rows.length <= 1) {
      toast.info("Keine Absätze zum Exportieren in dieser Woche.");
      return;
    }
    downloadCsv(`aufschluesselung-kw${String(week.isoWeek).padStart(2, "0")}-${week.isoYear}.csv`, rows);
    toast.success("CSV exportiert", { description: `${rows.length - 1} Zeilen` });
  }

  return (
    <div className="space-y-4">
      <PageHeader actions={<WeekPicker />} className="mb-0">
        <KpiStrip>
          <KpiCard
            label="Absätze im Team"
            value={kpis ? formatNumber(kpis.total) : "–"}
            hint="ohne automatisch berechnete Produkte"
            icon={<TrendingUpIcon />}
            loading={breakdown.isPending}
          />
          <KpiCard
            label="Top-Produkt"
            value={kpis?.top ? <span className="text-lg leading-tight">{kpis.top.name}</span> : "–"}
            hint={kpis?.top ? `${formatNumber(kpis.top.total)} Abschlüsse` : "noch keine Abschlüsse"}
            icon={<TrophyIcon />}
            loading={breakdown.isPending}
            tone={kpis?.top ? "primary" : "default"}
          />
          <KpiCard
            label="Aktive Mitarbeiter"
            value={kpis ? `${kpis.activeUsers} / ${kpis.users}` : "–"}
            hint="mit mindestens einem Abschluss"
            icon={<UsersIcon />}
            loading={breakdown.isPending}
          />
          <KpiCard
            label="Stärkster Tag"
            value={kpis?.bestDay ? kpis.bestDay.label : "–"}
            hint={kpis?.bestDay ? `${formatNumber(kpis.bestDay.value)} Abschlüsse` : "noch keine Abschlüsse"}
            icon={<CalendarDaysIcon />}
            loading={breakdown.isPending}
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
          aria-label="Sicht"
        >
          <ToggleGroupItem value="product" className="h-9 gap-1.5 px-3 md:h-8">
            <LayoutListIcon className="size-4" aria-hidden="true" />
            Nach Produkt
          </ToggleGroupItem>
          <ToggleGroupItem value="user" className="h-9 gap-1.5 px-3 md:h-8">
            <UserIcon className="size-4" aria-hidden="true" />
            Nach Mitarbeiter
          </ToggleGroupItem>
        </ToggleGroup>

        {view === "product" && (
          <div className="flex items-center gap-2 pl-1">
            <Switch id="show-empty" checked={showEmpty} onCheckedChange={setShowEmpty} />
            <Label htmlFor="show-empty" className="text-sm font-normal text-muted-foreground">
              Leere anzeigen
            </Label>
          </div>
        )}

        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="outline" size="sm" className="ml-auto" onClick={exportCsv} disabled={!data}>
              <DownloadIcon data-icon="inline-start" />
              CSV
            </Button>
          </TooltipTrigger>
          <TooltipContent>Alle Absätze der Woche je Produkt und Mitarbeiter als CSV (Excel)</TooltipContent>
        </Tooltip>
      </div>

      <p className="text-sm text-muted-foreground">
        Tageswerte lassen sich direkt bearbeiten, z. B. nach einer Stornierung. Änderungen wirken sofort auf
        Wochenmonitoring und die Ansicht des Mitarbeiters.
      </p>

      {breakdown.isPending ? (
        <TableSkeleton rows={8} cols={8} />
      ) : breakdown.isError ? (
        <ErrorState error={breakdown.error} onRetry={() => void breakdown.refetch()} />
      ) : !data || data.users.length === 0 ? (
        <EmptyState
          icon={<UsersIcon />}
          title="Noch keine Mitarbeiter"
          description="Lege unter Admin › Benutzer Mitarbeiter an, dann erscheinen ihre Absätze hier."
        />
      ) : data.items.length === 0 ? (
        <EmptyState title="Keine aktiven Produkte" description="Unter Admin › Produkte lassen sich Produkte anlegen." />
      ) : view === "product" ? (
        <ByProductView data={data} days={days} showEmpty={showEmpty} statusOf={statusOf} onCommit={onCommit} />
      ) : (
        <ByUserView
          data={data}
          days={days}
          selectedUserId={selectedUserId}
          onSelectUser={setSelectedUserId}
          statusOf={statusOf}
          onCommit={onCommit}
        />
      )}
    </div>
  );
}
