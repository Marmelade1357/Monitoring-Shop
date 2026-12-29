import { useState, type FormEvent } from "react";
import { Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  useAddVacation,
  useRemoveVacation,
  type PlanSettingsPerson,
} from "@/features/wochenplan/use-wochenplan";
import { errorMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";

/** Urlaub einer Person: laufende und kommende Zeiträume, neue von-bis. */
export function VacationDialog({ person, onClose }: { person: PlanSettingsPerson; onClose: () => void }) {
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const add = useAddVacation();
  const remove = useRemoveVacation();
  const invalid = !!start && !!end && end < start;

  function submit(e: FormEvent) {
    e.preventDefault();
    add.mutate(
      { personId: person.id, start, end },
      {
        onSuccess: () => {
          setStart("");
          setEnd("");
        },
      }
    );
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Urlaub von {person.name}</DialogTitle>
          <DialogDescription>
            Erscheint sofort im Wochenplan. Wird ein Urlaub gelöscht, gilt dort wieder der Plan darunter.
          </DialogDescription>
        </DialogHeader>
        {person.vacations.length > 0 ? (
          <ul className="divide-y rounded-lg border">
            {person.vacations.map((v) => {
              const label =
                v.start === v.end ? formatDate(v.start) : `${formatDate(v.start)} – ${formatDate(v.end)}`;
              return (
                <li key={v.id} className="flex items-center gap-2 py-1 pr-1 pl-3 text-sm">
                  <span className="mr-auto font-medium tabular-nums">{label}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive hover:text-destructive"
                    aria-label={`Urlaub ${label} löschen`}
                    disabled={remove.isPending}
                    onClick={() => remove.mutate({ personId: person.id, vacationId: v.id })}
                  >
                    <Trash2Icon />
                  </Button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-lg border px-3 py-3 text-sm text-muted-foreground">
            Kein laufender oder kommender Urlaub.
          </p>
        )}
        <form id="vacation-form" onSubmit={submit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field>
              <FieldLabel htmlFor="vd-start">Von</FieldLabel>
              <Input
                id="vd-start"
                type="date"
                required
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="vd-end">Bis</FieldLabel>
              <Input
                id="vd-end"
                type="date"
                required
                min={start || undefined}
                aria-invalid={invalid || undefined}
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </Field>
          </div>
          {(invalid || add.isError) && (
            <p className="text-sm text-destructive" role="alert">
              {invalid ? "Das Ende liegt vor dem Beginn." : errorMessage(add.error)}
            </p>
          )}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Schließen
          </Button>
          <Button type="submit" form="vacation-form" disabled={invalid || add.isPending}>
            Urlaub eintragen
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
