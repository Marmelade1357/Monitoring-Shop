import { useCallback, useEffect, useMemo, useState } from "react";
import { SearchIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/shared/states";
import { WeekPicker } from "@/components/shared/week-picker";
import { useCellStatus } from "@/hooks/use-cell-status";
import { useAuth } from "@/hooks/use-auth";
import { useIsMobile } from "@/hooks/use-mobile";
import { formatNumber } from "@/lib/format";
import { errorMessage } from "@/lib/api";
import { describeWeekDays } from "@/lib/week-days";
import { useWeekParam } from "@/lib/week-params";
import type { WeekSummaryItem } from "@/types/api";
import { DayEntry } from "./day-entry";
import { cellKey, useEntryMutations, useHistory, useWeekSummary } from "./use-absaetze";
import { readEntryDrafts, settleEntryDraft, updateEntryDrafts, useEntryDrafts } from "./entry-drafts";
import { WeekGrid } from "./week-grid";
import { directDays, directTotal } from "@/lib/direct-quantities";

export default function AbsaetzePage() {
  const { week } = useWeekParam();
  const { user } = useAuth();
  return <WeekWorkspace key={user?.id + ":" + week.isoYear + ":" + week.isoWeek} />;
}

function WeekWorkspace() {
  const { week, isCurrent } = useWeekParam();
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const history = useHistory(week);
  const summary = useWeekSummary(week);
  const { setQuantity } = useEntryMutations(week);
  const { statusOf: confirmedStatus, track, clear } = useCellStatus();
  const [search, setSearch] = useState("");
  const draftKey = "monitoring-entry-drafts:" + user?.id + ":" + week.isoYear + ":" + week.isoWeek;
  const drafts = useEntryDrafts(draftKey);
  const saving = Object.values(drafts).filter((d) => d.status === "saving").length;
  const failed = Object.values(drafts).filter((d) => d.status === "error");
  const days = useMemo(() => describeWeekDays(history.data?.dates ?? []), [history.data?.dates]);
  const teamByProductId = useMemo(
    () => new Map<number, WeekSummaryItem>((summary.data?.items ?? []).map((item) => [item.productId, item])),
    [summary.data]
  );
  const serverItems = useMemo(() => history.data?.items ?? [], [history.data?.items]);
  const items = useMemo(
    () =>
      serverItems.map((item) => {
        const dayQuantities = item.dayQuantities.map(
          (q, i) => drafts[cellKey(item.productId, i)]?.quantity ?? q
        );
        const ownDayQuantities = directDays(item).map((q, i) =>
          Math.max(0, q + dayQuantities[i] - item.dayQuantities[i])
        );
        return { ...item, dayQuantities, ownDayQuantities, total: dayQuantities.reduce((a, b) => a + b, 0) };
      }),
    [serverItems, drafts]
  );
  const filtered = items.filter((item) =>
    item.name.toLocaleLowerCase("de").includes(search.trim().toLocaleLowerCase("de"))
  );
  const total = items.reduce((sum, item) => sum + directTotal(item), 0);
  const todayIndex = days.findIndex((d) => d.isToday);
  const today =
    todayIndex >= 0 ? items.reduce((sum, item) => sum + (directDays(item)[todayIndex] ?? 0), 0) : null;

  useEffect(() => {
    function beforeUnload(event: BeforeUnloadEvent) {
      if (!Object.keys(readEntryDrafts(draftKey)).length) return;
      event.preventDefault();
    }
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [draftKey]);

  const onSet = useCallback(
    (productId: number, dayIndex: number, quantity: number) => {
      if (!Number.isSafeInteger(quantity) || quantity < 0) return;
      const cell = cellKey(productId, dayIndex);
      const revision = (readEntryDrafts(draftKey)[cell]?.revision ?? 0) + 1;
      updateEntryDrafts(draftKey, (prev) => ({
        ...prev,
        [cell]: { productId, dayIndex, quantity, revision, status: "saving" },
      }));
      const request = setQuantity.mutateAsync({ productId, dayIndex, quantity });
      track(cell, request);
      void request
        .then(() => settleEntryDraft(draftKey, cell, revision))
        .catch((err: unknown) =>
          settleEntryDraft(
            draftKey,
            cell,
            revision,
            errorMessage(err, "Nicht gespeichert. Bitte erneut versuchen.")
          )
        );
    },
    [draftKey, setQuantity, track]
  );

  function onIncrement(productId: number, dayIndex: number, delta: number) {
    const draft = readEntryDrafts(draftKey)[cellKey(productId, dayIndex)];
    const previous =
      draft?.quantity ?? serverItems.find((i) => i.productId === productId)?.dayQuantities[dayIndex] ?? 0;
    onSet(productId, dayIndex, Math.max(0, previous + delta));
  }
  const statusOf = (cell: string) => drafts[cell]?.status ?? confirmedStatus(cell);

  return (
    <div className="page-stack">
      <PageHeader
        description="Trage deine eigenen Abschlüsse ein. Teamwerte rechts dienen zur Orientierung."
        actions={<WeekPicker />}
        className="mb-0"
      />
      {!isCurrent && (
        <p className="rounded-lg border bg-muted/40 px-4 py-3 text-sm">
          Du bearbeitest eine andere Kalenderwoche. Prüfe das Datum vor der Eingabe.
        </p>
      )}
      <div className="workspace-toolbar justify-between">
        <div className="relative w-full sm:w-72">
          <SearchIcon
            className="pointer-events-none absolute top-3 left-3 size-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Produkte zur Erfassung suchen"
            placeholder="Produkt suchen…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-10 pl-9"
          />
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <span>
            Meine Woche{" "}
            <strong className="ml-2 text-lg">{history.isPending ? "–" : formatNumber(total)}</strong>
          </span>
          {today !== null && (
            <span>
              Heute <strong className="ml-2 text-lg">{formatNumber(today)}</strong>
            </span>
          )}
          <span role="status" className={failed.length ? "text-destructive" : "text-muted-foreground"}>
            {saving
              ? saving + " Eingaben werden gespeichert…"
              : failed.length
                ? failed.length + " Eingaben nicht gespeichert"
                : "Speichert beim Verlassen des Feldes"}
          </span>
        </div>
      </div>
      {failed.length > 0 && (
        <section
          aria-label="Nicht gespeicherte Eingaben"
          className="space-y-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4"
        >
          <h2 className="text-sm font-semibold text-destructive">
            Diese Eingaben sind noch nicht gespeichert
          </h2>
          {failed.map((draft) => {
            const name =
              serverItems.find((i) => i.productId === draft.productId)?.name ?? "Produkt " + draft.productId;
            const server = serverItems.find((i) => i.productId === draft.productId)?.dayQuantities[
              draft.dayIndex
            ];
            return (
              <div
                key={cellKey(draft.productId, draft.dayIndex)}
                className="flex flex-wrap items-center gap-3 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {name} · {days[draft.dayIndex]?.longLabel}: Entwurf {draft.quantity}, Server{" "}
                    {server ?? "–"}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{draft.error}</p>
                </div>
                <Button
                  variant="outline"
                  onClick={() => onSet(draft.productId, draft.dayIndex, draft.quantity)}
                >
                  Erneut speichern
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    clear(cellKey(draft.productId, draft.dayIndex));
                    updateEntryDrafts(draftKey, (prev) => {
                      const next = { ...prev };
                      delete next[cellKey(draft.productId, draft.dayIndex)];
                      return next;
                    });
                  }}
                >
                  Serverwert übernehmen
                </Button>
              </div>
            );
          })}
        </section>
      )}
      {history.isPending ? (
        <TableSkeleton rows={10} cols={10} />
      ) : history.isError && !history.data ? (
        <ErrorState error={history.error} onRetry={() => void history.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          title="Keine aktiven Produkte"
          description="Sobald ein Admin Produkte anlegt, kannst du hier deine Absätze eintragen."
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Kein passendes Produkt"
          description="Versuche einen anderen Namen oder zeige alle Produkte."
          action={
            <Button variant="outline" onClick={() => setSearch("")}>
              Suche zurücksetzen
            </Button>
          }
        />
      ) : isMobile ? (
        <DayEntry
          days={days}
          items={filtered}
          teamByProductId={teamByProductId}
          teamLoaded={!!summary.data}
          statusOf={statusOf}
          onIncrement={onIncrement}
          onSet={onSet}
        />
      ) : (
        <WeekGrid
          days={days}
          items={filtered}
          teamByProductId={teamByProductId}
          teamLoaded={!!summary.data}
          statusOf={statusOf}
          onCommit={onSet}
        />
      )}
      {history.isError && history.data && (
        <ErrorState error={history.error} onRetry={() => void history.refetch()} />
      )}
      {summary.isError && (
        <p role="status" className="text-sm text-warning">
          Teamwerte konnten nicht aktualisiert werden. Deine eigenen Eingaben bleiben möglich.{" "}
          <Button variant="link" onClick={() => void summary.refetch()}>
            Erneut laden
          </Button>
        </p>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">
        {search ? filtered.length + " von " + items.length + " Produkten. " : ""}Summen zählen automatisch
        berechnete Produkte nicht doppelt.{" "}
        {Object.keys(drafts).length > 0 ? "Angezeigte eigene Summen enthalten unbestätigte Entwürfe. " : ""}
        <span className="hidden md:inline">
          Tab: nächstes Feld · Enter: nächste Zeile · ↑/↓: Wert ändern · Escape: aktuelle Eingabe verwerfen.
        </span>
      </p>
    </div>
  );
}
