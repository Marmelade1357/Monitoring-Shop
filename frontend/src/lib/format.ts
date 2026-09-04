const DAY_LABELS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa"] as const;
const DAY_LABELS_LONG = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"] as const;

export { DAY_LABELS, DAY_LABELS_LONG };

const numberFmt = new Intl.NumberFormat("de-DE");
const percentFmt = new Intl.NumberFormat("de-DE", { style: "percent", maximumFractionDigits: 0 });
const dayMonthFmt = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit" });
const dayMonthYearFmt = new Intl.DateTimeFormat("de-DE", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const longDateFmt = new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long" });
const timeFmt = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" });

export function parseLocalDate(iso: string): Date {
  return new Date(iso + "T00:00:00");
}

export function formatNumber(n: number): string {
  return numberFmt.format(n);
}

/** 0.83 -> "83 %" */
export function formatPercent(ratio: number | null): string {
  if (ratio === null || !Number.isFinite(ratio)) return "–";
  return percentFmt.format(ratio);
}

export function formatDayMonth(iso: string): string {
  return dayMonthFmt.format(parseLocalDate(iso));
}

export function formatDate(iso: string): string {
  return dayMonthYearFmt.format(parseLocalDate(iso));
}

export function formatLongDate(iso: string): string {
  return longDateFmt.format(parseLocalDate(iso));
}

/** "01.09. – 06.09." */
export function formatDateRange(dates: string[]): string {
  if (dates.length === 0) return "";
  return `${formatDayMonth(dates[0])} – ${formatDayMonth(dates[dates.length - 1])}`;
}

/** SQLite "YYYY-MM-DD HH:MM:SS" (UTC) -> lokales Date */
export function parseSqliteDateTime(sqlite: string): Date {
  return new Date(sqlite.replace(" ", "T") + "Z");
}

/** SQLite "YYYY-MM-DD HH:MM:SS" (UTC) -> lokale Uhrzeit */
export function formatTimeFromSqlite(iso: string): string {
  return timeFmt.format(parseSqliteDateTime(iso));
}

const dateTimeFmt = new Intl.DateTimeFormat("de-DE", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** SQLite-Zeitstempel -> "02.09.2026, 14:05" */
export function formatSqliteDateTime(sqlite: string): string {
  return dateTimeFmt.format(parseSqliteDateTime(sqlite));
}

export function formatWeekLabel(isoYear: number, isoWeek: number): string {
  return `KW ${isoWeek} · ${isoYear}`;
}

/**
 * Kundenrate lesbar machen: der Rohwert ist "Kunden pro Abschluss" (z. B. 48,5).
 * Anzeige als "1 : 48" - je kleiner, desto besser.
 */
export function formatCustomerRate(rate: number): string {
  if (!Number.isFinite(rate) || rate <= 0) return "–";
  return `1 : ${numberFmt.format(Math.round(rate))}`;
}
