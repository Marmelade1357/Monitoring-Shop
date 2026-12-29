import { useState } from "react";
import { XIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { defaultDayIndex } from "@/lib/week-days";
import { DayCell, DayCellButton, ShiftDot } from "./day-cell";
import { DayEditor } from "./day-editor";
import { attendance, describeDay, isOwnRow } from "./plan-utils";
import { StaffCount, PersonLabel, type PlanViewProps } from "./plan-table";
import { WeekShiftSelect } from "./week-shift-select";

/** Mobil: ein Tag auf einmal, mit Anwesenheit oben und Bearbeitung im Bottom-Sheet. */
export function PlanDayView({
  plan,
  days,
  userId,
  editable,
  onWeekShift,
  onClearHelper,
  onDayChange,
  onLongChange,
  onVacation,
}: PlanViewProps) {
  const [selected, setSelected] = useState(() => defaultDayIndex(days));
  const [editingId, setEditingId] = useState<number | null>(null);
  const day = days[selected];
  const { total, rows } = attendance(plan, days);
  const editing = plan.people.find((p) => p.id === editingId);
  const shiftName = (id: number | null) => plan.shifts.find((s) => s.id === id)?.name;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-6 gap-1.5" role="group" aria-label="Tag wählen">
        {days.map((d) => (
          <button
            key={d.date}
            type="button"
            aria-pressed={d.index === selected}
            aria-label={`${d.longLabel} ${d.dayMonth}${d.isToday ? ", heute" : ""}`}
            onClick={() => setSelected(d.index)}
            className={cn(
              "min-h-14 rounded-lg border bg-card text-sm leading-tight font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring",
              d.index === selected
                ? "border-transparent bg-primary text-primary-foreground"
                : d.isToday && "text-primary"
            )}
          >
            {d.label}
            <span className="block text-[11px] font-normal tabular-nums">{d.dayMonth}</span>
          </button>
        ))}
      </div>

      <section
        aria-label={`Anwesenheit am ${day.longLabel}`}
        className="flex items-center gap-4 rounded-xl border bg-card px-4 py-3.5"
      >
        <span className="text-3xl leading-none font-bold tabular-nums">{total[selected]}</span>
        <span className="text-sm leading-tight">
          anwesend
          <span className="block text-xs text-muted-foreground">{day.holiday ?? day.longLabel}</span>
        </span>
        <ul className="ml-auto flex flex-wrap justify-end gap-x-4 gap-y-1 text-sm">
          {rows.map((row) => (
            <li key={row.key} className="flex items-center gap-1.5 tabular-nums">
              <ShiftDot hue={row.hue} />
              <StaffCount value={row.counts[selected]} low={row.understaffed[selected]} /> {row.label}
            </li>
          ))}
        </ul>
      </section>

      <ul className="divide-y overflow-hidden rounded-xl border bg-card text-sm">
        {plan.people.map((person) => {
          const own = isOwnRow(person, userId);
          const value = person.days[selected];
          const base = shiftName(person.baseShiftId);
          return (
            <li
              key={person.id}
              className={cn(
                "flex items-center gap-3 px-3 py-2",
                own && "bg-primary/5 shadow-[inset_3px_0_var(--primary)]"
              )}
            >
              <div className="min-w-0 flex-1">
                <PersonLabel person={person} own={own} editable={editable} hint={base && `Woche: ${base}`} />
              </div>
              {editable && person.active ? (
                <DayCellButton
                  day={value}
                  holiday={day.holiday}
                  className="w-32 shrink-0"
                  aria-haspopup="dialog"
                  aria-label={`${person.name}, ${day.longLabel}: ${describeDay(value, day.holiday)}`}
                  onClick={() => setEditingId(person.id)}
                />
              ) : (
                <DayCell day={value} holiday={day.holiday} className="w-32 shrink-0" />
              )}
            </li>
          );
        })}
      </ul>

      <Sheet open={!!editing} onOpenChange={(open) => !open && setEditingId(null)}>
        <SheetContent side="bottom" className="safe-bottom max-h-[92dvh] overflow-y-auto rounded-t-2xl">
          {editing && (
            <>
              <SheetHeader className="pb-0">
                <SheetTitle>{editing.name}</SheetTitle>
                <SheetDescription>
                  {day.longLabel}, {day.dayMonth}
                </SheetDescription>
              </SheetHeader>
              <div className="space-y-3 px-3 pb-4">
                {editing.isHelper ? (
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => {
                      setEditingId(null);
                      onClearHelper(editing);
                    }}
                  >
                    <XIcon /> Aus dieser Woche entfernen
                  </Button>
                ) : (
                  <div className="space-y-1.5 px-1">
                    <p className="text-sm font-medium">Schicht für die ganze Woche</p>
                    <WeekShiftSelect
                      className="w-full pl-3 text-sm"
                      person={editing}
                      shifts={plan.shifts}
                      onChange={(id) => {
                        setEditingId(null);
                        onWeekShift(editing, id);
                      }}
                    />
                  </div>
                )}
                <DayEditor
                  key={`${editing.id}-${selected}`}
                  person={editing}
                  dayIndex={selected}
                  date={day.date}
                  shifts={plan.shifts}
                  onChange={(change) => {
                    setEditingId(null);
                    onDayChange(editing, day, change);
                  }}
                  onLongChange={(long) => {
                    setEditingId(null);
                    onLongChange(editing, day, long);
                  }}
                  onVacation={(range) => {
                    setEditingId(null);
                    onVacation(editing, day, range);
                  }}
                />
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
