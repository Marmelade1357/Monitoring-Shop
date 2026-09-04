import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { entriesMutationKey, weekKeys } from "@/features/absaetze/use-absaetze";
import { api, errorMessage } from "@/lib/api";
import type { IsoWeekRef } from "@/lib/week-params";
import type { WeekBreakdown } from "@/types/api";

/** Schlüssel einer Zelle (Mitarbeiter × Produkt × Tag) für Speicherstatus und Navigation. */
export const breakdownCellKey = (userId: number, productId: number, dayIndex: number) =>
  `${userId}:${productId}:${dayIndex}`;

export function useBreakdown(week: IsoWeekRef) {
  return useQuery({
    queryKey: weekKeys.breakdown(week),
    queryFn: () =>
      api.get<WeekBreakdown>(`/admin/week/breakdown?isoYear=${week.isoYear}&isoWeek=${week.isoWeek}`),
  });
}

function sum(xs: number[]) {
  return xs.reduce((a, b) => a + b, 0);
}

/** Tageswert eines Mitarbeiters für ein oder mehrere Produkte im Cache setzen. */
function patchBreakdown(
  prev: WeekBreakdown | undefined,
  userId: number,
  dayIndex: number,
  update: (productId: number, current: number) => number | undefined
): WeekBreakdown | undefined {
  if (!prev) return prev;
  return {
    ...prev,
    items: prev.items.map((item) => {
      const user = item.byUser.find((u) => u.userId === userId);
      if (!user) return item;
      const next = update(item.productId, user.dayQuantities[dayIndex] ?? 0);
      if (next === undefined || next === user.dayQuantities[dayIndex]) return item;
      return {
        ...item,
        byUser: item.byUser.map((u) => {
          if (u.userId !== userId) return u;
          const dayQuantities = u.dayQuantities.slice();
          dayQuantities[dayIndex] = next;
          return { ...u, dayQuantities, total: sum(dayQuantities) };
        }),
      };
    }),
  };
}

export interface AdminSetVars {
  userId: number;
  productId: number;
  dayIndex: number;
  quantity: number;
}

interface AdminEntryResponse {
  date: string;
  changed: { productId: number; quantity: number }[];
}

/**
 * Admin-Korrektur eines Tageswerts (PUT /admin/entries) mit optimistischem Update.
 * Gleiches Muster wie die eigene Erfassung: sofort im Cache, Nebenwirkungen (berechnete
 * Produkte) aus der Antwort übernehmen, Rollback bei Fehler, Refetch nach der letzten
 * laufenden Mutation dieser Woche.
 */
export function useAdminEntryMutation(week: IsoWeekRef) {
  const queryClient = useQueryClient();
  const key = weekKeys.breakdown(week);
  const mutationKey = entriesMutationKey(week);

  return useMutation({
    mutationKey,
    mutationFn: async (vars: AdminSetVars) => {
      const date = queryClient.getQueryData<WeekBreakdown>(key)?.dates[vars.dayIndex];
      if (!date) throw new Error("Woche noch nicht geladen.");
      return api.put<AdminEntryResponse>("/admin/entries", {
        userId: vars.userId,
        productId: vars.productId,
        date,
        quantity: vars.quantity,
      });
    },
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<WeekBreakdown>(key);
      queryClient.setQueryData<WeekBreakdown>(key, (prev) =>
        patchBreakdown(prev, vars.userId, vars.dayIndex, (id) => (id === vars.productId ? vars.quantity : undefined))
      );
      return { previous };
    },
    onSuccess: (res, vars) => {
      const byId = new Map(
        res.changed.filter((c) => c.productId !== vars.productId).map((c) => [c.productId, c.quantity])
      );
      if (byId.size === 0) return;
      queryClient.setQueryData<WeekBreakdown>(key, (prev) =>
        patchBreakdown(prev, vars.userId, vars.dayIndex, (id) => byId.get(id))
      );
    },
    onError: (err, vars, ctx) => {
      const before = ctx?.previous?.items
        .find((i) => i.productId === vars.productId)
        ?.byUser.find((u) => u.userId === vars.userId)?.dayQuantities[vars.dayIndex];
      if (before !== undefined) {
        queryClient.setQueryData<WeekBreakdown>(key, (prev) =>
          patchBreakdown(prev, vars.userId, vars.dayIndex, (id) => (id === vars.productId ? before : undefined))
        );
      }
      toast.error("Korrektur konnte nicht gespeichert werden", {
        description: errorMessage(err, "Bitte erneut versuchen."),
      });
    },
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey }) <= 1) {
        void queryClient.invalidateQueries({ queryKey: weekKeys.all(week) });
      }
    },
  });
}
