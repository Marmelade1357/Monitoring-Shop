import { DAY_LABELS, DAY_LABELS_LONG, formatDayMonth } from "./format";
import { holidayName } from "./holidays";
import { todayIso } from "./iso-week";

export interface WeekDay {
  index: number;
  /** YYYY-MM-DD */
  date: string;
  /** "Mo" */
  label: string;
  /** "Montag" */
  longLabel: string;
  /** "01.09." */
  dayMonth: string;
  isToday: boolean;
  isFuture: boolean;
  isPast: boolean;
  holiday: string | null;
}

/** Metadaten zu den sechs Arbeitstagen (Mo–Sa) einer Woche - Basis für Kopfzeilen, Sperren, Badges. */
export function describeWeekDays(dates: string[]): WeekDay[] {
  const today = todayIso();
  return dates.map((date, index) => ({
    index,
    date,
    label: DAY_LABELS[index] ?? "",
    longLabel: DAY_LABELS_LONG[index] ?? "",
    dayMonth: formatDayMonth(date),
    isToday: date === today,
    isFuture: date > today,
    isPast: date < today,
    holiday: holidayName(date),
  }));
}

/** Index des vorausgewählten Tags: heute, sonst der letzte vergangene Tag der Woche. */
export function defaultDayIndex(days: WeekDay[]): number {
  const today = days.findIndex((d) => d.isToday);
  if (today >= 0) return today;
  const past = days.filter((d) => d.isPast);
  return past.length > 0 ? past[past.length - 1].index : 0;
}
