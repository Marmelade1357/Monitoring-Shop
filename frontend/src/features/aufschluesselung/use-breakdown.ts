import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { entriesMutationKey, weekKeys } from "@/features/absaetze/use-absaetze";
import { api, errorMessage, getToken } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { weekDatesOf } from "@/lib/iso-week";
import type { IsoWeekRef } from "@/lib/week-params";
import type { WeekBreakdown } from "@/types/api";
import { directDays } from "@/lib/direct-quantities";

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
  update: (productId: number) => { quantity: number; ownQuantity?: number } | undefined
): WeekBreakdown | undefined {
  if (!prev) return prev;
  return {
    ...prev,
    items: prev.items.map((item) => {
      const user = item.byUser.find((u) => u.userId === userId);
      if (!user) return item;
      const change = update(item.productId);
      if (!change) return item;
      return {
        ...item,
        byUser: item.byUser.map((u) => {
          if (u.userId !== userId) return u;
          const dayQuantities = u.dayQuantities.slice();
          dayQuantities[dayIndex] = change.quantity;
          const ownDayQuantities = [...directDays({ ...u, isComputed: item.isComputed })];
          ownDayQuantities[dayIndex] =
            change.ownQuantity ?? (item.isComputed ? ownDayQuantities[dayIndex] : change.quantity);
          return {
            ...u,
            dayQuantities,
            ownDayQuantities,
            ownTotal: sum(ownDayQuantities),
            total: sum(dayQuantities),
          };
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
  changed: { productId: number; quantity: number; ownQuantity?: number }[];
}

/**
 * Serial corrections keep confirmed cache data separate from editable cell drafts.
 * All changed products, including computed values, come from the acknowledged response.
 */
export function useAdminEntryMutation(week: IsoWeekRef) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const token = getToken();
  const dates = weekDatesOf(week.isoYear, week.isoWeek);
  const key = weekKeys.breakdown(week);
  const mutationKey = entriesMutationKey(week);

  return useMutation({
    mutationKey,
    scope: { id: `entries:${user?.id}:${week.isoYear}:${week.isoWeek}` },
    retry: false,
    mutationFn: async (vars: AdminSetVars) => {
      if (!token || getToken() !== token)
        throw new Error("Die Sitzung hat sich geändert. Bitte erneut anmelden.");
      const date = dates[vars.dayIndex];
      if (!date) throw new Error("Woche noch nicht geladen.");
      return api.put<AdminEntryResponse>("/admin/entries", {
        userId: vars.userId,
        productId: vars.productId,
        date,
        quantity: vars.quantity,
      });
    },
    onMutate: () => queryClient.cancelQueries({ queryKey: key }),
    onSuccess: (res, vars) => {
      if (getToken() !== token) return;
      const byId = new Map(res.changed.map((c) => [c.productId, c]));
      if (byId.get(vars.productId)?.quantity !== vars.quantity)
        toast.info("Anzeigesumme an enthaltene Bestandteile angepasst.");
      if (byId.size === 0) return;
      queryClient.setQueryData<WeekBreakdown>(key, (prev) =>
        patchBreakdown(prev, vars.userId, vars.dayIndex, (id) => byId.get(id))
      );
    },
    onError: (err) => {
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
