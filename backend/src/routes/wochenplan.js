const express = require("express");
const { parseISO, isValid, formatISO } = require("date-fns");
const db = require("../db");
const { requireAuth, requireAdmin } = require("../auth");
const { isoWeekOf, weekDates } = require("../isoWeek");
const { emitPlanChanged } = require("../liveEvents");
const plan = require("../planLogic");

const router = express.Router();
router.use(requireAuth);

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const SHIFT_HUES = [100, 70, 245, 160, 25, 200, 110];

// Bewusst geworfene Eingabefehler -> 4xx mit verständlicher Meldung (siehe Handler unten).
class InputError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function requireWeek(source) {
  const isoYear = Number(source?.isoYear);
  const isoWeek = Number(source?.isoWeek);
  if (!Number.isInteger(isoYear) || !Number.isInteger(isoWeek) || isoYear < 2000 || isoYear > 2100 || isoWeek < 1)
    throw new InputError("Ungültige Kalenderwoche.");
  // KW 53 gibt es nicht in jedem Jahr.
  const actual = isoWeekOf(weekDates(isoYear, isoWeek)[0]);
  if (actual.isoYear !== isoYear || actual.isoWeek !== isoWeek) throw new InputError("Ungültige Kalenderwoche.");
  return { isoYear, isoWeek };
}

function requireCalendarDate(value) {
  const date = typeof value === "string" ? parseISO(value) : null;
  if (!date || !isValid(date) || formatISO(date, { representation: "date" }) !== value)
    throw new InputError("Ungültiges Datum.");
  return date;
}

// Zeitraum eines Urlaubs. Sonntage sind erlaubt, sie zählen nur nicht mit.
function requireVacation(person, { start, end }) {
  if (person.is_helper) throw new InputError("Urlaub von-bis gibt es nur für feste Personen im Plan.");
  const days = (requireCalendarDate(end) - requireCalendarDate(start)) / 86_400_000;
  if (days < 0) throw new InputError("Das Ende des Urlaubs liegt vor dem Beginn.");
  if (days > 366) throw new InputError("Ein Urlaub darf höchstens ein Jahr lang sein.");
  return [start, end];
}

function requireDate(value) {
  if (requireCalendarDate(value).getDay() === 0) throw new InputError("Sonntage gehören nicht zum Wochenplan.");
  return value;
}

function requirePerson(id) {
  const person = db.prepare("SELECT * FROM plan_people WHERE id = ? AND active = 1").get(Number(id) || 0);
  if (!person) throw new InputError("Person nicht gefunden.", 404);
  return person;
}

function requireShift(id) {
  const shift = plan.getShift(Number(id) || 0);
  if (!shift?.active) throw new InputError("Schicht nicht gefunden.", 404);
  return shift;
}

function requireTimes(start, end, label) {
  if (!TIME_RE.test(start ?? "") || !TIME_RE.test(end ?? ""))
    throw new InputError(`${label}: Bitte Beginn und Ende angeben.`);
  if (plan.minutes(end) <= plan.minutes(start))
    throw new InputError(`${label}: Das Ende muss nach dem Beginn liegen.`);
}

function requireName(value, max) {
  const name = typeof value === "string" ? value.trim() : "";
  if (!name) throw new InputError("Bitte einen Namen eingeben.");
  if (name.length > max) throw new InputError(`Der Name darf höchstens ${max} Zeichen haben.`);
  return name;
}

function readShift(body, exceptId = 0) {
  const { start, end, colorHue } = body || {};
  const name = requireName(body?.name, 20);
  const longStart = body?.longStart || null;
  const longEnd = body?.longEnd || null;
  requireTimes(start, end, "Arbeitszeit");
  if (longStart || longEnd) requireTimes(longStart, longEnd, "Langer Tag");
  if (!SHIFT_HUES.includes(colorHue)) throw new InputError("Ungültige Farbe.");
  const minStaff = body?.minStaff ?? 0;
  if (!Number.isInteger(minStaff) || minStaff < 0 || minStaff > 20)
    throw new InputError("Die Mindestbesetzung muss zwischen 0 und 20 liegen.");
  const names = db.prepare("SELECT name FROM shifts WHERE active = 1 AND id != ?").all(exceptId);
  if (names.some((row) => row.name.toLowerCase() === name.toLowerCase()))
    throw new InputError("Eine Schicht mit diesem Namen gibt es bereits.", 409);
  return { name, start, end, longStart, longEnd, colorHue, minStaff };
}

const isDayIndex = (d) => Number.isInteger(d) && d >= 0 && d <= 5;

function readPerson(body, exceptId = 0) {
  const name = requireName(body?.name, 40);
  const userId = body?.userId ?? null;
  if (userId !== null) {
    if (!db.prepare("SELECT 1 FROM users WHERE id = ? AND pending_approval = 0").get(Number(userId) || 0))
      throw new InputError("Konto nicht gefunden.", 404);
    if (db.prepare("SELECT 1 FROM plan_people WHERE user_id = ? AND id != ?").get(userId, exceptId))
      throw new InputError("Dieses Konto ist bereits mit einer anderen Person verknüpft.", 409);
  }
  const isTrainee = body?.isTrainee ?? false;
  const schoolDays = body?.schoolDays ?? [];
  if (typeof isTrainee !== "boolean") throw new InputError("Ungültige Auswahl.");
  if (!Array.isArray(schoolDays) || !schoolDays.every(isDayIndex)) throw new InputError("Ungültige Schultage.");
  return { name, userId, isTrainee, schoolDays };
}

