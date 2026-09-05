import { toLocalIso } from "./iso-week";

// Gauss/Meeus-Algorithmus ("anonymous Gregorian algorithm") zur Berechnung des
// Ostersonntags - Basis für die beweglichen Feiertage unten.
function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monthDay = h + l - 7 * m + 114;
  const month = Math.floor(monthDay / 31); // 3 = März, 4 = April
  const day = (monthDay % 31) + 1;
  return new Date(year, month - 1, day);
}

function addDays(d: Date, days: number): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  copy.setDate(copy.getDate() + days);
  return copy;
}

// Die 11 gesetzlichen Feiertage in Nordrhein-Westfalen (ohne Reformationstag - der
// gilt nur in traditionell protestantischen Bundesländern, NICHT in NRW).
function nrwHolidays(year: number): Date[] {
  const easter = easterSunday(year);
  return [
    new Date(year, 0, 1), // Neujahr
    addDays(easter, -2), // Karfreitag
    addDays(easter, 1), // Ostermontag
    new Date(year, 4, 1), // Tag der Arbeit
    addDays(easter, 39), // Christi Himmelfahrt
    addDays(easter, 50), // Pfingstmontag
    addDays(easter, 60), // Fronleichnam
    new Date(year, 9, 3), // Tag der Deutschen Einheit
    new Date(year, 10, 1), // Allerheiligen
    new Date(year, 11, 25), // 1. Weihnachtstag
    new Date(year, 11, 26), // 2. Weihnachtstag
  ];
}

const holidayCache = new Map<number, Set<string>>();

function holidaySetForYear(year: number): Set<string> {
  let set = holidayCache.get(year);
  if (!set) {
    set = new Set(nrwHolidays(year).map(toLocalIso));
    holidayCache.set(year, set);
  }
  return set;
}

const HOLIDAY_NAMES: Record<string, string> = {
  "01-01": "Neujahr",
  "05-01": "Tag der Arbeit",
  "10-03": "Tag der Deutschen Einheit",
  "11-01": "Allerheiligen",
  "12-25": "1. Weihnachtstag",
  "12-26": "2. Weihnachtstag",
};

// Name des NRW-Feiertags an einem Datum (YYYY-MM-DD) oder null, falls keiner.
export function holidayName(iso: string): string | null {
  const year = Number(iso.slice(0, 4));
  if (!holidaySetForYear(year).has(iso)) return null;
  const fixed = HOLIDAY_NAMES[iso.slice(5)];
  if (fixed) return fixed;
  const easter = easterSunday(year);
  const movable: [number, string][] = [
    [-2, "Karfreitag"],
    [1, "Ostermontag"],
    [39, "Christi Himmelfahrt"],
    [50, "Pfingstmontag"],
    [60, "Fronleichnam"],
  ];
  for (const [offset, name] of movable) {
    if (toLocalIso(addDays(easter, offset)) === iso) return name;
  }
  return "Feiertag";
}

// Werktag = Montag bis Samstag, kein gesetzlicher Feiertag in NRW (Sonntag zählt nie).
export function isBusinessDay(d: Date): boolean {
  const dow = d.getDay(); // 0 = So, 6 = Sa
  if (dow === 0) return false;
  return !holidaySetForYear(d.getFullYear()).has(toLocalIso(d));
}

// Enddatum des Quartals, in dem "from" liegt: 31.03 / 30.06 / 30.09 / 31.12.
export function quarterEndDate(from: Date): Date {
  const month = from.getMonth(); // 0-11
  if (month <= 2) return new Date(from.getFullYear(), 2, 31);
  if (month <= 5) return new Date(from.getFullYear(), 5, 30);
  if (month <= 8) return new Date(from.getFullYear(), 8, 30);
  return new Date(from.getFullYear(), 11, 31);
}

export function quarterLabel(from: Date): string {
  const month = from.getMonth();
  if (month <= 2) return "Q1";
  if (month <= 5) return "Q2";
  if (month <= 8) return "Q3";
  return "Q4";
}

// Verbleibende Werktage bis zum Quartalsende, inklusive dem übergebenen Tag selbst
// (der aktuelle Tag zählt noch als nutzbarer Arbeitstag) und inklusive Quartalsende.
export function remainingWorkdaysToQuarterEnd(from: Date): {
  count: number;
  quarterEndIso: string;
  quarter: string;
} {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const end = quarterEndDate(start);
  let count = 0;
  for (let d = start; d.getTime() <= end.getTime(); d = addDays(d, 1)) {
    if (isBusinessDay(d)) count += 1;
  }
  return { count, quarterEndIso: toLocalIso(end), quarter: quarterLabel(start) };
}
