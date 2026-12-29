const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");

const directory = mkdtempSync(path.join(tmpdir(), "monitoring-plan-test-"));
process.env.DATA_DIR = directory;
process.env.TZ = "Europe/Berlin";
process.env.INITIAL_ADMIN_PASSWORD = "isolated-test-password";

const express = require("express");
const Database = require("better-sqlite3");
let db, server, base, tokens;

before(async () => {
  // Bestand vor dem Update: ein aktives und ein deaktiviertes Konto.
  const old = new Database(path.join(directory, "monitoring.sqlite"));
  old.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL, display_name TEXT NOT NULL, role TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
    pending_approval INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')));
    INSERT INTO users (username, password_hash, display_name, role, active) VALUES
      ('chef', 'x', 'Chef', 'admin', 1), ('anna', 'x', 'Anna', 'employee', 1), ('alt', 'x', 'Alt', 'employee', 0);`);
  old.close();
  db = require("../src/db");
  const { issueToken } = require("../src/auth");
  const app = express();
  app.use(express.json());
  app.use("/admin", (require("../src/routes/appAktivierung"), require("../src/routes/admin")));
  app.use("/plan", require("../src/routes/wochenplan"));
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  tokens = {
    admin: issueToken({ id: 1, username: "chef", role: "admin", display_name: "Chef" }),
    employee: issueToken({ id: 2, username: "anna", role: "employee", display_name: "Anna" }),
  };
});

after(() => {
  server.close();
  db.close();
  rmSync(directory, { recursive: true, force: true });
});

async function call(method, url, body, role = "admin") {
  const res = await fetch(base + url, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokens[role]}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json() };
}

async function newPerson(name) {
  const { data } = await call("POST", "/plan/people", { name });
  return data.people.at(-1).id;
}
const row = (data, id) => data.people.find((p) => p.id === id);
const longDay = (person) => person.days.findIndex((d) => d?.isLong);
const FRUEH = 1;
const SPAET = 2;
// KW 3/2099: Mo 12.01. - Sa 17.01., keine Feiertage, sicher in der Zukunft.
const week = { isoYear: 2099, isoWeek: 3 };
const day = (i) => `2099-01-${12 + i}`;
const save = (changes, w = week) => call("PUT", "/plan/week", { ...w, changes });
const preview = (changes, w = week) => call("POST", "/plan/week/preview", { ...w, changes });
const load = async (w = week) => (await call("GET", `/plan?isoYear=${w.isoYear}&isoWeek=${w.isoWeek}`)).data;
const setWeek = (personId, shiftId, w) => save([{ type: "weekShift", personId, shiftId }], w);
const setDay = (personId, i, kind, extra) => save([{ type: "day", personId, date: day(i), kind, ...extra }]);
const setLong = (personId, i, long) => save([{ type: "longDay", personId, date: day(i), long }]);

test("Standardschichten und aktive Konten sind nach dem Update vorhanden", async () => {
  const { data } = await call("GET", "/plan/settings");
  assert.deepEqual(
    data.shifts.map((s) => [s.name, s.start, s.end, s.longStart, s.longEnd, s.minStaff, s.colorHue]),
    [["Früh", "09:30", "17:30", "09:30", "18:00", 2, 100], ["Spät", "12:30", "20:30", "12:00", "20:30", 2, 25], ["Mittel", "11:00", "19:00", "11:00", "19:30", 0, 160]]
  );
  assert.deepEqual(data.people.map((p) => p.name), ["Anna", "Chef"]);
});

test("Mitarbeiter lesen den Plan, ändern dürfen ihn nur Admins", async () => {
  assert.equal((await call("GET", "/plan?isoYear=2099&isoWeek=3", null, "employee")).status, 200);
  for (const [method, url] of [
    ["PUT", "/plan/week"], ["POST", "/plan/week/preview"], ["GET", "/plan/settings"],
    ["POST", "/plan/shifts"], ["PATCH", "/plan/shifts/1"], ["DELETE", "/plan/shifts/1"], ["PUT", "/plan/shifts/order"],
    ["POST", "/plan/people"], ["PATCH", "/plan/people/1"], ["DELETE", "/plan/people/1"], ["POST", "/plan/people/1/vacations"], ["DELETE", "/plan/people/1/vacations/1"], ["PUT", "/plan/people/order"],
  ])
    assert.equal((await call(method, url, method === "GET" ? null : {}, "employee")).status, 403, `${method} ${url}`);
  assert.equal((await fetch(`${base}/plan?isoYear=2099&isoWeek=3`)).status, 401);
});

test("Woche füllen, Rolltag setzen: langer Tag wandert und die Woche hat 38 Stunden", async () => {
  const id = await newPerson("Woche");
  let p = row((await setWeek(id, FRUEH)).data, id);
  assert.equal(p.missingRollDay, true);
  assert.equal(longDay(p), 5);

  p = row((await setDay(id, 5, "roll")).data, id);
  assert.equal(p.missingRollDay, false);
  assert.equal(longDay(p), 4);
  assert.equal(p.days[4].end, "18:00");
  assert.equal(p.netMinutes, 38 * 60);

  // Rolltag verschieben: der alte wird wieder Früh, es gibt nur einen.
  p = row((await setDay(id, 2, "roll")).data, id);
  assert.deepEqual(p.days.map((d) => d.kind), ["shift", "shift", "roll", "shift", "shift", "shift"]);
  assert.equal(longDay(p), 5);

  p = row((await setWeek(id, SPAET)).data, id);
  assert.equal(p.days[2].kind, "roll");
  assert.equal(p.days[5].start, "12:00");
  assert.equal(p.netMinutes, 38 * 60);
});

test("Mittel-Woche endet am letzten Arbeitstag um 19:30 und hat 38 Stunden", async () => {
  const id = await newPerson("Mitte");
  await setWeek(id, 3);
  const p = row((await setDay(id, 5, "roll")).data, id);
  assert.equal(`${p.days[4].start}-${p.days[4].end}`, "11:00-19:30");
  assert.equal(p.netMinutes, 38 * 60);
});

test("einzelne Spätschicht in der Frühwoche und zurück", async () => {
  const id = await newPerson("Wechsel");
  await setWeek(id, FRUEH);
  await setDay(id, 5, "roll");
  let p = row((await setDay(id, 1, "shift", { shiftId: SPAET })).data, id);
  assert.equal(p.days[1].shiftName, "Spät");
  assert.deepEqual(p.days.map((d) => d.isException), [false, true, false, false, false, false]);
  p = row((await setDay(id, 4, "shift", { shiftId: SPAET })).data, id);
  assert.equal(`${p.days[4].start}-${p.days[4].end}`, "12:00-20:30");
  assert.equal(p.netMinutes, 38 * 60);
  p = row((await setDay(id, 1, "reset")).data, id);
  assert.equal(p.days[1].shiftName, "Früh");
  p = row((await setWeek(id, null)).data, id);
  assert.deepEqual(p.days.map((d) => d?.kind ?? null), [null, null, null, null, "shift", "roll"]);
});

test("Urlaub und eigene Zeiten bleiben beim Füllen stehen, Pause gilt an jedem Arbeitstag", async () => {
  const id = await newPerson("Aushilfe");
  await setDay(id, 5, "custom", { start: "12:00", end: "17:00" });
  let p = row((await setDay(id, 4, "vacation")).data, id);
  assert.equal(p.netMinutes, 270 + 450);
  p = row((await setWeek(id, FRUEH)).data, id);
  assert.deepEqual(p.days.map((d) => d.kind), ["shift", "shift", "shift", "shift", "vacation", "custom"]);
});

test("langer Tag von Hand geht vor und fällt sonst auf die Automatik zurück", async () => {
  const id = await newPerson("Lang");
  await setWeek(id, FRUEH);
  assert.equal(longDay(row((await setLong(id, 1, true)).data, id)), 1);
  assert.equal(longDay(row((await setDay(id, 5, "roll")).data, id)), 1);
  assert.equal(longDay(row((await setDay(id, 1, "vacation")).data, id)), 4);
  assert.equal(longDay(row((await setLong(id, 4, false)).data, id)), -1);
  assert.equal(longDay(row((await setLong(id, 4, true)).data, id)), 4);
  assert.equal(longDay(row((await setDay(id, 4, "absent")).data, id)), 3);
  assert.equal((await setLong(id, 4, true)).status, 400);
});

test("Feiertage werden nicht gefüllt", async () => {
  const id = await newPerson("Feiertag");
  // KW 15/2099: Karfreitag 10.04.; KW 16: Ostermontag 13.04.
  let p = row((await setWeek(id, FRUEH, { isoYear: 2099, isoWeek: 15 })).data, id);
  assert.equal(p.days[4], null);
  assert.equal(longDay(p), 5);
  assert.equal(p.missingRollDay, false);
  p = row((await setWeek(id, FRUEH, { isoYear: 2099, isoWeek: 16 })).data, id);
  assert.equal(p.days[0], null);
});

test("geänderte und gelöschte Schichten lassen vergangene Wochen unverändert", async () => {
  const { data } = await call("POST", "/plan/shifts", { name: "Kurz", start: "10:00", end: "18:00", colorHue: 160 });
  const shiftId = data.shifts.at(-1).id;
  const id = await newPerson("Historie");
  const past = { isoYear: 2020, isoWeek: 3 };
  await setWeek(id, shiftId, past);
  await setWeek(id, shiftId);
  const patch = await call("PATCH", `/plan/shifts/${shiftId}`, { name: "Kürzer", start: "11:00", end: "19:00", colorHue: 200, minStaff: 3 });
  assert.equal(patch.status, 200);
  assert.equal(patch.data.shifts.at(-1).minStaff, 3);
  assert.equal(row(await load(past), id).days[0].start, "10:00");
  assert.equal(row(await load(past), id).days[0].shiftName, "Kurz");
  assert.equal(row(await load(past), id).days[0].colorHue, 200);
  assert.equal(row(await load(week), id).days[0].start, "11:00");

  await call("DELETE", `/plan/shifts/${shiftId}`);
  assert.equal(row(await load(past), id).days[0].start, "10:00");
  assert.equal((await setDay(id, 0, "shift", { shiftId })).status, 404);

  await call("DELETE", `/plan/people/${id}`);
  assert.equal(row(await load(past), id).active, false);
  assert.equal(row(await load(week), id), undefined);
});

test("Konto löschen löst nur die Verknüpfung", async () => {
  assert.equal((await call("POST", "/plan/people", { name: "Doppelt", userId: 2 })).status, 409);
  assert.equal((await call("DELETE", "/admin/users/2")).status, 200);
  const anna = (await call("GET", "/plan/settings")).data.people.find((p) => p.name === "Anna");
  assert.equal(anna.userId, null);
  assert.deepEqual(db.pragma("foreign_key_check"), []);
});

test("Aushilfen erscheinen nur in Wochen, in denen sie eingetragen sind", async () => {
  const add = (body, w) =>
    save([{ type: "addHelper", tempId: -1, name: "Gül", days: [1, 4], shiftId: FRUEH, ...body }], w);
  let p = (await add()).data.people.find((x) => x.name === "Gül");
  assert.equal(p.isHelper, true);
  assert.deepEqual(p.days.map((d) => d?.kind ?? null), [null, "shift", null, null, "shift", null]);
  // Kein automatischer langer Tag, von Hand aber möglich.
  assert.equal(longDay(p), -1);
  assert.equal(p.netMinutes, 900);
  const long = await setLong(p.id, 4, true);
  assert.equal(longDay(row(long.data, p.id)), 4);

  const nextWeek = { isoYear: 2099, isoWeek: 4 };
  const loadNext = async () => row((await call("GET", "/plan?isoYear=2099&isoWeek=4")).data, p.id);
  assert.equal(await loadNext(), undefined);
  // Gleicher Name (auch anders geschrieben) = dieselbe Aushilfe.
  await add({ name: "GÜL", days: [5], shiftId: null, start: "12:00", end: "17:00" }, nextWeek);
  assert.equal((await loadNext()).days[5].kind, "custom");

  const settings = (await call("GET", "/plan/settings")).data;
  assert.deepEqual(settings.helpers.map((h) => h.name), ["Gül"]);
  assert.ok(!settings.people.some((x) => x.id === p.id));

  await save([{ type: "clearHelper", personId: p.id }], nextWeek);
  assert.equal(await loadNext(), undefined);
  p = row((await call("GET", "/plan?isoYear=2099&isoWeek=3")).data, p.id);
  assert.equal(p.days[1].kind, "shift");

  assert.equal((await add({ name: "chef" })).status, 409);
  assert.equal((await add({ days: [] })).status, 400);
  assert.equal((await add({ days: [6] })).status, 400);
  assert.equal((await add({ shiftId: null })).status, 400);
  assert.equal((await save([{ type: "clearHelper", personId: settings.people[0].id }])).status, 400);
});

test("Vorschau rechnet den Entwurf durch, ohne etwas zu speichern", async () => {
  const id = await newPerson("Entwurf");
  const before = await load();
  const people = db.prepare("SELECT COUNT(*) AS n FROM plan_people").get().n;
  const changes = [
    { type: "weekShift", personId: id, shiftId: FRUEH },
    { type: "day", personId: id, date: day(5), kind: "roll" },
    { type: "addHelper", tempId: -7, name: "Neu", days: [0], shiftId: SPAET },
    { type: "day", personId: -7, date: day(1), kind: "shift", shiftId: FRUEH },
  ];
  const draft = (await preview(changes)).data;
  assert.equal(row(draft, id).netMinutes, 38 * 60);
  assert.deepEqual(row(draft, -7).days.map((d) => d?.shiftName ?? null), ["Spät", "Früh", null, null, null, null]);
  assert.deepEqual(await load(), before);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM plan_people").get().n, people);

  // Inzwischen kommt eine andere Person dazu: die Aushilfe bleibt trotzdem richtig zugeordnet.
  const other = await newPerson("Dazwischen");
  const saved = (await save(changes)).data;
  const helper = saved.people.find((p) => p.name === "Neu");
  assert.ok(helper.id > 0 && helper.days[1].shiftName === "Früh");
  assert.ok(row(saved, other).days.every((d) => d === null));
  assert.equal(row(saved, id).netMinutes, 38 * 60);
});

test("Speichern gilt ganz oder gar nicht", async () => {
  const id = await newPerson("Alles");
  const failed = await save([
    { type: "weekShift", personId: id, shiftId: FRUEH },
    { type: "day", personId: id, date: day(1), kind: "shift", shiftId: 999 },
  ]);
  assert.equal(failed.status, 404);
  assert.ok(row(await load(), id).days.every((d) => d === null));
  assert.equal((await save("x")).status, 400);
  assert.equal((await save([{ type: "constructor" }])).status, 400);

  await save([
    { type: "addHelper", tempId: -1, name: "Vertippt", days: [0], shiftId: FRUEH },
    { type: "clearHelper", personId: -1 },
  ]);
  assert.ok(!(await call("GET", "/plan/settings")).data.helpers.some((h) => h.name === "Vertippt"));
});

const kinds = (person) => person.days.map((d) => d?.kind ?? null);

test("Azubis haben feste Schultage, außer in Ferien und an Feiertagen", async () => {
  const created = await call("POST", "/plan/people", { name: "Azubi", isTrainee: true, schoolDays: [3, 1] });
  assert.equal(created.status, 201);
  const { id, schoolDays } = created.data.people.at(-1);
  assert.deepEqual(schoolDays, [1, 3]);
  const at = async (isoYear, isoWeek) => row(await load({ isoYear, isoWeek }), id);

  // Schule steht ohne Zutun im Plan, die Wochenschicht füllt nur die übrigen Tage.
  let p = await at(2099, 3);
  assert.equal(p.isTrainee, true);
  assert.deepEqual(kinds(p), [null, "school", null, "school", null, null]);
  p = row((await setWeek(id, FRUEH)).data, id);
  assert.deepEqual(kinds(p), ["shift", "school", "shift", "school", "shift", "shift"]);
  assert.equal(p.netMinutes, 3 * 450 + 480);

  // Osterferien 22.03.-03.04.2027 (KW 12); Himmelfahrt Do 06.05.2027 (KW 18).
  assert.deepEqual(kinds(await at(2027, 12)), [null, null, null, null, null, null]);
  p = row((await setWeek(id, FRUEH, { isoYear: 2027, isoWeek: 12 })).data, id);
  assert.equal(p.days[1].kind, "shift");
  assert.deepEqual(kinds(await at(2027, 18)), [null, "school", null, null, null, null]);

  // Einzelner Tag anders (beweglicher Ferientag) und zurück.
  p = row((await setDay(id, 1, "shift", { shiftId: FRUEH })).data, id);
  assert.equal(p.days[1].kind, "shift");
  p = row((await setDay(id, 1, "reset")).data, id);
  assert.equal(p.days[1].kind, "school");
  p = row((await setDay(id, 0, "school")).data, id);
  assert.equal(p.days[0].kind, "school");
  await setDay(id, 0, "reset");

  // Andere Schultage: bereits gefüllte Wochen ziehen nach.
  await call("PATCH", `/plan/people/${id}`, { name: "Azubi", isTrainee: true, schoolDays: [4] });
  assert.deepEqual(kinds(await at(2099, 3)), ["shift", "shift", "shift", "shift", "school", "shift"]);
  await call("PATCH", `/plan/people/${id}`, { name: "Azubi", isTrainee: false, schoolDays: [4] });
  assert.deepEqual(kinds(await at(2099, 3)), ["shift", "shift", "shift", "shift", "shift", "shift"]);
  assert.equal((await call("POST", "/plan/people", { name: "X", isTrainee: true, schoolDays: [6] })).status, 400);
});

test("geänderte Schultage lassen vergangene Wochen unverändert", async () => {
  const { data } = await call("POST", "/plan/people", { name: "Früher", isTrainee: true, schoolDays: [1] });
  const { id } = data.people.at(-1);
  db.prepare("UPDATE plan_people SET school_since = '2026-11-02' WHERE id = ?").run(id);
  const past = { isoYear: 2026, isoWeek: 46 };
  await call("PATCH", `/plan/people/${id}`, { name: "Früher", isTrainee: true, schoolDays: [2] });
  assert.deepEqual(kinds(row(await load(past), id)), [null, "school", null, null, null, null]);
  await call("DELETE", `/plan/people/${id}`);
  assert.deepEqual(kinds(row(await load(past), id)), [null, "school", null, null, null, null]);
  assert.equal(row(await load(), id), undefined);
});

test("Heiligabend und Silvester gehen für alle Schichten von 09:30 bis 14:30", async () => {
  const id = await newPerson("Silvester");
  // KW 53/2026: Do 31.12., Fr 01.01. Feiertag.
  const newYear = { isoYear: 2026, isoWeek: 53 };
  let p = row((await setWeek(id, SPAET, newYear)).data, id);
  p = row((await save([{ type: "day", personId: id, date: "2026-12-28", kind: "roll" }], newYear)).data, id);
  assert.deepEqual(kinds(p), ["roll", "shift", "shift", "shift", null, "shift"]);
  assert.deepEqual([p.days[3].shiftName, p.days[3].start, p.days[3].end], ["Spät", "09:30", "14:30"]);
  assert.equal(longDay(p), 5);
  assert.equal(p.netMinutes, 38 * 60);
  // KW 52/2099: Do 24.12., danach Feiertage - der lange Tag rückt auf Mittwoch.
  p = row((await setWeek(id, FRUEH, { isoYear: 2099, isoWeek: 52 })).data, id);
  assert.equal(p.days[3].end, "14:30");
  assert.equal(longDay(p), 2);
});

test("Feiertag, Urlaub, Abwesenheit und Heiligabend/Silvester zählen wie ein normaler Arbeitstag", async () => {
  const id = await newPerson("Stunden");
  const newYear = { isoYear: 2026, isoWeek: 53 };
  const on = (date, kind, extra) => ({ type: "day", personId: id, date, kind, ...extra });
  const hours = async (changes, w) => row((await save(changes, w)).data, id).netMinutes / 60;
  // Ungeplante Woche mit Feiertag: nichts anrechnen.
  assert.equal(row(await load(newYear), id).netMinutes, 0);
  // Tage einzeln eingetragen, Silvester als eigene Uhrzeit.
  const days = [
    on("2026-12-28", "roll"),
    on("2026-12-29", "shift", { shiftId: FRUEH }),
    on("2026-12-30", "shift", { shiftId: FRUEH }),
    on("2026-12-31", "custom", { start: "09:30", end: "14:30" }),
    on("2027-01-02", "shift", { shiftId: FRUEH }),
  ];
  assert.equal(await hours(days, newYear), 38);

  // Urlaub Mo-Mi, danach Arbeit bis Freitag (lang), Samstag Rolltag.
  await save([{ type: "weekShift", personId: id, shiftId: FRUEH }, on(day(5), "roll")]);
  const vacation = (start, end) => ({ type: "vacation", personId: id, date: start, start, end });
  assert.equal(await hours([vacation(day(0), day(2))]), 38);
  // Ganze Woche Urlaub: 38 Stunden, mit und ohne Samstag.
  assert.equal(await hours([vacation(day(0), day(4))]), 38);
  assert.equal(await hours([vacation(day(0), day(5))]), 38);
  // Abwesend zählt ebenso, auch eine ganze Woche lang. Aushilfen nur mit tatsächlicher Zeit.
  assert.equal(await hours([{ type: "removeVacation", personId: id, date: day(0) }, on(day(0), "absent")]), 38);
  assert.equal(await hours([0, 1, 2, 3, 4].map((i) => on(day(i), "absent"))), 38);
  const helper = { type: "addHelper", tempId: -1, name: "Silvesterhilfe", days: [3], shiftId: FRUEH };
  const { people } = (await save([helper], newYear)).data;
  assert.equal(people.find((p) => p.name === "Silvesterhilfe").netMinutes, 270);
});

test("Urlaub von-bis liegt über dem Plan und lässt sich teilen, ändern und löschen", async () => {
  const id = await newPerson("Urlauber");
  await setWeek(id, FRUEH);
  await setDay(id, 5, "roll");
  const vacations = async () =>
    (await call("GET", "/plan/settings")).data.people.find((p) => p.id === id).vacations.map((v) => [v.start, v.end]);

  // Mi 14.01. bis So 25.01.: der Sonntag am Rand entfällt.
  const added = await call("POST", `/plan/people/${id}/vacations`, { start: day(2), end: "2099-01-25" });
  assert.equal(added.status, 201);
  assert.deepEqual(await vacations(), [[day(2), "2099-01-24"]]);
  let p = row(await load(), id);
  assert.deepEqual(kinds(p), ["shift", "shift", "vacation", "vacation", "vacation", "vacation"]);
  assert.equal(longDay(p), 1);
  assert.equal(p.netMinutes, 38 * 60);
  assert.equal(p.missingRollDay, false);
  assert.ok(row(await load({ isoYear: 2099, isoWeek: 4 }), id).days.every((d) => d.kind === "vacation"));

  // Ein Tag mittendrin doch da: der Urlaub wird geteilt.
  p = row((await setDay(id, 3, "shift", { shiftId: SPAET })).data, id);
  assert.deepEqual(kinds(p), ["shift", "shift", "vacation", "shift", "vacation", "vacation"]);
  assert.deepEqual(await vacations(), [[day(2), day(2)], [day(4), "2099-01-24"]]);

  // Zeitraum über den Entwurf ändern (ersetzen), überlappende verschmelzen.
  const change = { type: "vacation", personId: id, date: day(4) };
  await preview([{ ...change, start: day(0), end: day(5) }]);
  assert.equal((await vacations()).length, 2);
  await save([{ ...change, start: day(4), end: day(4) }]);
  assert.deepEqual(await vacations(), [[day(2), day(2)], [day(4), day(4)]]);
  await save([{ ...change, date: day(0), start: day(0), end: day(4) }]);
  assert.deepEqual(await vacations(), [[day(0), day(4)]]);

  // Löschen bringt den Plan darunter zurück.
  p = row((await save([{ type: "removeVacation", personId: id, date: day(1) }])).data, id);
  assert.deepEqual(p.days.map((d) => d.shiftName ?? d.kind), ["Früh", "Früh", "Früh", "Spät", "Früh", "roll"]);
  assert.equal((await save([{ type: "removeVacation", personId: id, date: day(1) }])).status, 404);

  const list = (await call("POST", `/plan/people/${id}/vacations`, { start: day(0), end: day(1) })).data;
  const vacationId = list.people.find((x) => x.id === id).vacations[0].id;
  assert.equal((await call("DELETE", `/plan/people/${id}/vacations/${vacationId}`)).status, 200);
  assert.deepEqual(await vacations(), []);
  assert.equal((await call("POST", `/plan/people/${id}/vacations`, { start: day(1), end: day(0) })).status, 400);
  assert.equal((await call("POST", `/plan/people/${id}/vacations`, { start: "2099-01-01", end: "2101-01-01" })).status, 400);

  // Aus dem Plan genommen: kommender Urlaub entfällt.
  await call("POST", `/plan/people/${id}/vacations`, { start: day(0), end: day(1) });
  await call("DELETE", `/plan/people/${id}`);
  assert.equal(row(await load(), id), undefined);
  assert.deepEqual(db.pragma("foreign_key_check"), []);
});

test("Reihenfolge und ungültige Eingaben", async () => {
  const ids = (await call("GET", "/plan/settings")).data.people.map((p) => p.id).reverse();
  assert.deepEqual((await call("PUT", "/plan/people/order", { ids })).data.people.map((p) => p.id), ids);
  assert.equal((await call("PUT", "/plan/people/order", { ids: ids.slice(1) })).status, 409);
  assert.equal((await call("GET", "/plan?isoYear=2027&isoWeek=53")).status, 400);
  assert.equal((await call("GET", "/plan?isoYear=2026&isoWeek=53")).status, 200);
  const personId = ids[0];
  for (const body of [
    { date: "2099-01-18", kind: "roll" }, { date: "2099-01-19", kind: "roll" }, { date: "2099-02-30", kind: "roll" }, { date: day(0), kind: "krank" },
    { date: day(0), kind: "custom", start: "17:00", end: "12:00" }, { date: day(0), kind: "custom", start: "25:00", end: "26:00" },
  ])
    assert.equal((await save([{ type: "day", personId, ...body }])).status, 400, JSON.stringify(body));
  assert.equal((await call("POST", "/plan/shifts", { name: "früh", start: "09:00", end: "10:00", colorHue: 70 })).status, 409);
  assert.equal((await call("POST", "/plan/shifts", { name: "X", start: "09:00", end: "10:00", longStart: "08:00", colorHue: 70 })).status, 400);
  assert.equal((await call("POST", "/plan/shifts", { name: "X", start: "09:00", end: "10:00", colorHue: 70, minStaff: -1 })).status, 400);
});