function saveOrder(table, ids) {
  const filter = table === "plan_people" ? "active = 1 AND is_helper = 0" : "active = 1";
  const current = db.prepare(`SELECT id FROM ${table} WHERE ${filter}`).all().map((row) => row.id);
  if (!Array.isArray(ids) || ids.length !== current.length || !current.every((id) => ids.includes(id)))
    throw new InputError("Die Liste hat sich zwischenzeitlich geändert. Bitte neu laden.", 409);
  const update = db.prepare(`UPDATE ${table} SET sort_order = ? WHERE id = ?`);
  db.transaction(() => ids.forEach((id, index) => update.run(index + 1, id)))();
}

const nextSort = (table) => db.prepare(`SELECT COALESCE(MAX(sort_order), 0) + 1 AS n FROM ${table}`).get().n;

function respondWeek(res, { isoYear, isoWeek }) {
  emitPlanChanged(isoYear, isoWeek);
  res.json(plan.buildPlanWeek(isoYear, isoWeek));
}

function respondSettings(res, status = 200) {
  emitPlanChanged();
  res.status(status).json(plan.buildPlanSettings());
}

// ---------- Lesen: alle angemeldeten Personen sehen den Gesamtplan ----------
router.get("/", (req, res) => {
  const { isoYear, isoWeek } = requireWeek(req.query);
  res.json(plan.buildPlanWeek(isoYear, isoWeek));
});

// ---------- Ab hier nur Admins ----------
router.use(requireAdmin);

// Die Bearbeitung läuft als Entwurf im Browser: eine Liste von Änderungen, die hier in
// Reihenfolge angewendet wird - als Vorschau (wird zurückgerollt) oder zum Speichern.
const CHANGES = {
  weekShift({ week, person, body }) {
    const shift = body.shiftId === null ? null : requireShift(body.shiftId);
    plan.setWeekShift(person().id, week.isoYear, week.isoWeek, shift);
  },

  day({ date, person, body }) {
    const { kind, start, end } = body;
    if (!["shift", "custom", "roll", "vacation", "absent", "school", "reset"].includes(kind))
      throw new InputError("Ungültige Auswahl.");
    if (kind === "custom") requireTimes(start, end, "Eigene Uhrzeit");
    const shift = kind === "shift" ? requireShift(body.shiftId) : null;
    plan.setDay(person().id, date(), kind, { shift, start, end });
  },

  longDay({ date, person, body }) {
    if (typeof body.long !== "boolean") throw new InputError("Ungültige Auswahl.");
    if (!plan.setLongDay(person(), date(), body.long))
      throw new InputError("Für diesen Tag gibt es keine lange Schicht.");
  },

  // Gilt auch über die angezeigte Woche hinaus. Liegt `date` schon in einem Urlaub, wird er geändert.
  vacation({ date, person, body }) {
    const target = person();
    plan.addVacation(target.id, ...requireVacation(target, body), date());
  },

  removeVacation({ date, person }) {
    if (!plan.removeVacationOn(person().id, date())) throw new InputError("Urlaub nicht gefunden.", 404);
  },

  // Bekannte Namen werden wiederverwendet. Neue Aushilfen spricht der Entwurf bis zum
  // Speichern über eine selbst vergebene negative tempId an.
  addHelper({ week, body, newHelpers }) {
    const name = requireName(body.name, 40);
    const { days, start, end, tempId } = body;
    if (!Number.isInteger(tempId) || tempId >= 0) throw new InputError("Ungültige Aushilfe.");
    if (!Array.isArray(days) || !days.length || !days.every(isDayIndex))
      throw new InputError("Bitte mindestens einen Tag auswählen.");
    const shift = body.shiftId ? requireShift(body.shiftId) : null;
    if (!shift) requireTimes(start, end, "Eigene Uhrzeit");
    const known = db
      .prepare("SELECT * FROM plan_people WHERE active = 1")
      .all()
      .filter((person) => person.name.toLowerCase() === name.toLowerCase());
    if (known.some((person) => !person.is_helper))
      throw new InputError(`${name} steht bereits fest im Plan. Trage die Tage dort in der Zeile ein.`, 409);
    const knownId = known[0]?.id ?? null;
    const id = plan.addHelper(knownId, name, week, days, shift ? "shift" : "custom", { shift, start, end });
    newHelpers.set(tempId, { id, created: knownId === null });
  },

  clearHelper({ week, person }) {
    const helper = person();
    if (!helper.is_helper) throw new InputError("Nur Aushilfen lassen sich aus einer Woche entfernen.");
    plan.clearWeek(helper.id, week.isoYear, week.isoWeek);
  },
};

