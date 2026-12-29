// Regeln des Wochenplans: Wochenschicht füllen, Rolltag, langer Tag und Arbeitszeit.
//
// Jeder Eintrag speichert die Schichtdaten (Name, Farbe, Zeiten) als Kopie. Dadurch bleiben
// vergangene Wochen unverändert, wenn eine Schicht später geändert oder gelöscht wird.
const db = require("./db");
const { weekDates, isoWeekOf, todayLocalIso } = require("./isoWeek");
const { isHoliday, isShortDay, SHORT_DAY } = require("./holidays");
const { isSchoolHoliday } = require("./schoolHolidays");

// Pause, die an jedem Arbeitstag von der Anwesenheit abgezogen wird (volle Woche = 38 Std.).
const BREAK_MINUTES = 30;
// Feiertag, Urlaub, Abwesenheit und Heiligabend/Silvester zählen wie ein normaler Arbeitstag, die Woche
// wird damit aber höchstens auf die volle Wochenarbeitszeit aufgefüllt.
const FULL_DAY_MINUTES = 7.5 * 60;
const FULL_WEEK_MINUTES = 38 * 60;
// plan_weeks.long_day: NULL = automatisch (letzter Arbeitstag), -1 = keiner, 0-5 = fester Tag.
const NO_LONG_DAY = -1;

const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const isWork = (entry) => entry?.kind === "shift" || entry?.kind === "custom";

const getShift = (id) => db.prepare("SELECT * FROM shifts WHERE id = ?").get(id);
const getWeekRow = (personId, isoYear, isoWeek) =>
  db
    .prepare("SELECT * FROM plan_weeks WHERE person_id = ? AND iso_year = ? AND iso_week = ?")
    .get(personId, isoYear, isoWeek);
const entriesOf = (personId, dates) =>
  dates.map((date) =>
    db.prepare("SELECT * FROM plan_entries WHERE person_id = ? AND entry_date = ?").get(personId, date)
  );

const getPerson = (id) => db.prepare("SELECT * FROM plan_people WHERE id = ?").get(id);

// Reine Datumsrechnung in UTC, damit die Sommerzeit keine Rolle spielt.
const addDays = (iso, days) => new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10);
// 0-6 = Mo-So
const weekdayOf = (iso) => (new Date(iso).getUTCDay() + 6) % 7;

// Fester Berufsschultag: gilt automatisch, außer an Feiertagen und in den Schulferien.
function isSchoolDay(person, date) {
  return (
    !!person.is_trainee &&
    !!person.school_since &&
    date >= person.school_since &&
    JSON.parse(person.school_days).includes(weekdayOf(date)) &&
    !isHoliday(date) &&
    !isSchoolHoliday(date)
  );
}

const vacationOn = (personId, date) =>
  db
    .prepare("SELECT * FROM plan_vacations WHERE person_id = ? AND start_date <= ? AND end_date >= ?")
    .get(personId, date, date);

// Was an den Tagen tatsächlich gilt: Urlaub von-bis vor Eintrag vor festem Schultag.
function plannedDays(person, dates) {
  return entriesOf(person.id, dates).map((entry, index) => {
    const date = dates[index];
    const vacation = isHoliday(date) ? null : vacationOn(person.id, date);
    if (vacation) return { kind: "vacation", vacation: { start: vacation.start_date, end: vacation.end_date } };
    return entry ?? (isSchoolDay(person, date) ? { kind: "school" } : undefined);
  });
}

const upsertEntry = db.prepare(`
  INSERT OR REPLACE INTO plan_entries
    (person_id, entry_date, kind, shift_id, shift_name, color_hue, start_time, end_time, long_start, long_end)
  VALUES (@personId, @date, @kind, @shiftId, @name, @hue, @start, @end, @longStart, @longEnd)
`);

function writeEntry(personId, date, kind, values = {}) {
  upsertEntry.run({
    personId,
    date,
    kind,
    shiftId: null,
    name: null,
    hue: null,
    start: null,
    end: null,
    longStart: null,
    longEnd: null,
    ...values,
  });
}

function writeShift(personId, date, shift) {
  const short = isShortDay(date);
  writeEntry(personId, date, "shift", {
    shiftId: shift.id,
    name: shift.name,
    hue: shift.color_hue,
    start: short ? SHORT_DAY.start : shift.start_time,
    end: short ? SHORT_DAY.end : shift.end_time,
    longStart: short ? null : shift.long_start,
    longEnd: short ? null : shift.long_end,
  });
}

