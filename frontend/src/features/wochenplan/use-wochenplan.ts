import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";
import type { IsoWeekRef } from "@/lib/week-params";

export interface PlanShift {
  id: number;
  name: string;
  start: string;
  end: string;
  /** Zeiten am langen Tag - `null`, wenn die Schicht keinen hat. */
  longStart: string | null;
  longEnd: string | null;
  colorHue: number;
  /** Mindestbesetzung je Tag, 0 = keine Vorgabe. */
  minStaff: number;
  active: boolean;
}

export type PlanDayKind = "shift" | "custom" | "roll" | "vacation" | "absent" | "school";

export interface PlanDay {
  kind: PlanDayKind;
  shiftId: number | null;
  shiftName: string | null;
  colorHue: number | null;
  /** Tatsächliche Zeiten des Tages (am langen Tag bereits die langen). */
  start: string | null;
  end: string | null;
  longStart: string | null;
  longEnd: string | null;
  isLong: boolean;
  /** Andere Schicht als die Wochenschicht. */
  isException: boolean;
  /** Zeitraum, wenn der Tag zu einem Urlaub von-bis gehört. */
  vacation: { start: string; end: string } | null;
}

export interface PlanPerson {
  id: number;
  name: string;
  userId: number | null;
  /** `false` = aus dem Plan entfernt, in dieser Woche aber noch eingeplant. */
  active: boolean;
  /** Aushilfe: erscheint nur in Wochen, in denen sie eingetragen ist. */
  isHelper: boolean;
  /** Azubi: zählt nicht zur Besetzung. */
  isTrainee: boolean;
  baseShiftId: number | null;
  missingRollDay: boolean;
  /** Arbeitszeit ohne Pausen, inklusive angerechneter Tage (Feiertag, Urlaub, Abwesend, 24./31.12.). */
  netMinutes: number;
  days: (PlanDay | null)[];
}

export interface PlanWeek extends IsoWeekRef {
  dates: string[];
  shifts: PlanShift[];
  people: PlanPerson[];
}

export interface PlanSettingsPerson {
  id: number;
  name: string;
  userId: number | null;
  username: string | null;
  isTrainee: boolean;
  /** Feste Berufsschultage, 0-5 = Mo-Sa. */
  schoolDays: number[];
  /** Laufender und kommender Urlaub. */
  vacations: { id: number; start: string; end: string }[];
}

export interface PlanSettings {
  shifts: PlanShift[];
  people: PlanSettingsPerson[];
  helpers: PlanSettingsPerson[];
}

export type DayChange =
  | { kind: "shift"; shiftId: number }
  | { kind: "custom"; start: string; end: string }
  | { kind: "roll" | "vacation" | "absent" | "school" | "reset" };

const planKey = ["wochenplan"] as const;
export const weekKey = (w: IsoWeekRef) => [...planKey, "week", w.isoYear, w.isoWeek] as const;
export const settingsKey = [...planKey, "settings"] as const;

export function usePlanWeek(week: IsoWeekRef) {
  return useQuery({
    queryKey: weekKey(week),
    queryFn: () => api.get<PlanWeek>(`/wochenplan?isoYear=${week.isoYear}&isoWeek=${week.isoWeek}`),
  });
}

export type HelperInput = { name: string; days: number[] } & (
  { shiftId: number } | { shiftId: null; start: string; end: string }
);

/* ------------------------------------------------------------------------------------
   Verwaltung (Admin → Wochenplan)
   ------------------------------------------------------------------------------------ */

export function usePlanSettings() {
  return useQuery({
    queryKey: settingsKey,
    queryFn: () => api.get<PlanSettings>("/wochenplan/settings"),
  });
}

function useSettingsMutation<TVars>(
  mutationFn: (vars: TVars) => Promise<PlanSettings>,
  success?: (vars: TVars) => string,
  onDone?: () => void
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (data, vars) => {
      queryClient.setQueryData(settingsKey, data);
      void queryClient.invalidateQueries({ queryKey: [...planKey, "week"] });
      if (success) toast.success(success(vars));
      onDone?.();
    },
    onError: (err) => toast.error("Änderung fehlgeschlagen", { description: errorMessage(err) }),
  });
}

export type ShiftInput = Omit<PlanShift, "id" | "active">;

export function useSaveShift(onDone: () => void) {
  return useSettingsMutation(
    ({ id, ...body }: ShiftInput & { id?: number }) =>
      id
        ? api.patch<PlanSettings>(`/wochenplan/shifts/${id}`, body)
        : api.post<PlanSettings>("/wochenplan/shifts", body),
    (v) => (v.id ? "Gespeichert." : `${v.name} angelegt.`),
    onDone
  );
}

export function useSavePerson(onDone: () => void) {
  return useSettingsMutation(
    ({
      id,
      ...body
    }: {
      id?: number;
      name: string;
      userId: number | null;
      isTrainee: boolean;
      schoolDays: number[];
    }) =>
      id
        ? api.patch<PlanSettings>(`/wochenplan/people/${id}`, body)
        : api.post<PlanSettings>("/wochenplan/people", body),
    (v) => (v.id ? "Gespeichert." : `${v.name} hinzugefügt.`),
    onDone
  );
}

export function useAddVacation() {
  return useSettingsMutation(
    ({ personId, ...body }: { personId: number; start: string; end: string }) =>
      api.post<PlanSettings>(`/wochenplan/people/${personId}/vacations`, body),
    () => "Urlaub eingetragen."
  );
}

export function useRemoveVacation() {
  return useSettingsMutation(
    (v: { personId: number; vacationId: number }) =>
      api.del<PlanSettings>(`/wochenplan/people/${v.personId}/vacations/${v.vacationId}`),
    () => "Urlaub gelöscht."
  );
}

export type PlanList = "shifts" | "people";

export function useRemovePlanItem() {
  return useSettingsMutation(
    (v: { list: PlanList; id: number; name: string }) =>
      api.del<PlanSettings>(`/wochenplan/${v.list}/${v.id}`),
    (v) => (v.list === "shifts" ? `${v.name} gelöscht.` : `${v.name} aus dem Plan entfernt.`)
  );
}

export function useOrderPlanItems() {
  return useSettingsMutation((v: { list: PlanList; ids: number[] }) =>
    api.put<PlanSettings>(`/wochenplan/${v.list}/order`, { ids: v.ids })
  );
}
