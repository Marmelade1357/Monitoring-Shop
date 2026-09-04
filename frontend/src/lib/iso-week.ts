import { getISOWeek, getISOWeekYear, addDays, addWeeks } from "date-fns";

export function currentIsoWeek() {
  const now = new Date();
  return { isoYear: getISOWeekYear(now), isoWeek: getISOWeek(now) };
}

// Lokales Datum (kein UTC-Versatz) als YYYY-MM-DD - gemeinsame Basis für alle Seiten,
// die "heute" mit den vom Server gelieferten Datums-Strings vergleichen.
export function toLocalIso(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function todayIso() {
  return toLocalIso(new Date());
}

// Die Kalenderwoche, in der ein bestimmtes Datum (YYYY-MM-DD, lokal) liegt.
export function isoWeekOfDate(iso: string) {
  const d = new Date(iso + "T00:00:00");
  return { isoYear: getISOWeekYear(d), isoWeek: getISOWeek(d) };
}

// Referenzdatum (Montag, lokale Mitternacht) einer ISO-Woche - gleiche Logik wie im Backend.
// Bewusst komplett in Lokalzeit gerechnet: date-fns addiert Tage in Lokalzeit, ein UTC-Start
// würde beim Sommer-/Winterzeitwechsel um einen Tag verrutschen.
function mondayOf(isoYear: number, isoWeek: number) {
  const jan4 = new Date(isoYear, 0, 4);
  const day = jan4.getDay() || 7; // 1=Mo..7=So
  const week1Monday = addDays(jan4, 1 - day);
  return addDays(week1Monday, (isoWeek - 1) * 7);
}

export function shiftIsoWeek(isoYear: number, isoWeek: number, delta: number) {
  const monday = mondayOf(isoYear, isoWeek);
  const shifted = addWeeks(monday, delta);
  return { isoYear: getISOWeekYear(shifted), isoWeek: getISOWeek(shifted) };
}

// Die sechs Arbeitstage (Mo–Sa) einer ISO-Woche als YYYY-MM-DD - wie im Backend.
export function weekDatesOf(isoYear: number, isoWeek: number): string[] {
  const monday = mondayOf(isoYear, isoWeek);
  return Array.from({ length: 6 }, (_, i) => toLocalIso(addDays(monday, i)));
}
