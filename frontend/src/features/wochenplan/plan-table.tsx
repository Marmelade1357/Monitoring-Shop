import { useState } from "react";
import { XIcon } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { UserAvatar } from "@/components/shared/user-avatar";
import type { WeekDay } from "@/lib/week-days";
import { DayCell, DayCellButton, ShiftDot } from "./day-cell";
import { DayEditor } from "./day-editor";
import { attendance, describeDay, formatHours, isOwnRow } from "./plan-utils";
import { WeekShiftSelect } from "./week-shift-select";
import type { DayChange, PlanPerson, PlanWeek } from "./use-wochenplan";

export interface PlanViewProps {
  plan: PlanWeek;
  days: WeekDay[];
  userId: number | undefined;
  editable: boolean;
  onWeekShift: (person: PlanPerson, shiftId: number | null) => void;
  onClearHelper: (person: PlanPerson) => void;
  onDayChange: (person: PlanPerson, day: WeekDay, change: DayChange) => void;
  onLongChange: (person: PlanPerson, day: WeekDay, long: boolean) => void;
}

const todayClass = (day: WeekDay) => day.isToday && "border-x border-x-primary/30 bg-primary/5";

export function GapCount({ value, gap }: { value: number; gap: boolean }) {
  if (!gap) return <>{value}</>;
  return (
    <span className="inline-block min-w-6 rounded-md bg-destructive px-1.5 font-semibold text-card">
      {value}
      <span className="sr-only"> (nicht besetzt)</span>
    </span>
  );
}

/** Desktop: Gesamtplan der Woche, eine Zeile je Person, darunter die Anwesenheit je Tag. */
export function PlanTable(props: PlanViewProps) {
  const { plan, days, userId, editable, onWeekShift, onClearHelper } = props;
  const { total, rows } = attendance(plan, days);

  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full min-w-[930px] table-fixed border-separate border-spacing-0 text-sm [&_td]:border-b [&_td]:px-1 [&_td]:py-1.5 [&_th]:border-b [&_tfoot_tr:last-child>*]:border-b-0">
        <caption className="sr-only">Wochenplan KW {plan.isoWeek}</caption>
        <thead>
          <tr>
            <th scope="col" className="sticky left-0 z-10 w-48 bg-card py-2.5 pl-4 text-left">
              Team
            </th>
            {editable && (
              <th scope="col" className="w-32 pr-2 text-left">
                Wochenschicht
              </th>
            )}
            {days.map((day) => (
              <th
                key={day.date}
                scope="col"
                className={cn(
                  "py-2.5 leading-tight font-semibold",
                  todayClass(day),
                  day.isToday && "text-primary"
                )}
              >
                <abbr title={day.longLabel} className="no-underline">
                  {day.label}
                </abbr>
                <span className="block text-xs font-normal text-muted-foreground tabular-nums">
                  {day.dayMonth}
                </span>
              </th>
            ))}
            <th scope="col" className="w-16 pr-4 text-right">
              Std.
            </th>
          </tr>
        </thead>
        <tbody>
          {plan.people.map((person) => {
            const own = isOwnRow(person, userId);
            const canEdit = editable && person.active;
            const ownBg = own && "bg-[color-mix(in_oklab,var(--primary)_5%,var(--card))]";
            return (
              <tr key={person.id}>
                <th
                  scope="row"
                  className={cn(
                    "sticky left-0 z-10 max-w-48 bg-card py-1.5 pr-2 pl-4 text-left font-medium",
                    ownBg,
                    own && "shadow-[inset_3px_0_var(--primary)]"
                  )}
                >
                  <PersonLabel person={person} own={own} editable={editable} />
                </th>
                {editable && (
                  <td className="!pr-2">
                    {canEdit && person.isHelper && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full justify-start text-muted-foreground"
                        aria-label={`${person.name} aus dieser Woche entfernen`}
                        onClick={() => onClearHelper(person)}
                      >
                        <XIcon /> Entfernen
                      </Button>
                    )}
                    {canEdit && !person.isHelper && (
                      <WeekShiftSelect
                        person={person}
                        shifts={plan.shifts}
                        onChange={(id) => onWeekShift(person, id)}
                      />
                    )}
                  </td>
                )}
                {days.map((day) => (
                  <td key={day.date} className={cn("text-center", ownBg, todayClass(day))}>
                    {canEdit ? (
                      <EditableCell {...props} person={person} day={day} />
                    ) : (
                      <DayCell day={person.days[day.index]} holiday={day.holiday} />
                    )}
                  </td>
                ))}
                <td className={cn("!pr-4 text-right tabular-nums", ownBg)}>
                  {formatHours(person.netMinutes)}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot className="[&_td]:bg-muted/50 [&_td]:text-center [&_td]:tabular-nums [&_th]:bg-[color-mix(in_oklab,var(--muted)_50%,var(--card))]">
          <tr>
            <th scope="row" className="sticky left-0 z-10 py-2.5 pr-2 pl-4 text-left font-semibold">
              Teammitglieder anwesend
            </th>
            {editable && <td />}
            {days.map((day) => (
              <td
                key={day.date}
                className={cn("text-lg font-bold", day.isToday && "border-x border-x-primary/30")}
              >
                {total[day.index]}
              </td>
            ))}
            <td />
          </tr>
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row" className="sticky left-0 z-10 max-w-48 py-1.5 pr-2 pl-4 text-left font-medium">
                <span className="flex items-center gap-2">
                  <ShiftDot hue={row.hue} />
                  <span className="truncate">{row.label}</span>
                </span>
              </th>
              {editable && <td />}
              {days.map((day) => (
                <td key={day.date} className={cn(day.isToday && "border-x border-x-primary/30")}>
                  <GapCount value={row.counts[day.index]} gap={row.gaps[day.index]} />
                </td>
              ))}
              <td />
            </tr>
          ))}
        </tfoot>
      </table>
    </div>
  );
}

