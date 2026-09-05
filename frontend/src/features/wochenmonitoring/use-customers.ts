import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { weekKeys } from "@/features/absaetze/use-absaetze";
import { api, errorMessage, getToken } from "@/lib/api";
import type { IsoWeekRef } from "@/lib/week-params";

/** Server confirmation precedes changed rates; failed requests cannot restore an obsolete snapshot. */
export function useSetCustomers(week: IsoWeekRef) {
  const queryClient = useQueryClient();
  const token = getToken();
  return useMutation({
    mutationKey: ["week-customers", week.isoYear, week.isoWeek],
    scope: { id: "customers:" + week.isoYear + ":" + week.isoWeek },
    retry: false,
    mutationFn: (customerCount: number) => {
      if (!token || getToken() !== token) throw new Error("Die Sitzung hat sich geändert.");
      return api.put("/admin/week/customers", {
        isoYear: week.isoYear,
        isoWeek: week.isoWeek,
        customerCount,
      });
    },
    onError: (err) =>
      toast.error("Kundenanzahl konnte nicht gespeichert werden", { description: errorMessage(err) }),
    onSuccess: async () => {
      if (getToken() !== token) return;
      await queryClient.invalidateQueries({ queryKey: weekKeys.all(week) });
      toast.success("Kundenanzahl gespeichert");
    },
  });
}