function deleteEntry(personId, date) {
  db.prepare("DELETE FROM plan_entries WHERE person_id = ? AND entry_date = ?").run(personId, date);
}

// Tag auf die Wochenschicht zurücksetzen. Ohne Wochenschicht, an Feiertagen und an festen
// Schultagen bleibt kein Eintrag.
function resetToBase(personId, date, week) {
  const base = week?.base_shift_id ? getShift(week.base_shift_id) : null;
  if (base && !isHoliday(date) && !isSchoolDay(getPerson(personId), date)) writeShift(personId, date, base);
  else deleteEntry(personId, date);
}

function setLongDayValue(personId, isoYear, isoWeek, value) {
  db.prepare(
    `INSERT INTO plan_weeks (person_id, iso_year, iso_week, long_day) VALUES (?, ?, ?, ?)
     ON CONFLICT(person_id, iso_year, iso_week) DO UPDATE SET long_day = excluded.long_day`
  ).run(personId, isoYear, isoWeek, value);
}

// Letzter Arbeitstag der Woche - Heiligabend und Silvester sind nie der lange Tag.
function lastWorkday(entries) {
  return entries.reduce(
    (last, entry, index) => (isWork(entry) && !isShortDay(entry.entry_date) ? index : last),
    NO_LONG_DAY
  );
}

// Automatischer langer Tag. Aushilfen haben keinen: sie sind nur an einzelnen Tagen da.
const automaticLongDay = (person, entries) => (person.is_helper ? NO_LONG_DAY : lastWorkday(entries));

// Wochenschicht setzen: füllt freie Tage und ersetzt Tage der bisherigen Wochenschicht.
// Rolltag, Urlaub, Abwesenheit, eigene Zeiten und einzelne andere Schichten bleiben stehen.
const setWeekShift = db.transaction((personId, isoYear, isoWeek, shift) => {
  const previous = getWeekRow(personId, isoYear, isoWeek);
  const previousId = previous?.base_shift_id ?? null;
  const dates = weekDates(isoYear, isoWeek);
  const person = getPerson(personId);
  entriesOf(personId, dates).forEach((entry, index) => {
    const date = dates[index];
    const followsBase = entry?.kind === "shift" && previousId !== null && entry.shift_id === previousId;
    if (!shift) {
      if (followsBase) deleteEntry(personId, date);
    } else if (followsBase || (!entry && !isHoliday(date) && !isSchoolDay(person, date))) {
      writeShift(personId, date, shift);
    }
  });
  db.prepare(
    `INSERT INTO plan_weeks (person_id, iso_year, iso_week, base_shift_id, long_day) VALUES (?, ?, ?, ?, NULL)
     ON CONFLICT(person_id, iso_year, iso_week) DO UPDATE SET
       base_shift_id = excluded.base_shift_id,
       long_day = CASE WHEN excluded.base_shift_id IS NULL THEN NULL ELSE long_day END`
  ).run(personId, isoYear, isoWeek, shift?.id ?? null);
});

// Einzelnen Tag setzen. kind: shift | custom | roll | vacation | absent | school | reset
const setDay = db.transaction((personId, date, kind, { shift, start, end } = {}) => {
  const { isoYear, isoWeek } = isoWeekOf(date);
  const week = getWeekRow(personId, isoYear, isoWeek);
  const dates = weekDates(isoYear, isoWeek);

  // Tag in einem Urlaub von-bis: Der Urlaub wird an dieser Stelle geteilt.
  const vacation = vacationOn(personId, date);
  if (vacation) {
    if (kind === "vacation") return;
    db.prepare("DELETE FROM plan_vacations WHERE id = ?").run(vacation.id);
    insertVacation(personId, vacation.start_date, addDays(date, -1));
    insertVacation(personId, addDays(date, 1), vacation.end_date);
  }

  if (kind === "reset") resetToBase(personId, date, week);
  else if (kind === "shift") writeShift(personId, date, shift);
  else if (kind === "custom") writeEntry(personId, date, kind, { start, end });
  else {
    if (kind === "roll") {
      // Nur ein Rolltag pro Woche: der bisherige wird wieder zum normalen Tag.
      entriesOf(personId, dates).forEach((entry, index) => {
        if (entry?.kind === "roll" && dates[index] !== date) resetToBase(personId, dates[index], week);
      });
    }
    writeEntry(personId, date, kind);
  }

  // Ein fest gesetzter langer Tag, der keine Schicht mehr ist, fällt auf "automatisch" zurück.
  if (week?.long_day >= 0 && entriesOf(personId, dates)[week.long_day]?.kind !== "shift") {
    setLongDayValue(personId, isoYear, isoWeek, null);
  }
});

