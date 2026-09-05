import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, getToken } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { weekDatesOf } from "@/lib/iso-week";
import type { IsoWeekRef } from "@/lib/week-params";
import type { HistoryResponse, TodayChangedEntry, WeekSummary } from "@/types/api";
import { toast } from "sonner";
import { directDays } from "@/lib/direct-quantities";

export const weekKeys = {
  all: (w: IsoWeekRef) => ["week", w.isoYear, w.isoWeek] as const,
  history: (w: IsoWeekRef) => ["week", w.isoYear, w.isoWeek, "history"] as const,
  summary: (w: IsoWeekRef) => ["week", w.isoYear, w.isoWeek, "summary"] as const,
  breakdown: (w: IsoWeekRef) => ["week", w.isoYear, w.isoWeek, "breakdown"] as const,
};
export const entriesMutationKey = (w: IsoWeekRef) => ["entries", w.isoYear, w.isoWeek] as const;
export const cellKey = (productId: number, dayIndex: number) => productId + ":" + dayIndex;

export function useHistory(week: IsoWeekRef) {
  return useQuery({
    queryKey: weekKeys.history(week),
    queryFn: () =>
      api.get<HistoryResponse>("/entries/history?isoYear=" + week.isoYear + "&isoWeek=" + week.isoWeek),
  });
}
export function useWeekSummary(week: IsoWeekRef) {
  return useQuery({
    queryKey: weekKeys.summary(week),
    queryFn: () => api.get<WeekSummary>("/week/summary?isoYear=" + week.isoYear + "&isoWeek=" + week.isoWeek),
  });
}
interface SetQuantityVars {
  productId: number;
  dayIndex: number;
  quantity: number;
}
interface EntryResponse {
  date: string;
  changed: TodayChangedEntry[];
}

/** Confirmed server data stays separate from local drafts. Serial writes also order computed side effects. */
export function useEntryMutations(week: IsoWeekRef) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const token = getToken();
  const historyKey = weekKeys.history(week);
  const mutationKey = entriesMutationKey(week);
  const dates = weekDatesOf(week.isoYear, week.isoWeek);
  const setQuantity = useMutation({
    mutationKey,
    scope: { id: "entries:" + user?.id + ":" + week.isoYear + ":" + week.isoWeek },
    retry: false,
    mutationFn: async (vars: SetQuantityVars) => {
      if (!token || getToken() !== token)
        throw new Error("Die Sitzung hat sich geändert. Bitte im ursprünglichen Konto erneut speichern.");
      const date = dates[vars.dayIndex];
      if (!date) throw new Error("Ungültiger Tag.");
      return api.put<EntryResponse>("/entries", { productId: vars.productId, date, quantity: vars.quantity });
    },
    onMutate: () => queryClient.cancelQueries({ queryKey: historyKey }),
    onSuccess: (res, vars) => {
      if (getToken() !== token) return;
      const changes = new Map(res.changed.map((c) => [c.productId, c]));
      const acknowledged = changes.get(vars.productId);
      if (acknowledged && acknowledged.quantity !== vars.quantity)
        toast.info("Wert an Produktbestandteile angepasst", {
          description: `Gespeicherte Anzeigesumme: ${acknowledged.quantity}. Die Summe kann nicht kleiner als ihre automatisch enthaltenen Bestandteile sein.`,
        });
      queryClient.setQueryData<HistoryResponse>(historyKey, (prev) =>
        !prev
          ? prev
          : {
              ...prev,
              items: prev.items.map((item) => {
                const change = changes.get(item.productId);
                if (!change) return item;
                const dayQuantities = [...item.dayQuantities];
                const ownDayQuantities = [...directDays(item)];
                dayQuantities[vars.dayIndex] = change.quantity;
                ownDayQuantities[vars.dayIndex] =
                  change.ownQuantity ?? (item.isComputed ? ownDayQuantities[vars.dayIndex] : change.quantity);
                return {
                  ...item,
                  dayQuantities,
                  ownDayQuantities,
                  ownTotal: ownDayQuantities.reduce((a, b) => a + b, 0),
                  total: dayQuantities.reduce((a, b) => a + b, 0),
                };
              }),
            }
      );
    },
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey }) <= 1)
        void queryClient.invalidateQueries({ queryKey: weekKeys.all(week) });
    },
  });
  return { setQuantity };
}
