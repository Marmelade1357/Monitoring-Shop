import { useCallback, useMemo, useState } from "react";
import {
  DownloadIcon,
  LayoutListIcon,
  UsersIcon,
  TrendingUpIcon,
  UserIcon,
  PencilIcon,
  CheckIcon,
} from "lucide-react";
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
import { formatNumber } from "@/lib/format";
import { describeWeekDays } from "@/lib/week-days";
import { useWeekParam } from "@/lib/week-params";
import type { WeekBreakdown } from "@/types/api";
import { ByProductView } from "./by-product-view";
import { ByUserView } from "./by-user-view";
import { breakdownCellKey, useAdminEntryMutation, useBreakdown } from "./use-breakdown";
import { useAuth } from "@/hooks/use-auth";
import { errorMessage } from "@/lib/api";
import { directDays } from "@/lib/direct-quantities";
import {
  readEntryDrafts,
  settleEntryDraft,
  updateEntryDrafts,
  useEntryDrafts,
} from "@/features/absaetze/entry-drafts";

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
  const { user } = useAuth();
  return <BreakdownWorkspace key={`${user?.id}:${week.isoYear}:${week.isoWeek}`} />;
}

function BreakdownWorkspace() {
  const { week } = useWeekParam();
  const { user } = useAuth();
  const breakdown = useBreakdown(week);
  const mutation = useAdminEntryMutation(week);
  const { statusOf: savedStatus, track, clear } = useCellStatus();
  const draftKey = `monitoring-breakdown-drafts:${user?.id}:${week.isoYear}:${week.isoWeek}`;
  const drafts = useEntryDrafts(draftKey);
  const failed = Object.values(drafts).filter((draft) => draft.status === "error");
  const statusOf = (key: string) => drafts[key]?.status ?? savedStatus(key);

  const [view, setView] = useLocalStorage<View>("monitoring-shop-bd-view", "product", isView);
  const [showEmpty, setShowEmpty] = useLocalStorage<boolean>("monitoring-shop-bd-show-empty", false, isBool);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [editingWeek, setEditingWeek] = useState<string | null>(null);
  const weekKey = `${week.isoYear}-${week.isoWeek}`;
  const editing = editingWeek === weekKey;

  const data = useMemo(
    () =>
      breakdown.data && {
        ...breakdown.data,
        items: breakdown.data.items.map((item) => ({
          ...item,
          byUser: item.byUser.map((person) => {
            const dayQuantities = person.dayQuantities.map(
              (quantity, i) =>
                drafts[breakdownCellKey(person.userId, item.productId, i)]?.quantity ?? quantity
            );
            const ownDayQuantities = directDays({ ...person, isComputed: item.isComputed }).map(
              (quantity, i) => Math.max(0, quantity + dayQuantities[i] - person.dayQuantities[i])
            );
            return {
              ...person,
              dayQuantities,
              ownDayQuantities,
              ownTotal: ownDayQuantities.reduce((a, b) => a + b, 0),
              total: dayQuantities.reduce((a, b) => a + b, 0),
            };
          }),
        })),
      },
    [breakdown.data, drafts]
  );
  const days = useMemo(() => describeWeekDays(data?.dates ?? []), [data?.dates]);

  const onCommit = useCallback(
    (userId: number, productId: number, dayIndex: number, quantity: number) => {
      if (!editing) return;
      const key = breakdownCellKey(userId, productId, dayIndex);
      const revision = (readEntryDrafts(draftKey)[key]?.revision ?? 0) + 1;
      updateEntryDrafts(draftKey, (prev) => ({
        ...prev,
        [key]: { userId, productId, dayIndex, quantity, revision, status: "saving" },
      }));
      const p = mutation.mutateAsync({ userId, productId, dayIndex, quantity });
      track(key, p);
      void p
        .then(() => settleEntryDraft(draftKey, key, revision))
        .catch((error: unknown) => settleEntryDraft(draftKey, key, revision, errorMessage(error)));
    },
    [mutation, track, editing, draftKey]
  );

  // KPIs - berechnete Produkte (Postpaid) zählen Komponenten mit und werden hier nicht doppelt gezählt.
  const kpis = useMemo(() => {
    if (!data) return null;
    const total = data.items.reduce(
      (acc, i) => acc + i.byUser.reduce((a, u) => a + (u.ownTotal ?? (i.isComputed ? 0 : u.total)), 0),
      0
    );
    const activeUserIds = new Set<number>();
    for (const item of data.items) for (const u of item.byUser) if (u.total > 0) activeUserIds.add(u.userId);
    return {
      total,
      activeUsers: activeUserIds.size,
      users: data.users.length,
    };
  }, [data]);

  function exportCsv() {
    if (!breakdown.data) return;
    const rows = buildCsv(breakdown.data);
    if (rows.length <= 1) {
      toast.info("Keine Absätze zum Exportieren in dieser Woche.");
      return;
    }
    downloadCsv(`aufschluesselung-kw${String(week.isoWeek).padStart(2, "0")}-${week.isoYear}.csv`, rows);
    toast.success("CSV exportiert", { description: `${rows.length - 1} Zeilen` });
  }

  return (
    <div className="space-y-6">
      <PageHeader actions={<WeekPicker />} className="mb-0">
        <KpiStrip className="lg:grid-cols-2">
          <KpiCard
            label="Absätze im Team"
            value={kpis ? formatNumber(kpis.total) : "–"}
            hint="direkte Einträge, ohne Doppelzählung"
            icon={<TrendingUpIcon />}
            loading={breakdown.isPending}
          />
          <KpiCard
            label="Aktive Mitarbeiter"
            value={kpis ? `${kpis.activeUsers} / ${kpis.users}` : "–"}
            hint="mit mindestens einem Abschluss"
            icon={<UsersIcon />}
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
          <ToggleGroupItem value="product" className="h-11 gap-2 px-4">
            <LayoutListIcon className="size-4" aria-hidden="true" />
            Nach Produkt
          </ToggleGroupItem>
          <ToggleGroupItem value="user" className="h-11 gap-2 px-4">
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
            <Button
              variant="outline"
              size="sm"
              className="ml-auto"
              onClick={exportCsv}
              disabled={!data || Object.keys(drafts).length > 0}
            >
              <DownloadIcon data-icon="inline-start" />
              Ganze Woche als CSV
            </Button>
          </TooltipTrigger>
          <TooltipContent>Alle Absätze der Woche je Produkt und Mitarbeiter als CSV (Excel)</TooltipContent>
        </Tooltip>
      </div>

      <div className="flex flex-wrap items-center gap-4 rounded-xl border bg-card p-4">
        <div className="mr-auto space-y-1 text-sm">
          <p className="font-medium">
            {editing
              ? "Bearbeitungsmodus · jede bestätigte Eingabe wird sofort gespeichert"
              : "Lesemodus · Beiträge vergleichen und nachvollziehen"}
          </p>
          <p className="text-muted-foreground">
            {editing
              ? "Prüfe Person, Produkt und Datum. Summenprodukte bleiben bearbeitbar: Die Eingabe legt die Gesamtsumme inklusive ihrer Bestandteile fest."
              : "Zum Korrigieren den Bearbeitungsmodus aktivieren. Gesamtsummen zählen direkte Einträge, ohne Bestandteile doppelt zu erfassen."}
          </p>
        </div>
        <Button
          variant={editing ? "default" : "outline"}
          disabled={mutation.isPending || !data}
          onClick={() => setEditingWeek(editing ? null : weekKey)}
        >
          {editing ? <CheckIcon /> : <PencilIcon />}
          {editing ? "Bearbeiten beenden" : "Werte bearbeiten"}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Export: alle Mitarbeiter und Produkte mit Absätzen in der gewählten Woche, einschließlich separat
        ausgewiesener berechneter Produkte. Ansichtsfilter und Mitarbeiterauswahl schränken den Export nicht
        ein.
      </p>
      {Object.keys(drafts).length > 0 && (
        <p role="status" className="text-sm text-muted-foreground">
          Die Anzeige enthält unbestätigte Entwürfe. Der Export ist bis zum Speichern oder Verwerfen gesperrt.
        </p>
      )}
      {failed.length > 0 && (
        <section
          aria-label="Nicht gespeicherte Korrekturen"
          className="space-y-3 rounded-lg border border-destructive/40 p-4"
        >
          <h2 className="font-semibold text-destructive">Nicht gespeicherte Korrekturen</h2>
          {failed.map((draft) => {
            const key = breakdownCellKey(draft.userId ?? 0, draft.productId, draft.dayIndex);
            return (
              <div key={key} className="flex flex-wrap items-center gap-3 text-sm">
                <div className="flex-1">
                  <p>
                    {data?.users.find((u) => u.id === draft.userId)?.display_name} ·{" "}
                    {data?.items.find((i) => i.productId === draft.productId)?.name} ·{" "}
                    {days[draft.dayIndex]?.dayMonth}: {draft.quantity}
                  </p>
                  <p className="text-xs text-muted-foreground">{draft.error}</p>
                </div>
                <Button
                  variant="outline"
                  disabled={!editing}
                  onClick={() =>
                    draft.userId && onCommit(draft.userId, draft.productId, draft.dayIndex, draft.quantity)
                  }
                >
                  Erneut speichern
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    clear(key);
                    updateEntryDrafts(draftKey, (prev) => {
                      const next = { ...prev };
                      delete next[key];
                      return next;
                    });
                  }}
                >
                  Entwurf verwerfen
                </Button>
              </div>
            );
          })}
        </section>
      )}

      {breakdown.isPending ? (
        <TableSkeleton rows={8} cols={8} />
      ) : breakdown.isError && !data ? (
        <ErrorState error={breakdown.error} onRetry={() => void breakdown.refetch()} />
      ) : !data || data.users.length === 0 ? (
        <EmptyState
          icon={<UsersIcon />}
          title="Noch keine Mitarbeiter"
          description="Lege unter Admin › Benutzer Mitarbeiter an, dann erscheinen ihre Absätze hier."
        />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="Keine aktiven Produkte"
          description="Unter Admin › Produkte lassen sich Produkte anlegen."
        />
      ) : view === "product" ? (
        <ByProductView
          editing={editing}
          data={data}
          days={days}
          showEmpty={showEmpty}
          statusOf={statusOf}
          onCommit={onCommit}
        />
      ) : (
        <ByUserView
          editing={editing}
          data={data}
          days={days}
          selectedUserId={selectedUserId}
          onSelectUser={setSelectedUserId}
          statusOf={statusOf}
          onCommit={onCommit}
        />
      )}
      {breakdown.isError && data && (
        <ErrorState error={breakdown.error} onRetry={() => void breakdown.refetch()} />
      )}
    </div>
  );
}