// Langen Tag von Hand setzen/entfernen. Entspricht das Ergebnis der Automatik, bleibt sie aktiv.
const setLongDay = db.transaction((person, date, long) => {
  const personId = person.id;
  const { isoYear, isoWeek } = isoWeekOf(date);
  const dates = weekDates(isoYear, isoWeek);
  const index = dates.indexOf(date);
  const entries = plannedDays(person, dates);
  if (entries[index]?.kind !== "shift" || !entries[index].long_start) return false;
  const automatic = automaticLongDay(person, entries);
  const current = getWeekRow(personId, isoYear, isoWeek)?.long_day ?? automatic;
  if (long) setLongDayValue(personId, isoYear, isoWeek, index === automatic ? null : index);
  else if (current === index) setLongDayValue(personId, isoYear, isoWeek, NO_LONG_DAY);
  return true;
});

// Sonntage am Rand entfallen, leere Zeiträume ebenso.
function insertVacation(personId, start, end) {
  const from = weekdayOf(start) === 6 ? addDays(start, 1) : start;
  const to = weekdayOf(end) === 6 ? addDays(end, -1) : end;
  if (from > to) return;
  db.prepare("INSERT INTO plan_vacations (person_id, start_date, end_date) VALUES (?, ?, ?)").run(
    personId,
    from,
    to
  );
}

// Urlaub von-bis eintragen. Überschneidungen werden zu einem Zeitraum. Liegt `replaceAt` in
// einem bestehenden Urlaub, wird dieser ersetzt (Zeitraum ändern).
const addVacation = db.transaction((personId, start, end, replaceAt = null) => {
  if (replaceAt) removeVacationOn(personId, replaceAt);
  const overlapping = db
    .prepare("SELECT * FROM plan_vacations WHERE person_id = ? AND start_date <= ? AND end_date >= ?")
    .all(personId, end, start);
  overlapping.forEach((v) => db.prepare("DELETE FROM plan_vacations WHERE id = ?").run(v.id));
  const starts = [start, ...overlapping.map((v) => v.start_date)].sort();
  const ends = [end, ...overlapping.map((v) => v.end_date)].sort();
  insertVacation(personId, starts[0], ends.at(-1));
});

function removeVacationOn(personId, date) {
  const vacation = vacationOn(personId, date);
  if (vacation) db.prepare("DELETE FROM plan_vacations WHERE id = ?").run(vacation.id);
  return !!vacation;
}

// Feste Schultage vor `until` als Einträge festschreiben, damit spätere Änderungen an der
// Person vergangene Wochen nicht verändern.
function freezeSchoolDays(person, until) {
  if (!person.school_since) return;
  for (let date = person.school_since; date < until; date = addDays(date, 1)) {
    if (isSchoolDay(person, date) && !entriesOf(person.id, [date])[0]) writeEntry(person.id, date, "school");
  }
}

// Azubi-Angaben ändern. Gilt ab der laufenden Woche; schon gefüllte Wochen werden angepasst.
const setTraining = db.transaction((personId, isTrainee, schoolDays) => {
  const before = getPerson(personId);
  const days = JSON.stringify(isTrainee ? [...new Set(schoolDays)].sort() : []);
  if (!!before.is_trainee === isTrainee && before.school_days === days) return;
  const current = isoWeekOf(todayLocalIso());
  const monday = weekDates(current.isoYear, current.isoWeek)[0];
  freezeSchoolDays(before, monday);
  db.prepare("UPDATE plan_people SET is_trainee = ?, school_days = ?, school_since = ? WHERE id = ?").run(
    isTrainee ? 1 : 0,
    days,
    monday,
    personId
  );
  const affected = new Set([...JSON.parse(before.school_days), ...JSON.parse(days)]);
  const weeks = db
    .prepare("SELECT * FROM plan_weeks WHERE person_id = ? AND base_shift_id IS NOT NULL")
    .all(personId);
  for (const week of weeks) {
    const dates = weekDates(week.iso_year, week.iso_week);
    if (dates[0] < monday) continue;
    entriesOf(personId, dates).forEach((entry, index) => {
      const followsBase = entry?.kind === "shift" && entry.shift_id === week.base_shift_id;
      if (affected.has(index) && (!entry || followsBase)) resetToBase(personId, dates[index], week);
    });
  }
});

