import { useState, type FormEvent, type ReactNode } from "react";
import { CheckIcon, ClockIcon, CoffeeIcon, TreePalmIcon, Undo2Icon, UserXIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { ShiftDot } from "./day-cell";
import type { DayChange, PlanPerson, PlanShift } from "./use-wochenplan";

const optionClass =
  "flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm font-medium transition-colors md:min-h-10";

function Option({
  icon,
  label,
  hint,
  selected = false,
  onSelect,
}: {
  icon: ReactNode;
  label: string;
  hint?: string;
  selected?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        optionClass,
        "outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4",
        selected && "bg-muted"
      )}
    >
      <span className="flex w-4 shrink-0 justify-center" aria-hidden="true">
        {icon}
      </span>
      <span className="min-w-0 truncate">{label}</span>
      <span className="ml-auto flex shrink-0 items-center gap-1.5 font-normal text-muted-foreground tabular-nums">
        {hint}
        {selected && <CheckIcon aria-hidden="true" />}
      </span>
    </button>
  );
}

interface DayEditorProps {
  person: PlanPerson;
  dayIndex: number;
  shifts: PlanShift[];
  onChange: (change: DayChange) => void;
  onLongChange: (long: boolean) => void;
}

/** Auswahl für einen Tag - Inhalt des Popovers (Desktop) bzw. des Bottom-Sheets (mobil). */
export function DayEditor({ person, dayIndex, shifts, onChange, onLongChange }: DayEditorProps) {
  const day = person.days[dayIndex];
  const base = shifts.find((s) => s.id === person.baseShiftId);
  const [start, setStart] = useState(day?.start ?? "10:00");
  const [end, setEnd] = useState(day?.end ?? "16:00");
  const invalid = !!start && !!end && end <= start;
  const followsBase = day?.kind === "shift" && !!base && !day.isException;

  function submitCustom(e: FormEvent) {
    e.preventDefault();
    if (start && end && !invalid) onChange({ kind: "custom", start, end });
  }

  return (
    <div className="flex flex-col gap-1">
      <Option
        icon={<CoffeeIcon />}
        label="Rolltag"
        selected={day?.kind === "roll"}
        onSelect={() => onChange({ kind: "roll" })}
      />
      <Separator className="my-1" />
      {shifts
        .filter((s) => s.active)
        .map((s) => (
          <Option
            key={s.id}
            icon={<ShiftDot hue={s.colorHue} />}
            label={s.name}
            hint={`${s.start}–${s.end}`}
            selected={day?.kind === "shift" && day.shiftId === s.id}
            onSelect={() => onChange({ kind: "shift", shiftId: s.id })}
          />
        ))}
      {day?.kind === "shift" && day.longStart && (
        <label className={cn(optionClass, "cursor-pointer hover:bg-muted")}>
          <ClockIcon className="size-4 shrink-0" aria-hidden="true" />
          Langer Tag
          <span className="ml-auto font-normal text-muted-foreground tabular-nums">
            {day.longStart}–{day.longEnd}
          </span>
          <Switch checked={day.isLong} onCheckedChange={onLongChange} aria-label="Langer Tag" />
        </label>
      )}
      <Separator className="my-1" />
      <Option
        icon={<TreePalmIcon />}
        label="Urlaub"
        selected={day?.kind === "vacation"}
        onSelect={() => onChange({ kind: "vacation" })}
      />
      <Option
        icon={<UserXIcon />}
        label="Abwesend"
        selected={day?.kind === "absent"}
        onSelect={() => onChange({ kind: "absent" })}
      />
      <Separator className="my-1" />
      <form onSubmit={submitCustom} className="space-y-1.5 px-2.5 pb-1">
        <p className="text-xs font-medium text-muted-foreground">Eigene Uhrzeit</p>
        <div className="flex items-center gap-1.5">
          <Input
            type="time"
            required
            value={start}
            onChange={(e) => setStart(e.target.value)}
            aria-label="Beginn"
            className="h-9 px-2 [&::-webkit-calendar-picker-indicator]:hidden"
          />
          <span aria-hidden="true">–</span>
          <Input
            type="time"
            required
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            aria-label="Ende"
            aria-invalid={invalid || undefined}
            className="h-9 px-2 [&::-webkit-calendar-picker-indicator]:hidden"
          />
          <Button type="submit" variant="outline" size="sm" disabled={invalid}>
            Setzen
          </Button>
        </div>
        {invalid && (
          <p role="alert" className="text-xs text-destructive">
            Das Ende muss nach dem Beginn liegen.
          </p>
        )}
      </form>
      {day && !followsBase && (
        <>
          <Separator className="my-1" />
          <Option
            icon={<Undo2Icon />}
            label={base ? `Zurück zur Wochenschicht (${base.name})` : "Eintrag entfernen"}
            onSelect={() => onChange({ kind: "reset" })}
          />
        </>
      )}
    </div>
  );
}
