import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { weekKeys } from "@/features/absaetze/use-absaetze";
import { api, errorMessage } from "@/lib/api";
import type { IsoWeekRef } from "@/lib/week-params";
import type { WeekSummary } from "@/types/api";

/** Kundenanzahl der Woche setzen (Admin) - optimistisch, inkl. Neuberechnung der Kundenraten. */
export function useSetCustomers(week: IsoWeekRef) {
  const queryClient = useQueryClient();
  const summaryKey = weekKeys.summary(week);

  return useMutation({
    mutationKey: ["week-customers", week.isoYear, week.isoWeek],
    mutationFn: (customerCount: number) =>
      api.put("/admin/week/customers", { isoYear: week.isoYear, isoWeek: week.isoWeek, customerCount }),
    onMutate: async (customerCount) => {
      await queryClient.cancelQueries({ queryKey: summaryKey });
      const previous = queryClient.getQueryData<WeekSummary>(summaryKey);
      queryClient.setQueryData<WeekSummary>(summaryKey, (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          customersInWeek: customerCount,
          items: prev.items.map((item) => {
            const customerRate =
              item.sumQty > 0
                ? Math.round((customerCount / item.sumQty) * 100) / 100
                : Math.round(customerCount * 100) / 100;
            return {
              ...item,
              customerRate,
              pctCustomerRate: customerRate > 0 ? item.customerRateGoal / customerRate : null,
            };
          }),
        };
      });
      return { previous };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(summaryKey, ctx.previous);
      toast.error("Kundenanzahl konnte nicht gespeichert werden", { description: errorMessage(err) });
    },
    onSuccess: () => toast.success("Kundenanzahl gespeichert"),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: weekKeys.all(week) }),
  });
}