// Aushilfe an ausgewählten Tagen (0-5) einer Woche eintragen, bei Bedarf neu anlegen.
const addHelper = db.transaction((helperId, name, { isoYear, isoWeek }, days, kind, values) => {
  const personId =
    helperId ??
    Number(db.prepare("INSERT INTO plan_people (name, is_helper) VALUES (?, 1)").run(name).lastInsertRowid);
  const dates = weekDates(isoYear, isoWeek);
  days.forEach((index) => setDay(personId, dates[index], kind, values));
  return personId;
});

// Im selben Entwurf angelegte und wieder entfernte Aushilfen gar nicht erst speichern.
function dropUnusedHelper(personId) {
  if (db.prepare("SELECT 1 FROM plan_entries WHERE person_id = ?").get(personId)) return;
  db.prepare("DELETE FROM plan_weeks WHERE person_id = ?").run(personId);
  db.prepare("DELETE FROM plan_people WHERE id = ?").run(personId);
}

function clearWeek(personId, isoYear, isoWeek) {
  const dates = weekDates(isoYear, isoWeek);
  db.transaction(() => {
    dates.forEach((date) => deleteEntry(personId, date));
    db.prepare("DELETE FROM plan_weeks WHERE person_id = ? AND iso_year = ? AND iso_week = ?").run(
      personId,
      isoYear,
      isoWeek
    );
  })();
}

const isPaidLeave = (entry) => entry?.kind === "vacation" || entry?.kind === "absent";

// Wochenstunden aus der gearbeiteten Zeit je Tag (`worked`, ohne Pausen) plus angerechneten Tagen.
function creditedMinutes(person, dates, entries, worked) {
  const sum = worked.reduce((total, n) => total + n, 0);
  // Aushilfen zählen nur mit tatsächlicher Zeit, ungeplante Wochen gar nicht.
  const planned = entries.some((entry) => isWork(entry) || isPaidLeave(entry));
  if (person.is_helper || !planned) return sum;
  const credits = entries.map((entry, index) => {
    if (isPaidLeave(entry) || (!entry && isHoliday(dates[index]))) return FULL_DAY_MINUTES;
    if (isWork(entry) && isShortDay(dates[index])) return Math.max(0, FULL_DAY_MINUTES - worked[index]);
    return 0;
  });
  // Ganze Woche frei (fünf Tage plus Rolltag): volle Woche, auch ohne langen Tag.
  if (sum === 0 && credits.filter((n) => n > 0).length >= 5) return FULL_WEEK_MINUTES;
  const credit = credits.reduce((total, n) => total + n, 0);
  return Math.max(sum, Math.min(sum + credit, FULL_WEEK_MINUTES));
}

function describePerson(person, isoYear, isoWeek, dates) {
  const week = getWeekRow(person.id, isoYear, isoWeek);
  const entries = plannedDays(person, dates);
  // Ein von Hand gesetzter langer Tag zählt nur, solange dort auch gearbeitet wird.
  const manual = week?.long_day ?? null;
  const longIndex =
    manual === NO_LONG_DAY || entries[manual]?.kind === "shift" ? manual : automaticLongDay(person, entries);
  const baseShiftId = week?.base_shift_id ?? null;
  const worked = dates.map(() => 0);

  const days = entries.map((entry, index) => {
    if (!entry) return null;
    const isLong = index === longIndex && entry.kind === "shift" && !!entry.long_start;
    const start = isLong ? entry.long_start : entry.start_time;
    const end = isLong ? entry.long_end : entry.end_time;
    if (isWork(entry)) worked[index] = Math.max(0, minutes(end) - minutes(start) - BREAK_MINUTES);
    return {
      kind: entry.kind,
      shiftId: entry.shift_id ?? null,
      shiftName: entry.shift_name ?? null,
      colorHue: entry.color_hue ?? null,
      start: start ?? null,
      end: end ?? null,
      longStart: entry.long_start ?? null,
      longEnd: entry.long_end ?? null,
      vacation: entry.vacation ?? null,
      isLong,
      isException: entry.kind === "shift" && baseShiftId !== null && entry.shift_id !== baseShiftId,
    };
  });

  return {
    id: person.id,
    name: person.name,
    userId: person.user_id,
    active: !!person.active,
    isHelper: !!person.is_helper,
    isTrainee: !!person.is_trainee,
    baseShiftId,
    // Alle sechs Tage belegt, aber kein Rolltag: Hinweis auf eine versehentliche 6-Tage-Woche.
    missingRollDay:
      baseShiftId !== null &&
      entries.every(Boolean) &&
      entries.some(isWork) &&
      !entriesOf(person.id, dates).some((entry) => entry?.kind === "roll"),
    netMinutes: creditedMinutes(person, dates, entries, worked),
    days,
  };
}