function applyChanges(week, changes) {
  if (!Array.isArray(changes) || changes.length > 1000) throw new InputError("Ungültige Änderungen.");
  const newHelpers = new Map();
  for (const body of changes) {
    if (!body || !Object.hasOwn(CHANGES, body.type)) throw new InputError("Ungültige Änderung.");
    CHANGES[body.type]({
      week,
      body,
      newHelpers,
      person: () => requirePerson(newHelpers.get(body.personId)?.id ?? body.personId),
      date: () => {
        const date = requireDate(body.date);
        const actual = isoWeekOf(date);
        if (actual.isoYear !== week.isoYear || actual.isoWeek !== week.isoWeek)
          throw new InputError("Der Tag gehört nicht zu dieser Woche.");
        return date;
      },
    });
  }
  return newHelpers;
}

router.post("/week/preview", (req, res) => {
  const week = requireWeek(req.body);
  const rollback = new Error("Vorschau");
  let preview;
  try {
    db.transaction(() => {
      const newHelpers = applyChanges(week, req.body.changes);
      preview = plan.buildPlanWeek(week.isoYear, week.isoWeek);
      for (const [tempId, { id, created }] of newHelpers) {
        const person = created && preview.people.find((p) => p.id === id);
        if (person) person.id = tempId;
      }
      throw rollback;
    })();
  } catch (err) {
    if (err !== rollback) throw err;
  }
  res.json(preview);
});

router.put("/week", (req, res) => {
  const week = requireWeek(req.body);
  db.transaction(() => {
    for (const { id, created } of applyChanges(week, req.body.changes).values())
      if (created) plan.dropUnusedHelper(id);
  })();
  // Urlaub kann über die Woche hinausreichen: dann laden alle neu.
  if (req.body.changes.some((c) => c.type === "vacation" || c.type === "removeVacation")) emitPlanChanged();
  respondWeek(res, week);
});

router.get("/settings", (req, res) => res.json(plan.buildPlanSettings()));

router.post("/shifts", (req, res) => {
  const s = readShift(req.body);
  db.prepare(
    `INSERT INTO shifts (name, start_time, end_time, long_start, long_end, color_hue, min_staff, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(s.name, s.start, s.end, s.longStart, s.longEnd, s.colorHue, s.minStaff, nextSort("shifts"));
  respondSettings(res, 201);
});

router.put("/shifts/order", (req, res) => {
  saveOrder("shifts", req.body?.ids);
  respondSettings(res);
});

router.patch("/shifts/:id", (req, res) => {
  const { id } = requireShift(req.params.id);
  const s = readShift(req.body, id);
  db.transaction(() => {
    db.prepare(
      `UPDATE shifts SET name = ?, start_time = ?, end_time = ?, long_start = ?, long_end = ?, color_hue = ?,
         min_staff = ?
       WHERE id = ?`
    ).run(s.name, s.start, s.end, s.longStart, s.longEnd, s.colorHue, s.minStaff, id);
    plan.refreshUpcomingEntries(id);
  })();
  respondSettings(res);
});

router.delete("/shifts/:id", (req, res) => {
  const { id } = requireShift(req.params.id);
  db.prepare("UPDATE shifts SET active = 0 WHERE id = ?").run(id);
  respondSettings(res);
});

router.post("/people", (req, res) => {
  const p = readPerson(req.body);
  db.transaction(() => {
    const { lastInsertRowid } = db
      .prepare("INSERT INTO plan_people (name, user_id, sort_order) VALUES (?, ?, ?)")
      .run(p.name, p.userId, nextSort("plan_people"));
    plan.setTraining(Number(lastInsertRowid), p.isTrainee, p.schoolDays);
  })();
  respondSettings(res, 201);
});

router.put("/people/order", (req, res) => {
  saveOrder("plan_people", req.body?.ids);
  respondSettings(res);
});

router.patch("/people/:id", (req, res) => {
  const { id } = requirePerson(req.params.id);
  const p = readPerson(req.body, id);
  db.transaction(() => {
    db.prepare("UPDATE plan_people SET name = ?, user_id = ? WHERE id = ?").run(p.name, p.userId, id);
    plan.setTraining(id, p.isTrainee, p.schoolDays);
  })();
  respondSettings(res);
});

router.delete("/people/:id", (req, res) => {
  plan.removePerson(requirePerson(req.params.id).id);
  respondSettings(res);
});

router.post("/people/:id/vacations", (req, res) => {
  const person = requirePerson(req.params.id);
  plan.addVacation(person.id, ...requireVacation(person, req.body || {}));
  respondSettings(res, 201);
});

router.delete("/people/:id/vacations/:vacationId", (req, res) => {
  const { id } = requirePerson(req.params.id);
  const { changes } = db
    .prepare("DELETE FROM plan_vacations WHERE id = ? AND person_id = ?")
    .run(Number(req.params.vacationId) || 0, id);
  if (!changes) throw new InputError("Urlaub nicht gefunden.", 404);
  respondSettings(res);
});

// eslint-disable-next-line no-unused-vars
router.use((err, req, res, next) => {
  if (err instanceof InputError) return res.status(err.status).json({ error: err.message });
  next(err);
});

module.exports = router;
