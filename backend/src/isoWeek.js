const {
  getISOWeek,
  getISOWeekYear,
  startOfISOWeek,
  addDays,
  formatISO,
  parseISO,
} = require("date-fns");

// Liefert { isoYear, isoWeek } für ein Date-Objekt oder "YYYY-MM-DD" (Default: heute)
function isoWeekOf(dateInput) {
  const d = dateInput ? (typeof dateInput === "string" ? parseISO(dateInput) : dateInput) : new Date();
  return { isoYear: getISOWeekYear(d), isoWeek: getISOWeek(d) };
}

// "Heute" als "YYYY-MM-DD" in der LOKALEN Zeitzone des Servers (siehe TZ-Env-Variable in
// docker-compose.yml). Bewusst NICHT toISOString() verwenden - das rechnet in UTC um und
// würde rund um Mitternacht auf das falsche Datum springen.
function todayLocalIso() {
  return formatISO(new Date(), { representation: "date" });
}

// Montag..Samstag der jeweiligen ISO-Woche als "YYYY-MM-DD"[] (6 Einträge, kein Sonntag -
// das Geschäft ist sonntags zu, analog zur Excel-Vorlage die nur Mo-Sa Spalten hat)
function weekDates(isoYear, isoWeek) {
  // 4. Januar liegt laut ISO-8601 immer in KW1
  const jan4 = new Date(Date.UTC(isoYear, 0, 4));
  const week1Monday = startOfISOWeek(jan4);
  const monday = addDays(week1Monday, (isoWeek - 1) * 7);
  return Array.from({ length: 6 }, (_, i) => formatISO(addDays(monday, i), { representation: "date" }));
}

const WEEKDAY_LABELS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];

module.exports = { isoWeekOf, weekDates, todayLocalIso, WEEKDAY_LABELS };
