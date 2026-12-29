import { useState, type FormEvent } from "react";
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
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { YELLOW_HUE, shiftColor } from "@/features/wochenplan/plan-utils";
import {
  useSavePerson,
  useSaveShift,
  type PlanSettingsPerson,
  type PlanShift,
} from "@/features/wochenplan/use-wochenplan";
import { Switch } from "@/components/ui/switch";
import { DayToggles } from "@/features/wochenplan/day-toggles";
import { DAY_LABELS, DAY_LABELS_LONG } from "@/lib/format";
import { errorMessage } from "@/lib/api";
import { useAdminUsers } from "./use-admin";

/** Muss zu SHIFT_HUES in backend/src/routes/wochenplan.js passen. */
const COLORS = [
  { hue: YELLOW_HUE, name: "Gelb" },
  { hue: 70, name: "Orange" },
  { hue: 245, name: "Blau" },
  { hue: 160, name: "Grün" },
  { hue: 25, name: "Rot" },
  { hue: 200, name: "Türkis" },
  { hue: 110, name: "Oliv" },
];

function FormFooter({ pending, label, onCancel }: { pending: boolean; label: string; onCancel: () => void }) {
  return (
    <DialogFooter>
      <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
        Abbrechen
      </Button>
      <Button type="submit" disabled={pending}>
        {pending && <Spinner data-icon="inline-start" />}
        {label}
      </Button>
    </DialogFooter>
  );
}

function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p className="mb-4 text-sm text-destructive" role="alert">
      {message}
    </p>
  );
}

interface ShiftDialogProps {
  /** `null` = neue Schicht. Der Dialog wird vom Aufrufer nur gerendert, solange er offen ist. */
  shift: PlanShift | null;
  shifts: PlanShift[];
  onClose: () => void;
}

