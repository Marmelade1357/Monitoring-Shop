import type { CSSProperties } from "react";
import type { WeekDay } from "@/lib/week-days";
import type { PlanDay, PlanPerson, PlanShift, PlanWeek } from "./use-wochenplan";

/** Farbton für frei eingetragene Uhrzeiten (keine Schicht hat diesen Farbton). */
export const CUSTOM_HUE = 300;

/** Gelb braucht mehr Helligkeit als die übrigen Farbtöne, sonst wirkt es oliv. */
export const YELLOW_HUE = 100;

/** Fläche (`tone`) bzw. Farbmarke (`solid`) in der Schichtfarbe, siehe index.css. */
export function shiftColor(hue: number, variant: "tone" | "solid") {
  if (hue === YELLOW_HUE)
    return {
      className:
        variant === "tone"
          ? "bg-yellow-200/70 text-yellow-950 dark:bg-yellow-300/20 dark:text-yellow-200"
          : "bg-yellow-400",
      style: undefined,
    };
  return {
    className: variant === "tone" ? "shift-tone" : "shift-solid",
    style: { "--shift-hue": hue } as CSSProperties,
  };
}

/** Heiligabend und Silvester: alle Schichten verkürzt - gleiche Regel wie backend/src/holidays.js. */
const SHORT_DAY = "09:30–14:30";

export function shiftTimes(shift: PlanShift, date: string): string {
  return /-12-(24|31)$/.test(date) ? SHORT_DAY : `${shift.start}–${shift.end}`;
}

export const OFF_LABEL = {
  roll: "Rolltag",
  vacation: "Urlaub",
  absent: "Abwesend",
  school: "Schule",
} as const;

export function describeDay(day: PlanDay | null, holiday: string | null): string {
  if (!day) return holiday ? `Feiertag (${holiday})` : "nicht eingetragen";
  if (day.kind === "shift")
    return `${day.shiftName}${day.isLong ? " lang" : ""}, ${day.start} bis ${day.end}`;
  if (day.kind === "custom") return `${day.start} bis ${day.end}`;
  return OFF_LABEL[day.kind];
}

const hoursFmt = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 });

export function formatHours(minutes: number): string {
  return minutes > 0 ? hoursFmt.format(minutes / 60) : "–";
}

export interface AttendanceRow {
  key: string;
  label: string;
  hue: number;
  counts: number[];
  /** Tage, an denen die Schicht unterbesetzt ist (siehe PlanShift.minStaff). */
  understaffed: boolean[];
}

/** Noch nichts geplant - feste Schultage und Urlaub stehen ohne Zutun im Plan. */
export const isUnplanned = (plan: PlanWeek) =>
  plan.people.every((p) => p.days.every((d) => !d || d.kind === "school" || d.kind === "vacation"));

/**
 * Anwesende je Tag, insgesamt und je Schicht. Lange Tage zählen zu ihrer normalen Schicht.
 * Azubis zählen nicht mit.
 * Schichten ohne Mindestbesetzung erscheinen nur, wenn in der Woche jemand eingetragen ist.
 * Feiertage, noch leere Wochen und gelöschte Schichten gelten nicht als unterbesetzt.
 */
export function attendance(plan: PlanWeek, days: WeekDay[]): { total: number[]; rows: AttendanceRow[] } {
  const staff = plan.people.filter((p) => !p.isTrainee);
  const count = (matches: (d: PlanDay) => boolean) =>
    days.map((day) => staff.filter((p) => p.days[day.index] && matches(p.days[day.index]!)).length);
  const planned = !isUnplanned(plan);
  const rowOf = (shift: PlanShift): AttendanceRow => {
    const counts = count((d) => d.shiftId === shift.id);
    return {
      key: String(shift.id),
      label: shift.name,
      hue: shift.colorHue,
      counts,
      understaffed: counts.map((n, i) => planned && shift.active && n < shift.minStaff && !days[i].holiday),
    };
  };
  const rows = plan.shifts
    .map((shift) => ({ shift, row: rowOf(shift) }))
    .filter(({ shift, row }) => shift.minStaff > 0 || row.counts.some((n) => n > 0))
    .map(({ row }) => row);
  const custom = count((d) => d.kind === "custom");
  if (custom.some((n) => n > 0)) {
    rows.push({
      key: "custom",
      label: "Sonstige",
      hue: CUSTOM_HUE,
      counts: custom,
      understaffed: custom.map(() => false),
    });
  }
  return { total: count((d) => d.kind === "shift" || d.kind === "custom"), rows };
}

export const isOwnRow = (person: PlanPerson, userId: number | undefined) =>
  person.userId !== null && person.userId === userId;
