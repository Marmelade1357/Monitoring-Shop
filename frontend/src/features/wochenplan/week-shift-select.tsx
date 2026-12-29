import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "cn";
import type { PlanPerson, PlanShift } from "./use-wochenplan";

interface WeekShiftSelectProps {
  person: PlanPerson;
  shifts: PlanShift[];
  onChange: (shiftId: number | null) => void;
  className?: string;
}

/** Schicht für die ganze Woche - füllt Mo–Sa, danach wird nur noch der Rolltag gesetzt. */
export function WeekShiftSelect({ person, shifts, onChange, className }: WeekShiftSelectProps) {
  return (
    <Select
      value={person.baseShiftId === null ? "none" : String(person.baseShiftId)}
      onValueChange={(v) => onChange(v === "none" ? null : Number(v))}
    >
      <SelectTrigger
        className={cn("w-full bg-card data-[size=default]:h-9", className)}
        aria-label={`Wochenschicht für ${person.name}`}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="none">Keine</SelectItem>
        {shifts.map((s) => (
          <SelectItem key={s.id} value={String(s.id)} disabled={!s.active}>
            {s.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
