import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";
import type { IsoWeekRef } from "@/lib/week-params";
import type { HistoryResponse, TodayChangedEntry, WeekSummary } from "@/types/api";

/* ------------------------------------------------------------------------------------
   Query-Keys
   Alle Wochen-Daten hängen unter ["week", isoYear, isoWeek, …]. Das Socket-Event
   `week:changed` invalidiert genau diesen Präfix (siehe hooks/use-socket.tsx), damit
   Team-Summen live nachziehen, wenn Kollegen eintragen.
   ------------------------------------------------------------------------------------ */

export const weekKeys = {
  all: (w: IsoWeekRef) => ["week", w.isoYear, w.isoWeek] as const,
  history: (w: IsoWeekRef) => ["week", w.isoYear, w.isoWeek, "history"] as const,
  summary: (w: IsoWeekRef) => ["week", w.isoYear, w.isoWeek, "summary"] as const,
  breakdown: (w: IsoWeekRef) => ["week", w.isoYear, w.isoWeek, "breakdown"] as const,
};

/** Mutation-Key aller Eintrags-Speicherungen einer Woche (eigene und Admin-Korrekturen). */
export const entriesMutationKey = (w: IsoWeekRef) => ["entries", w.isoYear, w.isoWeek] as const;

/** Schlüssel einer Zelle (Produkt × Tag) für Speicherstatus und Tastatur-Navigation. */
export const cellKey = (productId: number, dayIndex: number) => `${productId}:${dayIndex}`;

export function useHistory(week: IsoWeekRef) {
  return useQuery({
    queryKey: weekKeys.history(week),
    queryFn: () =>
      api.get<HistoryResponse>(`/entries/history?isoYear=${week.isoYear}&isoWeek=${week.isoWeek}`),
  });
}

export function useWeekSummary(week: IsoWeekRef) {
  return useQuery({
    queryKey: weekKeys.summary(week),
    queryFn: () => api.get<WeekSummary>(`/week/summary?isoYear=${week.isoYear}&isoWeek=${week.isoWeek}`),
  });
}

/* ------------------------------------------------------------------------------------
   Cache-Helfer für optimistische Updates
   ------------------------------------------------------------------------------------ */

function sum(xs: number[]) {
  return xs.reduce((a, b) => a + b, 0);
}

function patchHistory(
  prev: HistoryResponse | undefined,
  dayIndex: number,
  update: (productId: number, current: number) => number | undefined
): HistoryResponse | undefined {
  if (!prev) return prev;
  return {
    ...prev,
    items: prev.items.map((item) => {
      const next = update(item.productId, item.dayQuantities[dayIndex] ?? 0);
      if (next === undefined || next === item.dayQuantities[dayIndex]) return item;
      const dayQuantities = item.dayQuantities.slice();
      dayQuantities[dayIndex] = next;
      return { ...item, dayQuantities, total: sum(dayQuantities) };
    }),
  };
}

/** Team-Summe eines Produkts um `delta` verschieben und abgeleitete Werte nachrechnen (wie Backend). */
function patchSummary(
  prev: WeekSummary | undefined,
  productId: number,
  dayIndex: number,
  delta: number
): WeekSummary | undefined {
  if (!prev || delta === 0) return prev;
  return {
    ...prev,
    items: prev.items.map((item) => {
      if (item.productId !== productId) return item;
      const dayQuantities = item.dayQuantities.slice();
      dayQuantities[dayIndex] = Math.max(0, (dayQuantities[dayIndex] ?? 0) + delta);
      const sumQty = sum(dayQuantities);
      const customerRate =
        sumQty > 0
          ? Math.round((prev.customersInWeek / sumQty) * 100) / 100
          : Math.round(prev.customersInWeek * 100) / 100;
      return {
        ...item,
        dayQuantities,
        sumQty,
        remainingToTarget: Math.max(0, item.targetQty - sumQty),
        pctTarget: item.targetQty > 0 ? sumQty / item.targetQty : null,
        customerRate,
        pctCustomerRate: customerRate > 0 ? item.customerRateGoal / customerRate : null,
      };
    }),
  };
}

interface Snapshot {
  history: HistoryResponse | undefined;
  summary: WeekSummary | undefined;
}

interface SetQuantityVars {
  productId: number;
  dayIndex: number;
  quantity: number;
}

interface IncrementVars {
  productId: number;
  dayIndex: number;
  delta: number;
}

interface EntryResponse {
  date: string;
  changed: TodayChangedEntry[];
}

/**
 * Speichern der eigenen Tageswerte mit optimistischem Update.
 *
 * - `setQuantity`: absoluter Wert (Desktop-Zelle, Zahleneingabe am Handy)
 * - `increment`:   ±1 (Stepper am Handy) – additiv, mehrere schnelle Taps sind unkritisch
 *
 * Ablauf: Cache sofort ändern → Request → bei Fehler Rollback + Toast. Die Antwort enthält
 * `changed[]` (z. B. Postpaid, das Erst-/Zweitkarte automatisch mitzählt); das wird für die
 * *anderen* Produkte direkt übernommen. Sobald keine Mutation dieser Woche mehr läuft, wird
 * einmal frisch geladen – damit können sich auch schnell hintereinander gesendete Requests
 * nicht gegenseitig mit veralteten Antworten überschreiben.
 */
