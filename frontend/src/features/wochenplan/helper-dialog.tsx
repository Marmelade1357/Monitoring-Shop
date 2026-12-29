import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { errorMessage } from "@/lib/api";
import type { WeekDay } from "@/lib/week-days";
import { usePlanSettings, type HelperInput, type PlanWeek } from "./use-wochenplan";

const CUSTOM = "custom";

interface HelperDialogProps {
  plan: PlanWeek;
  days: WeekDay[];
  onAdd: (input: HelperInput) => Promise<unknown>;
  onClose: () => void;
}

/** Aushilfe für einzelne Tage der angezeigten Woche eintragen. */
export function HelperDialog({ plan, days, onAdd, onClose }: HelperDialogProps) {
  const shifts = plan.shifts.filter((s) => s.active);
  const [name, setName] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [shiftId, setShiftId] = useState(shifts[0] ? String(shifts[0].id) : CUSTOM);
  const [start, setStart] = useState("10:00");
  const [end, setEnd] = useState("16:00");
  const settings = usePlanSettings();
  const add = useMutation({ mutationFn: onAdd, onSuccess: onClose });
  const isCustom = shiftId === CUSTOM;
  const invalidTime = isCustom && !!start && !!end && end <= start;

  function toggle(index: number) {
    setSelected((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index].sort((a, b) => a - b)
    );
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const base = { name: name.trim(), days: selected };
    add.mutate(isCustom ? { ...base, shiftId: null, start, end } : { ...base, shiftId: Number(shiftId) });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !add.isPending && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md" showCloseButton={!add.isPending}>
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>Aushilfe eintragen</DialogTitle>
            <DialogDescription>
              Für einzelne Tage in KW {plan.isoWeek}. In anderen Wochen erscheint die Aushilfe nicht.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="gap-4 py-6">
            <Field>
              <FieldLabel htmlFor="hd-name">Name</FieldLabel>
              <Input
                id="hd-name"
                autoComplete="off"
                required
                maxLength={40}
                list="hd-known"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <datalist id="hd-known">
                {settings.data?.helpers.map((h) => (
                  <option key={h.id} value={h.name} />
                ))}
              </datalist>
            </Field>
            <div className="space-y-2" role="group" aria-labelledby="hd-days">
              <p id="hd-days" className="text-sm font-medium">
                Tage
              </p>
              <div className="grid grid-cols-6 gap-1.5">
                {days.map((day) => (
                  <button
                    key={day.date}
                    type="button"
                    aria-pressed={selected.includes(day.index)}
                    aria-label={`${day.longLabel} ${day.dayMonth}${day.holiday ? `, ${day.holiday}` : ""}`}
                    onClick={() => toggle(day.index)}
                    className={cn(
                      "min-h-12 rounded-lg border text-sm leading-tight font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      selected.includes(day.index)
                        ? "border-transparent bg-primary text-primary-foreground"
                        : "hover:bg-muted"
                    )}
                  >
                    {day.label}
                    <span className="block text-[11px] font-normal tabular-nums">{day.dayMonth}</span>
                  </button>
                ))}
              </div>
            </div>
            <Field>
              <FieldLabel htmlFor="hd-shift">Schicht</FieldLabel>
              <Select value={shiftId} onValueChange={setShiftId}>
                <SelectTrigger id="hd-shift" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {shifts.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>
                      {s.name} ({s.start}–{s.end})
                    </SelectItem>
                  ))}
                  <SelectItem value={CUSTOM}>Eigene Uhrzeit</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            {isCustom && (
              <div className="grid grid-cols-2 gap-3">
                <Field>
                  <FieldLabel htmlFor="hd-start">Beginn</FieldLabel>
                  <Input
                    id="hd-start"
                    type="time"
                    required
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="hd-end">Ende</FieldLabel>
                  <Input
                    id="hd-end"
                    type="time"
                    required
                    aria-invalid={invalidTime || undefined}
                    value={end}
                    onChange={(e) => setEnd(e.target.value)}
                  />
                </Field>
              </div>
            )}
          </FieldGroup>
          {(invalidTime || add.isError) && (
            <p className="mb-4 text-sm text-destructive" role="alert">
              {invalidTime ? "Das Ende muss nach dem Beginn liegen." : errorMessage(add.error)}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={add.isPending} onClick={onClose}>
              Abbrechen
            </Button>
            <Button
              type="submit"
              disabled={add.isPending || !name.trim() || selected.length === 0 || invalidTime}
            >
              {add.isPending && <Spinner data-icon="inline-start" />}
              Eintragen
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
