import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";

export interface AppAktivierungQuarter {
  year: number;
  quarter: number;
  activations: number;
  customers: number;
  /** CR in % laut Telekom-Glossar (Absatz / (KDF/1,5) * 100) - `null`, solange keine
   * Kunden des Quartals hinterlegt sind (Division durch 0 ergibt keine sinnvolle CR). */
  cr: number | null;
  updatedAt: string | null;
}

export const appAktivierungKey = ["app-aktivierung"] as const;

/** Aktuelles Kalenderquartal - vom Backend bestimmt (Server-Zeitzone), damit Frontend und
 * Backend garantiert dieselbe Vorstellung von "jetzt" haben. */
export function useAppAktivierungQuarter() {
  return useQuery({
    queryKey: appAktivierungKey,
    queryFn: () => api.get<AppAktivierungQuarter>("/app-aktivierung"),
  });
}

export function useSetAppAktivierungQuarter() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { year: number; quarter: number; activations: number; customers: number }) =>
      api.put<AppAktivierungQuarter>("/app-aktivierung", vars),
    onSuccess: (data) => {
      queryClient.setQueryData(appAktivierungKey, data);
      toast.success("Gespeichert");
    },
    onError: (err) => toast.error("Konnte nicht gespeichert werden", { description: errorMessage(err) }),
  });
}
