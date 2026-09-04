import { useCallback, useMemo } from "react";
import { CalendarCheckIcon, PackageOpenIcon, TargetIcon, TrendingUpIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { KpiCard } from "@/components/shared/kpi-card";
import { QuarterCountdown } from "@/components/shared/quarter-countdown";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/shared/states";
import { WeekPicker } from "@/components/shared/week-picker";
import { useCellStatus } from "@/hooks/use-cell-status";
import { useIsMobile } from "@/hooks/use-mobile";
import { formatNumber, formatPercent } from "@/lib/format";
import { describeWeekDays } from "@/lib/week-days";
import { useWeekParam } from "@/lib/week-params";
import type { WeekSummaryItem } from "@/types/api";
import { DayEntry } from "./day-entry";
import { cellKey, useEntryMutations, useHistory, useWeekSummary } from "./use-absaetze";
import { WeekGrid } from "./week-grid";

export default function AbsaetzePage() {
  const { week, isCurrent } = useWeekParam();
  const isMobile = useIsMobile();
  const history = useHistory(week);
  const summary = useWeekSummary(week);
  const { setQuantity, increment } = useEntryMutations(week);
  const { statusOf, track } = useCellStatus();

  const days = useMemo(() => describeWeekDays(history.data?.dates ?? []), [history.data?.dates]);

  const teamByProductId = useMemo(() => {
    const map = new Map<number, WeekSummaryItem>();
    for (const item of summary.data?.items ?? []) map.set(item.productId, item);
    return map;
  }, [summary.data]);

  const onSet = useCallback(
    (productId: number, dayIndex: number, quantity: number) => {
      const p = setQuantity.mutateAsync({ productId, dayIndex, quantity });
      track(cellKey(productId, dayIndex), p);
      p.catch(() => {});
    },
    [setQuantity, track]
  );

  const onIncrement = useCallback(
    (productId: number, dayIndex: number, delta: number) => {
      const p = increment.mutateAsync({ productId, dayIndex, delta });
      track(cellKey(productId, dayIndex), p);
      p.catch(() => {});
    },
    [increment, track]
  );

  // KPIs
  const items = history.data?.items ?? [];
  const myWeekTotal = items.reduce((acc, i) => acc + i.total, 0);
  const todayIndex = days.findIndex((d) => d.isToday);
  const myToday = todayIndex >= 0 ? items.reduce((acc, i) => acc + (i.dayQuantities[todayIndex] ?? 0), 0) : null;
  const teamGoal = useMemo(() => {
    const withTarget = (summary.data?.items ?? []).filter((i) => i.targetQty > 0);
    if (withTarget.length === 0) return { avg: null as number | null, reached: 0, total: 0 };
    const avg = withTarget.reduce((acc, i) => acc + (i.pctTarget ?? 0), 0) / withTarget.length;
    return { avg, reached: withTarget.filter((i) => i.remainingToTarget <= 0).length, total: withTarget.length };
  }, [summary.data]);

  return (
    <div className="space-y-4">
      <PageHeader actions={<WeekPicker />} className="mb-0">
        {/* KPI-Streifen: mobil horizontal scrollbar (Snap), ab md als Raster */}
        <div className="-mx-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-3 pb-1 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 md:pb-0 lg:grid-cols-4 [&>*]:min-w-[11rem] [&>*]:shrink-0 [&>*]:snap-start md:[&>*]:min-w-0">
          <QuarterCountdown variant="card" className="sm:hidden" />
          <KpiCard
            label="Meine Absätze"
            value={formatNumber(myWeekTotal)}
            hint={isCurrent ? "diese Woche" : "in dieser Woche"}
            icon={<TrendingUpIcon />}
            loading={history.isPending}
          />
          <KpiCard
            label="Heute"
            value={myToday === null ? "–" : formatNumber(myToday)}
            hint={myToday === null ? "nicht die aktuelle Woche" : "eigene Abschlüsse"}
            icon={<CalendarCheckIcon />}
            loading={history.isPending}
            tone={myToday ? "primary" : "default"}
          />
          <KpiCard
            label="Team-Zielerreichung"
            value={formatPercent(teamGoal.avg)}
            hint={teamGoal.total > 0 ? `${teamGoal.reached} von ${teamGoal.total} Zielen erreicht` : "keine Ziele gesetzt"}
            icon={<TargetIcon />}
            loading={summary.isPending}
            tone={teamGoal.avg !== null && teamGoal.avg >= 1 ? "success" : "default"}
          />
          <KpiCard
            label="Kunden im Team"
            value={summary.data ? formatNumber(summary.data.customersInWeek) : "–"}
            hint="in dieser Woche"
            icon={<PackageOpenIcon />}
            loading={summary.isPending}
          />
        </div>
      </PageHeader>

      {history.isPending ? (
        <TableSkeleton rows={10} cols={10} />
      ) : history.isError ? (
        <ErrorState error={history.error} onRetry={() => void history.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          title="Keine aktiven Produkte"
          description="Sobald ein Admin Produkte anlegt, kannst du hier deine Absätze eintragen."
        />
      ) : isMobile ? (
        <DayEntry
          days={days}
          items={items}
          teamByProductId={teamByProductId}
          teamLoaded={!!summary.data}
          statusOf={statusOf}
          onIncrement={onIncrement}
          onSet={onSet}
        />
      ) : (
        <WeekGrid
          days={days}
          items={items}
          teamByProductId={teamByProductId}
          teamLoaded={!!summary.data}
          statusOf={statusOf}
          onCommit={onSet}
        />
      )}
    </div>
  );
}