export function PersonLabel({
  person,
  own,
  editable,
  hint,
}: {
  person: PlanPerson;
  own: boolean;
  editable: boolean;
  hint?: string;
}) {
  const note = !person.active ? "Nicht mehr im Plan" : person.isHelper ? "Aushilfe" : hint;
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <UserAvatar name={person.name} />
      <span className="min-w-0 leading-tight">
        <span className="block truncate font-medium" title={person.name}>
          {person.name}
          {own && " (du)"}
        </span>
        {editable && person.active && person.missingRollDay ? (
          <span className="text-xs font-medium text-warning">Rolltag fehlt</span>
        ) : (
          note && <span className="text-xs font-normal text-muted-foreground">{note}</span>
        )}
      </span>
    </span>
  );
}

function EditableCell({
  plan,
  person,
  day,
  onDayChange,
  onLongChange,
}: PlanViewProps & { person: PlanPerson; day: WeekDay }) {
  const [open, setOpen] = useState(false);
  const value = person.days[day.index];
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <DayCellButton
          day={value}
          holiday={day.holiday}
          aria-label={`${person.name}, ${day.longLabel} ${day.dayMonth}: ${describeDay(value, day.holiday)}`}
        />
      </PopoverTrigger>
      <PopoverContent
        className="max-h-(--radix-popover-content-available-height) w-80 gap-1 overflow-y-auto p-2"
        aria-label={`${person.name}, ${day.longLabel}`}
      >
        <div className="px-2.5 pt-1 pb-1.5">
          <p className="font-semibold">{person.name}</p>
          <p className="text-xs text-muted-foreground">
            {day.longLabel}, {day.dayMonth}
          </p>
        </div>
        <DayEditor
          person={person}
          dayIndex={day.index}
          shifts={plan.shifts}
          onChange={(change) => {
            setOpen(false);
            onDayChange(person, day, change);
          }}
          onLongChange={(long) => {
            setOpen(false);
            onLongChange(person, day, long);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