export function ShiftDialog({ shift, shifts, onClose }: ShiftDialogProps) {
  const [values, setValues] = useState(() => ({
    name: shift?.name ?? "",
    start: shift?.start ?? "",
    end: shift?.end ?? "",
    longStart: shift?.longStart ?? "",
    longEnd: shift?.longEnd ?? "",
    minStaff: String(shift?.minStaff ?? 0),
    colorHue:
      shift?.colorHue ?? (COLORS.find((c) => !shifts.some((s) => s.colorHue === c.hue)) ?? COLORS[0]).hue,
  }));
  const save = useSaveShift(onClose);
  const set = (patch: Partial<typeof values>) => setValues((v) => ({ ...v, ...patch }));

  function submit(e: FormEvent) {
    e.preventDefault();
    save.mutate({
      ...values,
      id: shift?.id,
      minStaff: Number(values.minStaff),
      longStart: values.longStart || null,
      longEnd: values.longEnd || null,
    });
  }

  const timeField = (key: "start" | "end" | "longStart" | "longEnd", label: string, required = false) => (
    <Field>
      <FieldLabel htmlFor={`sd-${key}`}>{label}</FieldLabel>
      <Input
        id={`sd-${key}`}
        type="time"
        required={required}
        value={values[key]}
        onChange={(e) => set({ [key]: e.target.value })}
      />
    </Field>
  );

  return (
    <Dialog open onOpenChange={(o) => !o && !save.isPending && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md" showCloseButton={!save.isPending}>
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{shift ? "Schicht bearbeiten" : "Schicht anlegen"}</DialogTitle>
            <DialogDescription>
              {shift
                ? "Änderungen gelten ab heute, auch für bereits geplante Tage. Vergangene Tage bleiben unverändert, nur die Farbe gilt überall."
                : "Die Schicht steht danach im Wochenplan zur Auswahl."}
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="gap-4 py-6">
            <Field>
              <FieldLabel htmlFor="sd-name">Name</FieldLabel>
              <Input
                id="sd-name"
                autoComplete="off"
                required
                maxLength={20}
                value={values.name}
                onChange={(e) => set({ name: e.target.value })}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              {timeField("start", "Beginn", true)}
              {timeField("end", "Ende", true)}
            </div>
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-3">
                {timeField("longStart", "Langer Tag, Beginn", !!values.longEnd)}
                {timeField("longEnd", "Langer Tag, Ende", !!values.longStart)}
              </div>
              <FieldDescription>Leer lassen, wenn die Schicht keinen langen Tag hat.</FieldDescription>
            </div>
            <Field>
              <FieldLabel htmlFor="sd-min">Mindestbesetzung</FieldLabel>
              <Input
                id="sd-min"
                type="number"
                inputMode="numeric"
                required
                min={0}
                max={20}
                value={values.minStaff}
                onChange={(e) => set({ minStaff: e.target.value })}
              />
              <FieldDescription>
                Mit weniger Personen wird der Tag im Wochenplan rot markiert. Bei 0 gibt es keine Vorgabe.
              </FieldDescription>
            </Field>
            <div className="space-y-2" role="group" aria-labelledby="sd-color">
              <p id="sd-color" className="text-sm font-medium">
                Farbe
              </p>
              <div className="flex flex-wrap gap-2.5">
                {COLORS.map((c) => (
                  <button
                    key={c.hue}
                    type="button"
                    aria-label={c.name}
                    aria-pressed={values.colorHue === c.hue}
                    onClick={() => set({ colorHue: c.hue })}
                    style={shiftColor(c.hue, "solid").style}
                    className={cn(
                      "size-9 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                      shiftColor(c.hue, "solid").className,
                      values.colorHue === c.hue &&
                        "ring-2 ring-foreground ring-offset-2 ring-offset-background"
                    )}
                  />
                ))}
              </div>
            </div>
          </FieldGroup>
          <FormError message={save.isError ? errorMessage(save.error) : null} />
          <FormFooter pending={save.isPending} label={shift ? "Speichern" : "Anlegen"} onCancel={onClose} />
        </form>
      </DialogContent>
    </Dialog>
  );
}

const SCHOOL_DAYS = DAY_LABELS.slice(0, 6).map((label, index) => ({
  index,
  label,
  name: DAY_LABELS_LONG[index],
}));

interface PersonDialogProps {
  person: PlanSettingsPerson | null;
  /** Aushilfen können keine Azubis mit festen Schultagen sein. */
  isHelper: boolean;
  people: PlanSettingsPerson[];
  onClose: () => void;
}

export function PersonDialog({ person, isHelper, people, onClose }: PersonDialogProps) {
  const [name, setName] = useState(person?.name ?? "");
  const [userId, setUserId] = useState<number | null>(person?.userId ?? null);
  const [isTrainee, setIsTrainee] = useState(person?.isTrainee ?? false);
  const [schoolDays, setSchoolDays] = useState<number[]>(person?.schoolDays ?? []);
  const users = useAdminUsers();
  const save = useSavePerson(onClose);
  // Nur Konten anbieten, die noch mit keiner anderen Person verknüpft sind.
  const accounts = (users.data ?? []).filter(
    (u) =>
      u.id === person?.userId || (u.active && !u.pending_approval && !people.some((p) => p.userId === u.id))
  );

  function chooseAccount(value: string) {
    const account = accounts.find((u) => String(u.id) === value);
    setUserId(account?.id ?? null);
    if (account && !name.trim()) setName(account.display_name);
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !save.isPending && onClose()}>
      <DialogContent className="sm:max-w-md" showCloseButton={!save.isPending}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate({ id: person?.id, name, userId, isTrainee, schoolDays: isTrainee ? schoolDays : [] });
          }}
        >
          <DialogHeader>
            <DialogTitle>{person ? "Person bearbeiten" : "Person hinzufügen"}</DialogTitle>
            <DialogDescription>
              Mit verknüpftem Konto sieht die Person ihre eigene Zeile im Wochenplan hervorgehoben.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="gap-4 py-6">
            <Field>
              <FieldLabel htmlFor="pp-account">Konto</FieldLabel>
              <Select value={userId === null ? "none" : String(userId)} onValueChange={chooseAccount}>
                <SelectTrigger id="pp-account" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Ohne Konto</SelectItem>
                  {accounts.map((u) => (
                    <SelectItem key={u.id} value={String(u.id)}>
                      {u.display_name} (@{u.username})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="pp-name">Name im Plan</FieldLabel>
              <Input
                id="pp-name"
                autoComplete="off"
                required
                maxLength={40}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            {!isHelper && (
              <div className="space-y-3 rounded-lg border p-3">
                <div className="flex items-center gap-3">
                  <div className="mr-auto space-y-1">
                    <FieldLabel htmlFor="pp-trainee">Azubi</FieldLabel>
                    <p className="text-xs text-muted-foreground">Zählt nicht zur Besetzung im Wochenplan.</p>
                  </div>
                  <Switch checked={isTrainee} onCheckedChange={setIsTrainee} id="pp-trainee" />
                </div>
                {isTrainee && (
                  <div className="space-y-2">
                    <p id="pp-school" className="text-sm font-medium">
                      Feste Schultage
                    </p>
                    <DayToggles
                      labelledBy="pp-school"
                      days={SCHOOL_DAYS}
                      selected={schoolDays}
                      onChange={setSchoolDays}
                    />
                    <p className="text-xs text-muted-foreground">
                      Stehen ab dieser Woche automatisch im Plan, außer in den NRW-Schulferien und an
                      Feiertagen.
                    </p>
                  </div>
                )}
              </div>
            )}
          </FieldGroup>
          <FormError message={save.isError ? errorMessage(save.error) : null} />
          <FormFooter
            pending={save.isPending}
            label={person ? "Speichern" : "Hinzufügen"}
            onCancel={onClose}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}