const toShift = (row) => ({
  id: row.id,
  name: row.name,
  start: row.start_time,
  end: row.end_time,
  longStart: row.long_start,
  longEnd: row.long_end,
  colorHue: row.color_hue,
  minStaff: row.min_staff,
  active: !!row.active,
});

function buildPlanWeek(isoYear, isoWeek) {
  const dates = weekDates(isoYear, isoWeek);
  // Aushilfen und entfernte Personen erscheinen nur in Wochen, in denen sie eingeplant sind.
  const people = db
    .prepare(
      `SELECT * FROM plan_people p
       WHERE (active = 1 AND is_helper = 0) OR EXISTS (
         SELECT 1 FROM plan_entries e WHERE e.person_id = p.id AND e.entry_date BETWEEN ? AND ?)
         OR EXISTS (
         SELECT 1 FROM plan_vacations v WHERE v.person_id = p.id AND v.start_date <= ? AND v.end_date >= ?)
       ORDER BY active DESC, is_helper, sort_order, id`
    )
    .all(dates[0], dates[5], dates[5], dates[0])
    .map((person) => describePerson(person, isoYear, isoWeek, dates));
  const used = new Set(people.flatMap((p) => p.days.map((d) => d?.shiftId)));
  const shifts = db
    .prepare("SELECT * FROM shifts ORDER BY sort_order, id")
    .all()
    .filter((shift) => shift.active || used.has(shift.id))
    .map(toShift);
  return { isoYear, isoWeek, dates, shifts, people };
}

function buildPlanSettings() {
  const people = db
    .prepare(
      `SELECT p.id, p.name, p.user_id AS userId, u.username, p.is_helper AS isHelper,
              p.is_trainee AS isTrainee, p.school_days AS schoolDays
       FROM plan_people p LEFT JOIN users u ON u.id = p.user_id
       WHERE p.active = 1 ORDER BY p.sort_order, p.id`
    )
    .all()
    .map((person) => ({
      ...person,
      isHelper: !!person.isHelper,
      isTrainee: !!person.isTrainee,
      schoolDays: JSON.parse(person.schoolDays),
      // Vergangener Urlaub steht weiter im Plan, muss hier aber nicht mehr gepflegt werden.
      vacations: db
        .prepare(
          `SELECT id, start_date AS start, end_date AS end FROM plan_vacations
           WHERE person_id = ? AND end_date >= ? ORDER BY start_date`
        )
        .all(person.id, todayLocalIso()),
    }));
  return {
    shifts: db.prepare("SELECT * FROM shifts WHERE active = 1 ORDER BY sort_order, id").all().map(toShift),
    people: people.filter((person) => !person.isHelper),
    helpers: people.filter((person) => person.isHelper),
  };
}

// Geänderte Schicht ab heute in bestehende Einträge übernehmen, Vergangenes bleibt stehen.
// Nur die Farbe gilt überall, damit sie in jeder Woche zur Schicht passt.
function refreshUpcomingEntries(shiftId) {
  const s = getShift(shiftId);
  db.prepare("UPDATE plan_entries SET color_hue = ? WHERE shift_id = ?").run(s.color_hue, shiftId);
  db.prepare("SELECT person_id, entry_date FROM plan_entries WHERE shift_id = ? AND entry_date >= ?")
    .all(shiftId, todayLocalIso())
    .forEach((entry) => writeShift(entry.person_id, entry.entry_date, s));
}

// Person aus dem Plan nehmen: kommende Einträge entfallen, heute und Vergangenes bleiben.
const removePerson = db.transaction((personId) => {
  const today = todayLocalIso();
  freezeSchoolDays(getPerson(personId), addDays(today, 1));
  db.prepare("DELETE FROM plan_entries WHERE person_id = ? AND entry_date > ?").run(personId, today);
  db.prepare("DELETE FROM plan_vacations WHERE person_id = ? AND start_date > ?").run(personId, today);
  db.prepare("UPDATE plan_vacations SET end_date = ? WHERE person_id = ? AND end_date > ?").run(
    today,
    personId,
    today
  );
  db.prepare("UPDATE plan_people SET active = 0, user_id = NULL, school_days = '[]' WHERE id = ?").run(personId);
});

module.exports = {
  minutes,
  getShift,
  setWeekShift,
  setDay,
  setLongDay,
  addVacation,
  removeVacationOn,
  setTraining,
  addHelper,
  clearWeek,
  dropUnusedHelper,
  buildPlanWeek,
  buildPlanSettings,
  refreshUpcomingEntries,
  removePerson,
};
