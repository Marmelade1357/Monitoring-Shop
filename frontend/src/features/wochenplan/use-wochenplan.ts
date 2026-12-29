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

export type PlanDayKind = "shift" | "custom" | "roll" | "vacation" | "absent";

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
}

export interface PlanPerson {
  id: number;
  name: string;
  userId: number | null;
  /** `false` = aus dem Plan entfernt, in dieser Woche aber noch eingeplant. */
  active: boolean;
  /** Aushilfe: erscheint nur in Wochen, in denen sie eingetragen ist. */
  isHelper: boolean;
  baseShiftId: number | null;
  missingRollDay: boolean;
  /** Arbeitszeit ohne Pausen. */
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
}

export interface PlanSettings {
  shifts: PlanShift[];
  people: PlanSettingsPerson[];
  helpers: PlanSettingsPerson[];
}

export type DayChange =
  | { kind: "shift"; shiftId: number }
  | { kind: "custom"; start: string; end: string }
  | { kind: "roll" | "vacation" | "absent" | "reset" };

const planKey = ["wochenplan"] as const;
const weekKey = (w: IsoWeekRef) => [...planKey, "week", w.isoYear, w.isoWeek] as const;
const settingsKey = [...planKey, "settings"] as const;

export function usePlanWeek(week: IsoWeekRef) {
  return useQuery({
    queryKey: weekKey(week),
    queryFn: () => api.get<PlanWeek>(`/wochenplan?isoYear=${week.isoYear}&isoWeek=${week.isoWeek}`),
  });
}

/** Alle Plan-Änderungen antworten mit der vollständigen Woche - sie ersetzt direkt den Cache. */
function usePlanMutation<TVars>(mutationFn: (vars: TVars) => Promise<PlanWeek>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async (data) => {
      // Ein parallel laufender Abruf darf den neuen Stand nicht mit einem älteren überschreiben.
      await queryClient.cancelQueries({ queryKey: weekKey(data) });
      queryClient.setQueryData(weekKey(data), data);
    },
    onError: (err) => toast.error("Konnte nicht gespeichert werden", { description: errorMessage(err) }),
  });
}

export function useSetWeekShift(week: IsoWeekRef) {
  return usePlanMutation((v: { personId: number; shiftId: number | null }) =>
    api.put<PlanWeek>("/wochenplan/week-shift", { ...week, ...v })
  );
}

export function useSetPlanDay() {
  return usePlanMutation((v: { personId: number; date: string; change: DayChange }) =>
    api.put<PlanWeek>("/wochenplan/day", { personId: v.personId, date: v.date, ...v.change })
  );
}

export function useSetLongDay() {
  return usePlanMutation((v: { personId: number; date: string; long: boolean }) =>
    api.put<PlanWeek>("/wochenplan/long-day", v)
  );
}

export type HelperInput = { name: string; days: number[] } & (
  { shiftId: number } | { shiftId: null; start: string; end: string }
);

export function useAddHelper(week: IsoWeekRef) {
  const queryClient = useQueryClient();
  return usePlanMutation(async (v: HelperInput) => {
    const plan = await api.post<PlanWeek>("/wochenplan/helpers", { ...week, ...v });
    // Neue Namen gehören ab jetzt zu den Vorschlägen.
    void queryClient.invalidateQueries({ queryKey: settingsKey });
    return plan;
  });
}

export function useClearHelperWeek(week: IsoWeekRef) {
  return usePlanMutation((v: { personId: number }) =>
    api.del<PlanWeek>(
      `/wochenplan/helpers/${v.personId}/week?isoYear=${week.isoYear}&isoWeek=${week.isoWeek}`
    )
  );
}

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
    ({ id, ...body }: { id?: number; name: string; userId: number | null }) =>
      id
        ? api.patch<PlanSettings>(`/wochenplan/people/${id}`, body)
        : api.post<PlanSettings>("/wochenplan/people", body),
    (v) => (v.id ? "Gespeichert." : `${v.name} hinzugefügt.`),
    onDone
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
