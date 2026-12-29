import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";
import type { IsoWeekRef } from "@/lib/week-params";
import { settingsKey, weekKey, type DayChange, type HelperInput, type PlanWeek } from "./use-wochenplan";

export type PlanChange =
  | { type: "weekShift"; personId: number; shiftId: number | null }
  | ({ type: "day"; personId: number; date: string } & DayChange)
  | { type: "longDay"; personId: number; date: string; long: boolean }
  | { type: "vacation"; personId: number; date: string; start: string; end: string }
  | { type: "removeVacation"; personId: number; date: string }
  | ({ type: "addHelper"; tempId: number } & HelperInput)
  | { type: "clearHelper"; personId: number };

interface Draft {
  changes: PlanChange[];
  /** Woche mit allen Änderungen, vom Server durchgerechnet - `null` ohne Änderungen. */
  plan: PlanWeek | null;
}

const EMPTY: Draft = { changes: [], plan: null };

/**
 * Entwurf einer Woche: Änderungen sammeln sich hier und gelten erst nach `save` für alle.
 * Der Server rechnet jeden Stand als Vorschau durch, damit die Plan-Regeln nur dort liegen.
 */
export function usePlanDraft({ isoYear, isoWeek }: IsoWeekRef, onSaved: () => void) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(EMPTY);
  // Neuester Stand für schnell aufeinanderfolgende Klicks. Die gemeinsame `scope` reiht sie ein.
  const latest = useRef(EMPTY);
  // Verwerfen beginnt eine neue Runde: noch laufende Änderungen der alten zählen nicht mehr.
  const round = useRef(0);
  const nextTempId = useRef(-1);
  const scope = { id: "wochenplan-entwurf" };

  function store(next: Draft) {
    latest.current = next;
    setDraft(next);
  }

  const update = useMutation({
    scope,
    mutationFn: async (v: { round: number; edit: (changes: PlanChange[]) => PlanChange[] }) => {
      if (v.round !== round.current) return;
      const changes = v.edit(latest.current.changes);
      const plan = changes.length
        ? await api.post<PlanWeek>("/wochenplan/week/preview", { isoYear, isoWeek, changes })
        : null;
      if (v.round === round.current) store({ changes, plan });
    },
  });

  const save = useMutation({
    scope,
    mutationFn: () =>
      api.put<PlanWeek>("/wochenplan/week", { isoYear, isoWeek, changes: latest.current.changes }),
    onSuccess: async (plan) => {
      // Ein parallel laufender Abruf darf den neuen Stand nicht mit einem älteren überschreiben.
      await queryClient.cancelQueries({ queryKey: weekKey(plan) });
      queryClient.setQueryData(weekKey(plan), plan);
      // Neue Aushilfen gehören ab jetzt zu den Vorschlägen.
      void queryClient.invalidateQueries({ queryKey: settingsKey });
      store(EMPTY);
      toast.success("Wochenplan gespeichert.");
      onSaved();
    },
    onError: (err) => toast.error("Konnte nicht gespeichert werden", { description: errorMessage(err) }),
  });

  const apply = (edit: (changes: PlanChange[]) => PlanChange[]) =>
    update.mutateAsync({ round: round.current, edit });
  const add = (change: PlanChange) => apply((changes) => [...changes, change]);
  const showError = (err: unknown) =>
    void toast.error("Änderung nicht möglich", { description: errorMessage(err) });

  return {
    plan: draft.plan,
    count: draft.changes.length,
    isUpdating: update.isPending,
    isSaving: save.isPending,
    isDirty: draft.changes.length > 0 || update.isPending,
    change: (change: PlanChange) => void add(change).catch(showError),
    /** Meldet Fehler an den Aufrufer (Dialog) zurück. */
    addHelper: (input: HelperInput) => add({ type: "addHelper", tempId: nextTempId.current--, ...input }),
    undo: () => void apply((changes) => changes.slice(0, -1)).catch(showError),
    save: () => save.mutate(),
    discard: () => {
      round.current++;
      store(EMPTY);
    },
  };
}
