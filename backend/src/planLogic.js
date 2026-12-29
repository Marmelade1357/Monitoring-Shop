// Regeln des Wochenplans: Wochenschicht füllen, Rolltag, langer Tag und Arbeitszeit.
//
// Jeder Eintrag speichert die Schichtdaten (Name, Farbe, Zeiten) als Kopie. Dadurch bleiben
// vergangene Wochen unverändert, wenn eine Schicht später geändert oder gelöscht wird.
const db = require("./db");
const { weekDates, isoWeekOf, todayLocalIso } = require("./isoWeek");
const { isHoliday } = require("./holidays");

// Pause, die an jedem Arbeitstag von der Anwesenheit abgezogen wird (volle Woche = 38 Std.).
const BREAK_MINUTES = 30;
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
  writeEntry(personId, date, "shift", {
    shiftId: shift.id,
    name: shift.name,
    hue: shift.color_hue,
    start: shift.start_time,
    end: shift.end_time,
    longStart: shift.long_start,
    longEnd: shift.long_end,
  });
}

function deleteEntry(personId, date) {
  db.prepare("DELETE FROM plan_entries WHERE person_id = ? AND entry_date = ?").run(personId, date);
}

// Tag auf die Wochenschicht zurücksetzen - ohne Wochenschicht oder am Feiertag bleibt er leer.
function resetToBase(personId, date, week) {
  const base = week?.base_shift_id ? getShift(week.base_shift_id) : null;
  if (base && !isHoliday(date)) writeShift(personId, date, base);
  else deleteEntry(personId, date);
}

function setLongDayValue(personId, isoYear, isoWeek, value) {
  db.prepare(
    `INSERT INTO plan_weeks (person_id, iso_year, iso_week, long_day) VALUES (?, ?, ?, ?)
     ON CONFLICT(person_id, iso_year, iso_week) DO UPDATE SET long_day = excluded.long_day`
  ).run(personId, isoYear, isoWeek, value);
}

function lastWorkday(entries) {
  return entries.reduce((last, entry, index) => (isWork(entry) ? index : last), NO_LONG_DAY);
}

// Automatischer langer Tag. Aushilfen haben keinen: sie sind nur an einzelnen Tagen da.
const automaticLongDay = (person, entries) => (person.is_helper ? NO_LONG_DAY : lastWorkday(entries));

// Wochenschicht setzen: füllt freie Tage und ersetzt Tage der bisherigen Wochenschicht.
// Rolltag, Urlaub, Abwesenheit, eigene Zeiten und einzelne andere Schichten bleiben stehen.
const setWeekShift = db.transaction((personId, isoYear, isoWeek, shift) => {
  const previous = getWeekRow(personId, isoYear, isoWeek);
  const previousId = previous?.base_shift_id ?? null;
  const dates = weekDates(isoYear, isoWeek);
  entriesOf(personId, dates).forEach((entry, index) => {
    const date = dates[index];
    const followsBase = entry?.kind === "shift" && previousId !== null && entry.shift_id === previousId;
    if (!shift) {
      if (followsBase) deleteEntry(personId, date);
    } else if (followsBase || (!entry && !isHoliday(date))) {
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

// Einzelnen Tag setzen. kind: shift | custom | roll | vacation | absent | reset
const setDay = db.transaction((personId, date, kind, { shift, start, end } = {}) => {
  const { isoYear, isoWeek } = isoWeekOf(date);
  const week = getWeekRow(personId, isoYear, isoWeek);
  const dates = weekDates(isoYear, isoWeek);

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
  const entries = entriesOf(personId, dates);
  if (entries[index]?.kind !== "shift" || !entries[index].long_start) return false;
  const automatic = automaticLongDay(person, entries);
  const current = getWeekRow(personId, isoYear, isoWeek)?.long_day ?? automatic;
  if (long) setLongDayValue(personId, isoYear, isoWeek, index === automatic ? null : index);
  else if (current === index) setLongDayValue(personId, isoYear, isoWeek, NO_LONG_DAY);
  return true;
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

function describePerson(person, isoYear, isoWeek, dates) {
  const week = getWeekRow(person.id, isoYear, isoWeek);
  const entries = entriesOf(person.id, dates);
  const longIndex = week?.long_day ?? automaticLongDay(person, entries);
  const baseShiftId = week?.base_shift_id ?? null;
  let netMinutes = 0;

  const days = entries.map((entry, index) => {
    if (!entry) return null;
    const isLong = index === longIndex && entry.kind === "shift" && !!entry.long_start;
    const start = isLong ? entry.long_start : entry.start_time;
    const end = isLong ? entry.long_end : entry.end_time;
    if (isWork(entry)) netMinutes += Math.max(0, minutes(end) - minutes(start) - BREAK_MINUTES);
    return {
      kind: entry.kind,
      shiftId: entry.shift_id,
      shiftName: entry.shift_name,
      colorHue: entry.color_hue,
      start,
      end,
      longStart: entry.long_start,
      longEnd: entry.long_end,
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
    baseShiftId,
    // Alle sechs Tage belegt, aber kein Rolltag: Hinweis auf eine versehentliche 6-Tage-Woche.
    missingRollDay:
      baseShiftId !== null &&
      entries.every(Boolean) &&
      entries.some(isWork) &&
      !entries.some((entry) => entry.kind === "roll"),
    netMinutes,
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
       ORDER BY active DESC, is_helper, sort_order, id`
    )
    .all(dates[0], dates[5])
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
      `SELECT p.id, p.name, p.user_id AS userId, u.username, p.is_helper AS isHelper
       FROM plan_people p LEFT JOIN users u ON u.id = p.user_id
       WHERE p.active = 1 ORDER BY p.sort_order, p.id`
    )
    .all()
    .map((person) => ({ ...person, isHelper: !!person.isHelper }));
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
  db.prepare(
    `UPDATE plan_entries SET shift_name = ?, start_time = ?, end_time = ?, long_start = ?, long_end = ?
     WHERE shift_id = ? AND entry_date >= ?`
  ).run(s.name, s.start_time, s.end_time, s.long_start, s.long_end, shiftId, todayLocalIso());
}

// Person aus dem Plan nehmen: kommende Einträge entfallen, heute und Vergangenes bleiben.
const removePerson = db.transaction((personId) => {
  db.prepare("DELETE FROM plan_entries WHERE person_id = ? AND entry_date > ?").run(personId, todayLocalIso());
  db.prepare("UPDATE plan_people SET active = 0, user_id = NULL WHERE id = ?").run(personId);
});

module.exports = {
  minutes,
  getShift,
  setWeekShift,
  setDay,
  setLongDay,
  addHelper,
  clearWeek,
  dropUnusedHelper,
  buildPlanWeek,
  buildPlanSettings,
  refreshUpcomingEntries,
  removePerson,
};