export function useEntryMutations(week: IsoWeekRef) {
  const queryClient = useQueryClient();
  const historyKey = weekKeys.history(week);
  const summaryKey = weekKeys.summary(week);
  const mutationKey = entriesMutationKey(week);

  const dateFor = useCallback(
    (dayIndex: number): string | undefined => {
      const history = queryClient.getQueryData<HistoryResponse>(historyKey);
      return history?.dates[dayIndex];
    },
    [queryClient, historyKey]
  );

  async function onMutateCommon(
    productId: number,
    dayIndex: number,
    nextOf: (current: number) => number
  ): Promise<Snapshot & { delta: number }> {
    await queryClient.cancelQueries({ queryKey: historyKey });
    const history = queryClient.getQueryData<HistoryResponse>(historyKey);
    const summary = queryClient.getQueryData<WeekSummary>(summaryKey);
    const current = history?.items.find((i) => i.productId === productId)?.dayQuantities[dayIndex] ?? 0;
    const next = nextOf(current);
    const delta = next - current;
    queryClient.setQueryData<HistoryResponse>(historyKey, (prev) =>
      patchHistory(prev, dayIndex, (id) => (id === productId ? next : undefined))
    );
    queryClient.setQueryData<WeekSummary>(summaryKey, (prev) =>
      patchSummary(prev, productId, dayIndex, delta)
    );
    return { history, summary, delta };
  }

  function onSuccessCommon(res: EntryResponse, productId: number, dayIndex: number) {
    // Nur Nebenwirkungen (berechnete Produkte) übernehmen - die eigene Zelle bleibt optimistisch,
    // bis der finale Refetch alles abgleicht.
    const byId = new Map(res.changed.filter((c) => c.productId !== productId).map((c) => [c.productId, c.quantity]));
    if (byId.size > 0) {
      queryClient.setQueryData<HistoryResponse>(historyKey, (prev) =>
        patchHistory(prev, dayIndex, (id) => byId.get(id))
      );
    }
  }

  function onErrorCommon(err: unknown, snapshot: Snapshot | undefined, productId: number, dayIndex: number) {
    // Nur die betroffene Zelle zurückrollen (andere optimistische Änderungen bleiben).
    const previous = snapshot?.history?.items.find((i) => i.productId === productId)?.dayQuantities[dayIndex];
    if (previous !== undefined) {
      queryClient.setQueryData<HistoryResponse>(historyKey, (prev) =>
        patchHistory(prev, dayIndex, (id) => (id === productId ? previous : undefined))
      );
    }
    if (snapshot?.summary) queryClient.setQueryData(summaryKey, snapshot.summary);
    toast.error("Konnte nicht speichern", {
      description: errorMessage(err, "Bitte erneut versuchen."),
    });
  }

  function onSettledCommon() {
    // Erst wenn die letzte laufende Mutation dieser Woche fertig ist, frisch laden.
    if (queryClient.isMutating({ mutationKey }) <= 1) {
      void queryClient.invalidateQueries({ queryKey: weekKeys.all(week) });
    }
  }

  const setQuantity = useMutation({
    mutationKey,
    mutationFn: async (vars: SetQuantityVars) => {
      const date = dateFor(vars.dayIndex);
      if (!date) throw new Error("Woche noch nicht geladen.");
      return api.put<EntryResponse>("/entries", { productId: vars.productId, date, quantity: vars.quantity });
    },
    onMutate: (vars) => onMutateCommon(vars.productId, vars.dayIndex, () => vars.quantity),
    onSuccess: (res, vars) => onSuccessCommon(res, vars.productId, vars.dayIndex),
    onError: (err, vars, ctx) => onErrorCommon(err, ctx, vars.productId, vars.dayIndex),
    onSettled: onSettledCommon,
  });

  const increment = useMutation({
    mutationKey,
    mutationFn: async (vars: IncrementVars) => {
      const date = dateFor(vars.dayIndex);
      if (!date) throw new Error("Woche noch nicht geladen.");
      return api.post<EntryResponse>("/entries/increment", {
        productId: vars.productId,
        date,
        delta: vars.delta,
      });
    },
    onMutate: (vars) =>
      onMutateCommon(vars.productId, vars.dayIndex, (current) => Math.max(0, current + vars.delta)),
    onSuccess: (res, vars) => onSuccessCommon(res, vars.productId, vars.dayIndex),
    onError: (err, vars, ctx) => onErrorCommon(err, ctx, vars.productId, vars.dayIndex),
    onSettled: onSettledCommon,
  });

  return { setQuantity, increment };
}
