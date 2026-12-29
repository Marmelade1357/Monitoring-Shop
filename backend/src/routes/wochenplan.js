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
// Farbtöne der Schichten, -1 = Weiß.
const SHIFT_HUES = [70, 245, 160, 25, 200, 110, -1];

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

function requireDate(value) {
  const date = typeof value === "string" ? parseISO(value) : null;
  if (!date || !isValid(date) || formatISO(date, { representation: "date" }) !== value)
    throw new InputError("Ungültiges Datum.");
  if (date.getDay() === 0) throw new InputError("Sonntage gehören nicht zum Wochenplan.");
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

function readPerson(body, exceptId = 0) {
  const name = requireName(body?.name, 40);
  const userId = body?.userId ?? null;
  if (userId !== null) {
    if (!db.prepare("SELECT 1 FROM users WHERE id = ? AND pending_approval = 0").get(Number(userId) || 0))
      throw new InputError("Konto nicht gefunden.", 404);
    if (db.prepare("SELECT 1 FROM plan_people WHERE user_id = ? AND id != ?").get(userId, exceptId))
      throw new InputError("Dieses Konto ist bereits mit einer anderen Person verknüpft.", 409);
  }
  return { name, userId };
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

router.put("/week-shift", (req, res) => {
  const week = requireWeek(req.body);
  const person = requirePerson(req.body.personId);
  const shift = req.body.shiftId === null ? null : requireShift(req.body.shiftId);
  plan.setWeekShift(person.id, week.isoYear, week.isoWeek, shift);
  respondWeek(res, week);
});

router.put("/day", (req, res) => {
  const { kind, start, end } = req.body || {};
  const date = requireDate(req.body?.date);
  const person = requirePerson(req.body.personId);
  if (!["shift", "custom", "roll", "vacation", "absent", "reset"].includes(kind))
    throw new InputError("Ungültige Auswahl.");
  if (kind === "custom") requireTimes(start, end, "Eigene Uhrzeit");
  const shift = kind === "shift" ? requireShift(req.body.shiftId) : null;
  plan.setDay(person.id, date, kind, { shift, start, end });
  respondWeek(res, isoWeekOf(date));
});

router.put("/long-day", (req, res) => {
  const date = requireDate(req.body?.date);
  const person = requirePerson(req.body.personId);
  if (typeof req.body.long !== "boolean") throw new InputError("Ungültige Auswahl.");
  if (!plan.setLongDay(person, date, req.body.long))
    throw new InputError("Für diesen Tag gibt es keine lange Schicht.");
  respondWeek(res, isoWeekOf(date));
});

// Aushilfe direkt im Wochenplan eintragen. Bekannte Namen werden wiederverwendet.
router.post("/helpers", (req, res) => {
  const week = requireWeek(req.body);
  const name = requireName(req.body.name, 40);
  const { days, start, end } = req.body;
  if (!Array.isArray(days) || !days.length || !days.every((d) => Number.isInteger(d) && d >= 0 && d <= 5))
    throw new InputError("Bitte mindestens einen Tag auswählen.");
  const shift = req.body.shiftId ? requireShift(req.body.shiftId) : null;
  if (!shift) requireTimes(start, end, "Eigene Uhrzeit");
  const known = db
    .prepare("SELECT * FROM plan_people WHERE active = 1")
    .all()
    .filter((person) => person.name.toLowerCase() === name.toLowerCase());
  if (known.some((person) => !person.is_helper))
    throw new InputError(`${name} steht bereits fest im Plan. Trage die Tage dort in der Zeile ein.`, 409);
  plan.addHelper(known[0]?.id ?? null, name, week, days, shift ? "shift" : "custom", { shift, start, end });
  respondWeek(res, week);
});

router.delete("/helpers/:id/week", (req, res) => {
  const week = requireWeek(req.query);
  const person = requirePerson(req.params.id);
  if (!person.is_helper) throw new InputError("Nur Aushilfen lassen sich aus einer Woche entfernen.");
  plan.clearWeek(person.id, week.isoYear, week.isoWeek);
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
  db.prepare("INSERT INTO plan_people (name, user_id, sort_order) VALUES (?, ?, ?)").run(
    p.name,
    p.userId,
    nextSort("plan_people")
  );
  respondSettings(res, 201);
});

router.put("/people/order", (req, res) => {
  saveOrder("plan_people", req.body?.ids);
  respondSettings(res);
});

router.patch("/people/:id", (req, res) => {
  const { id } = requirePerson(req.params.id);
  const p = readPerson(req.body, id);
  db.prepare("UPDATE plan_people SET name = ?, user_id = ? WHERE id = ?").run(p.name, p.userId, id);
  respondSettings(res);
});

router.delete("/people/:id", (req, res) => {
  plan.removePerson(requirePerson(req.params.id).id);
  respondSettings(res);
});

// eslint-disable-next-line no-unused-vars
router.use((err, req, res, next) => {
  if (err instanceof InputError) return res.status(err.status).json({ error: err.message });
  next(err);
});

module.exports = router;
