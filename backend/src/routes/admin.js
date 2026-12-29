const express = require("express");
const bcrypt = require("bcryptjs");
const db = require("../db");
const { requireAuth, requireAdmin } = require("../auth");
const { isoWeekOf } = require("../isoWeek");
const { buildWeekBreakdown, getProductTarget } = require("../weekLogic");
const { loadActiveProductIndex, findEnterableProduct, setQuantity } = require("../entryLogic");
const { emitWeekChanged, emitWeekChangedForDate, emitAllWeeksChanged, emitPlanChanged } = require("../liveEvents");

const router = express.Router();
router.use(requireAuth, requireAdmin);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Erzeugt aus einem Produktnamen einen technischen, eindeutigen "key" (z.B. für
// "Magenta Eins" -> "magenta_eins") - der Admin muss sich beim Anlegen eines Produkts
// nicht mehr selbst um diesen internen Bezeichner kümmern.
function slugify(name) {
  const base =
    String(name)
      .toLowerCase()
      .replace(/ä/g, "ae")
      .replace(/ö/g, "oe")
      .replace(/ü/g, "ue")
      .replace(/ß/g, "ss")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") || "produkt";
  let key = base;
  let n = 2;
  while (db.prepare("SELECT 1 FROM products WHERE key = ?").get(key)) {
    key = `${base}_${n}`;
    n += 1;
  }
  return key;
}

// ---------- Benutzerverwaltung ----------
router.get("/users", (req, res) => {
  const users = db
    .prepare(
      "SELECT id, username, display_name, role, active, pending_approval, created_at FROM users ORDER BY pending_approval DESC, role DESC, display_name"
    )
    .all();
  res.json(users);
});

// Selbstregistrierung freischalten (siehe POST /api/auth/register)
router.post("/users/:id/approve", (req, res) => {
  const id = Number(req.params.id);
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
  if (!user) return res.status(404).json({ error: "Benutzer nicht gefunden." });
  db.prepare("UPDATE users SET active = 1, pending_approval = 0 WHERE id = ?").run(id);
  res.json({ ok: true });
});

// Benutzer endgültig löschen (auch offene Registrierungsanfragen ablehnen läuft über
// diesen Endpunkt). Der Zugang (Login-Konto) wird entfernt - bereits erfasste Absätze
// bleiben aber erhalten und zählen weiterhin in Team-/Wochensummen mit (sonst würde sich
// die Historie rückwirkend ändern, nur weil jemand das Unternehmen verlassen hat). Da
// SQLite kein nachträgliches "ON DELETE SET NULL" kennt, wird die Fremdschlüssel-Prüfung
// für genau diesen einen (synchronen) Löschvorgang kurz ausgesetzt.
router.delete("/users/:id", (req, res) => {
  const id = Number(req.params.id);
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
  if (!user) return res.status(404).json({ error: "Benutzer nicht gefunden." });

  if (req.user.sub === id) {
    return res.status(400).json({ error: "Du kannst dein eigenes Konto nicht löschen, während du angemeldet bist." });
  }
  if (user.role === "admin" && user.active) {
    const adminCount = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active = 1").get().n;
    if (adminCount <= 1) {
      return res.status(400).json({ error: "Es muss mindestens ein aktives Admin-Konto bestehen bleiben." });
    }
  }

  db.pragma("foreign_keys = OFF");
  try {
    db.prepare("UPDATE week_customers SET updated_by = NULL WHERE updated_by = ?").run(id);
    db.prepare(
      "UPDATE app_aktivierung_quarter SET updated_by = NULL WHERE updated_by = ?"
    ).run(id);
    // Die Person bleibt im Wochenplan, nur die Verknüpfung zum Konto entfällt.
    db.prepare("UPDATE plan_people SET user_id = NULL WHERE user_id = ?").run(id);
    db.prepare("DELETE FROM users WHERE id = ?").run(id);
  } finally {
    db.pragma("foreign_keys = ON");
  }
  emitPlanChanged();
  res.json({ ok: true });
});

router.post("/users", (req, res) => {
  const { username, displayName, password, role } = req.body || {};
  if (!username || !displayName || !password || !["admin", "employee"].includes(role))
    return res.status(400).json({ error: "username, displayName, password und role ('admin'|'employee') erforderlich." });
  if (String(password).length < 4) return res.status(400).json({ error: "Passwort muss mindestens 4 Zeichen haben." });

  const exists = db.prepare("SELECT id FROM users WHERE username = ?").get(String(username).trim());
  if (exists) return res.status(409).json({ error: "Benutzername existiert bereits." });

  const hash = bcrypt.hashSync(password, 10);
  const info = db
    .prepare("INSERT INTO users (username, password_hash, display_name, role, active) VALUES (?, ?, ?, ?, 1)")
    .run(String(username).trim(), hash, displayName, role);
  res.status(201).json({ id: info.lastInsertRowid });
});

router.patch("/users/:id", (req, res) => {
  const id = Number(req.params.id);
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
  if (!user) return res.status(404).json({ error: "Benutzer nicht gefunden." });

  const { displayName, role, active } = req.body || {};
  if (role && !["admin", "employee"].includes(role)) return res.status(400).json({ error: "Ungültige Rolle." });
  if (role === "employee" && user.role === "admin") {
    const adminCount = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active = 1").get().n;
    if (adminCount <= 1) return res.status(400).json({ error: "Es muss mindestens ein Admin-Konto bestehen bleiben." });
  }
  if (active === 0 && user.role === "admin") {
    const adminCount = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND active = 1").get().n;
    if (adminCount <= 1) return res.status(400).json({ error: "Es muss mindestens ein aktives Admin-Konto bestehen bleiben." });
  }

  db.prepare(
    `UPDATE users SET
       display_name = COALESCE(?, display_name),
       role = COALESCE(?, role),
       active = COALESCE(?, active),
       pending_approval = CASE WHEN ? = 1 THEN 0 ELSE pending_approval END
     WHERE id = ?`
  ).run(displayName ?? null, role ?? null, active === undefined ? null : active, active === 1 ? 1 : 0, id);
  res.json({ ok: true });
});

router.post("/users/:id/reset-password", (req, res) => {
  const id = Number(req.params.id);
  const { newPassword } = req.body || {};
  if (!newPassword || String(newPassword).length < 4)
    return res.status(400).json({ error: "Neues Passwort muss mindestens 4 Zeichen haben." });
  const user = db.prepare("SELECT id FROM users WHERE id = ?").get(id);
  if (!user) return res.status(404).json({ error: "Benutzer nicht gefunden." });

  const hash = bcrypt.hashSync(newPassword, 10);
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hash, id);
  res.json({ ok: true });
});

// ---------- Kategorien ----------
// Bewusst einfach gehalten: eine Kategorie ist im Kern nur ein Name, der als group_name
// bei Produkten wiederverwendet wird - dadurch muss an keiner der bestehenden Stellen
// (Absätze, Aufschlüsselung, Wochenmonitoring gruppieren weiterhin nach product.group_name
// als Text) etwas geändert werden.
router.get("/categories", (req, res) => {
  res.json(db.prepare("SELECT id, name, sort_order AS sortOrder FROM categories ORDER BY sort_order").all());
});

router.post("/categories", (req, res) => {
  const { name } = req.body || {};
  const trimmed = String(name || "").trim();
  if (!trimmed) return res.status(400).json({ error: "Name erforderlich." });
  const maxSort = db.prepare("SELECT COALESCE(MAX(sort_order),0) AS n FROM categories").get().n;
  try {
    const info = db.prepare("INSERT INTO categories (name, sort_order) VALUES (?, ?)").run(trimmed, maxSort + 1);
    res.status(201).json({ id: info.lastInsertRowid });
  } catch (e) {
    res.status(409).json({ error: "Diese Kategorie existiert bereits." });
  }
});

// Umbenennen zieht automatisch alle Produkte mit - group_name bleibt so überall im Sync,
// ohne dass an anderer Stelle im Code etwas von "categories" wissen muss.
router.patch("/categories/:id", (req, res) => {
  const id = Number(req.params.id);
  const category = db.prepare("SELECT * FROM categories WHERE id = ?").get(id);
  if (!category) return res.status(404).json({ error: "Kategorie nicht gefunden." });
  const trimmed = String((req.body || {}).name || "").trim();
  if (!trimmed) return res.status(400).json({ error: "Name erforderlich." });

  const clash = db.prepare("SELECT id FROM categories WHERE name = ? AND id != ?").get(trimmed, id);
  if (clash) return res.status(409).json({ error: "Diese Kategorie existiert bereits." });

  const tx = db.transaction(() => {
    db.prepare("UPDATE products SET group_name = ? WHERE group_name = ?").run(trimmed, category.name);
    db.prepare("UPDATE categories SET name = ? WHERE id = ?").run(trimmed, id);
  });
  tx();
  res.json({ ok: true });
  emitAllWeeksChanged();
});

// Nur leere Kategorien lassen sich löschen - so kann kein Produkt (und damit keine
// erfasste Historie) versehentlich "herrenlos" werden.
router.delete("/categories/:id", (req, res) => {
  const id = Number(req.params.id);
  const category = db.prepare("SELECT * FROM categories WHERE id = ?").get(id);
  if (!category) return res.status(404).json({ error: "Kategorie nicht gefunden." });

  const productCount = db.prepare("SELECT COUNT(*) AS n FROM products WHERE group_name = ?").get(category.name).n;
  if (productCount > 0) {
    return res.status(409).json({
      error: `Kategorie enthält noch ${productCount} Produkt(e) - erst verschieben oder löschen, bevor die Kategorie selbst gelöscht werden kann.`,
    });
  }
  db.prepare("DELETE FROM categories WHERE id = ?").run(id);
  res.json({ ok: true });
});

// ---------- Produkte ----------
router.get("/products", (req, res) => {
  res.json(db.prepare("SELECT * FROM products ORDER BY sort_order").all());
});

router.post("/products", (req, res) => {
  const { name, groupName, weeklyTargetDefault, customerRateGoalDefault } = req.body || {};
  const trimmedName = String(name || "").trim();
  if (!trimmedName) return res.status(400).json({ error: "name erforderlich." });
  const key = slugify(trimmedName);
  const group = groupName || "";
  const insertAt = nextSortOrderForGroup(group);

  const info = db
    .prepare(
      `INSERT INTO products (key, name, group_name, sort_order, weekly_target_default, customer_rate_goal_default, active)
       VALUES (?, ?, ?, ?, ?, ?, 1)`
    )
    .run(key, trimmedName, group, insertAt, weeklyTargetDefault || 0, customerRateGoalDefault || 0);
  res.status(201).json({ id: info.lastInsertRowid, key });
  emitAllWeeksChanged();
});

// "Meine Woche", "Aufschlüsselung" und "Wochenmonitoring" gruppieren Produkte NICHT über
// eine eigene Kategorie-Abfrage, sondern rein anhand der flachen sort_order-Reihenfolge
// (ein Gruppen-Header erscheint, sobald sich group_name im sortierten Array ändert). Das
// setzt voraus, dass alle Produkte derselben Kategorie im sort_order-Wertebereich
// ZUSAMMENHÄNGEND liegen. Ein einfaches "ans Ende anhängen" (alter Code: MAX(sort_order)+1
// über ALLE Produkte) würde das für jede neu angelegte Kategorie-Zeile zerreißen - das neue
// Produkt landet zwar in der richtigen Kategorie-Gruppe im Admin-Panel (dort wird explizit
// nach Kategorie gefiltert), aber in den anderen Ansichten als eigener Block ganz unten.
// Deshalb hier gezielt HINTER die letzten Produkte derselben Kategorie einsortieren (bzw.
// bei einer noch leeren Kategorie vor den Block der nächsten, in Kategorie-Reihenfolge
// nachfolgenden Kategorie) und alles Nachfolgende um 1 nach hinten schieben.
function nextSortOrderForGroup(group) {
  const lastInGroup = db.prepare("SELECT MAX(sort_order) AS n FROM products WHERE group_name = ?").get(group).n;
  let insertAt;
  if (lastInGroup != null) {
    insertAt = lastInGroup + 1;
  } else {
    const category = db.prepare("SELECT sort_order FROM categories WHERE name = ?").get(group);
    let nextBlockStart = null;
    if (category) {
      const laterCategories = db
        .prepare("SELECT name FROM categories WHERE sort_order > ? ORDER BY sort_order")
        .all(category.sort_order);
      for (const c of laterCategories) {
        const firstSort = db.prepare("SELECT MIN(sort_order) AS n FROM products WHERE group_name = ?").get(c.name).n;
        if (firstSort != null) {
          nextBlockStart = firstSort;
          break;
        }
      }
    }
    const maxSort = db.prepare("SELECT COALESCE(MAX(sort_order),0) AS n FROM products").get().n;
    insertAt = nextBlockStart != null ? nextBlockStart : maxSort + 1;
  }
  db.prepare("UPDATE products SET sort_order = sort_order + 1 WHERE sort_order >= ?").run(insertAt);
  return insertAt;
}

router.patch("/products/:id", (req, res) => {
  const id = Number(req.params.id);
  const product = db.prepare("SELECT * FROM products WHERE id = ?").get(id);
  if (!product) return res.status(404).json({ error: "Produkt nicht gefunden." });
  const { name, groupName, sortOrder, active } = req.body || {};
  db.prepare(
    "UPDATE products SET name = COALESCE(?, name), group_name = COALESCE(?, group_name), sort_order = COALESCE(?, sort_order), active = COALESCE(?, active) WHERE id = ?"
  ).run(name ?? null, groupName ?? null, sortOrder ?? null, active === undefined ? null : active, id);
  res.json({ ok: true });
  emitAllWeeksChanged();
});

// Löscht ein Produkt endgültig, WENN das ohne Datenverlust möglich ist (keine erfassten
// Absätze in der Historie, keine anderen Produkte rechnen es als Bestandteil mit - z.B.
// "Postpaid" rechnet "Erstkarte PK" automatisch mit ein). Gibt es bereits Historie dazu,
// wird stattdessen nur deaktiviert (wie beim Löschen eines Mitarbeiters) - die bisherigen
// Absätze bleiben so unverändert in alle Team-/Wochensummen eingerechnet.
router.delete("/products/:id", (req, res) => {
  const id = Number(req.params.id);
  const product = db.prepare("SELECT * FROM products WHERE id = ?").get(id);
  if (!product) return res.status(404).json({ error: "Produkt nicht gefunden." });

  const others = db.prepare("SELECT name, computed_from_keys FROM products WHERE id != ?").all(id);
  const dependents = others.filter((p) => {
    if (!p.computed_from_keys) return false;
    try {
      return JSON.parse(p.computed_from_keys).includes(product.key);
    } catch {
      return false;
    }
  });
  if (dependents.length > 0) {
    return res.status(409).json({
      error: `Kann nicht gelöscht werden - "${dependents.map((d) => d.name).join(", ")}" rechnet dieses Produkt automatisch mit ein. Stattdessen deaktivieren.`,
    });
  }

  const entryCount = db.prepare("SELECT COUNT(*) AS n FROM entries WHERE product_id = ?").get(id).n;
  if (entryCount > 0) {
    db.prepare("UPDATE products SET active = 0 WHERE id = ?").run(id);
    res.json({ ok: true, deactivatedInstead: true });
    emitAllWeeksChanged();
    return;
  }

  db.pragma("foreign_keys = OFF");
  try {
    db.prepare("DELETE FROM weekly_targets WHERE product_id = ?").run(id);
    db.prepare("DELETE FROM products WHERE id = ?").run(id);
  } finally {
    db.pragma("foreign_keys = ON");
  }
  res.json({ ok: true, deactivatedInstead: false });
  emitAllWeeksChanged();
});

// ---------- Wochenziele ----------
// Ein Wochenziel gilt für ALLE Kalenderwochen gleichzeitig (kein Verlauf pro Woche
// mehr) - direkt auf der Produktzeile gepflegt (weekly_target_default /
// customer_rate_goal_default). Eine Änderung wirkt sich sofort auf jede Woche aus.
router.get("/week/targets", (req, res) => {
  const products = db.prepare("SELECT * FROM products WHERE active = 1 ORDER BY sort_order").all();
  const targets = products.map((p) => {
    const t = getProductTarget(p);
    return {
      productId: p.id,
      name: p.name,
      groupName: p.group_name,
      isComputed: !!p.computed_from_keys,
      targetQty: t.target_qty,
      customerRateGoal: t.customer_rate_goal,
    };
  });
  res.json({ targets });
});

router.put("/week/targets", (req, res) => {
  const { productId, targetQty, customerRateGoal } = req.body || {};
  if (!productId || typeof targetQty !== "number" || typeof customerRateGoal !== "number")
    return res.status(400).json({ error: "productId, targetQty, customerRateGoal erforderlich." });

  const product = db.prepare("SELECT * FROM products WHERE id = ?").get(productId);
  if (!product) return res.status(404).json({ error: "Produkt nicht gefunden." });

  db.prepare("UPDATE products SET weekly_target_default = ?, customer_rate_goal_default = ? WHERE id = ?").run(
    Math.max(0, Math.round(targetQty)),
    customerRateGoal,
    productId
  );
  res.json({ ok: true });
  emitAllWeeksChanged();
});

// ---------- Kunden in KW ----------
router.get("/week/customers", (req, res) => {
  const current = isoWeekOf();
  const isoYear = Number(req.query.isoYear) || current.isoYear;
  const isoWeek = Number(req.query.isoWeek) || current.isoWeek;
  const row = db.prepare("SELECT * FROM week_customers WHERE iso_year = ? AND iso_week = ?").get(isoYear, isoWeek);
  res.json({ isoYear, isoWeek, customerCount: row?.customer_count ?? 0 });
});

router.put("/week/customers", (req, res) => {
  const { isoYear, isoWeek, customerCount } = req.body || {};
  if (!isoYear || !isoWeek || typeof customerCount !== "number")
    return res.status(400).json({ error: "isoYear, isoWeek, customerCount erforderlich." });
  db.prepare(
    `INSERT INTO week_customers (iso_year, iso_week, customer_count, updated_by, updated_at)
     VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(iso_year, iso_week) DO UPDATE SET customer_count = excluded.customer_count, updated_by = excluded.updated_by, updated_at = excluded.updated_at`
  ).run(isoYear, isoWeek, Math.max(0, Math.round(customerCount)), req.user.sub);
  res.json({ ok: true });
  emitWeekChanged(isoYear, isoWeek);
});

// ---------- Aufschlüsselung je Mitarbeiter ----------
router.get("/week/breakdown", (req, res) => {
  const current = isoWeekOf();
  const isoYear = Number(req.query.isoYear) || current.isoYear;
  const isoWeek = Number(req.query.isoWeek) || current.isoWeek;
  res.json(buildWeekBreakdown(isoYear, isoWeek));
});

// Admin-Korrektur eines einzelnen Absatzes eines Mitarbeiters an einem Tag (z.B. wenn
// ein Vertrag storniert wurde und der Absatz wieder abgezogen werden muss). Nutzt dieselbe
// Logik wie die eigene Eingabe: der übergebene Wert ist bei "berechneten" Produkten wie
// Postpaid die gewünschte ANZEIGE-Summe (eigene Einträge + Komponenten).
router.put("/entries", (req, res) => {
  const { userId, productId, date, quantity } = req.body || {};
  if (!userId || !productId || !DATE_RE.test(date) || typeof quantity !== "number")
    return res.status(400).json({ error: "userId, productId, date (YYYY-MM-DD) und quantity erforderlich." });

  const user = db.prepare("SELECT id FROM users WHERE id = ?").get(userId);
  if (!user) return res.status(404).json({ error: "Benutzer nicht gefunden." });

  const product = findEnterableProduct(productId);
  if (!product) return res.status(404).json({ error: "Produkt nicht gefunden." });

  const byKey = loadActiveProductIndex();
  const changed = setQuantity(userId, product, byKey, date, quantity);
  res.json({ date, changed });
  emitWeekChangedForDate(date);
});

// ---------- Einstellungen: Provisionierungs-Bild ----------
// Wird als Bild-Datei hochgeladen (kein JSON) - Admin lädt es unter "Admin" >
// "Einstellungen" hoch, angezeigt wird es für alle eingeloggten Nutzer über
// GET /api/provisionierung (siehe routes/provisionierung.js).
const PROVISIONIERUNG_ALLOWED_MIME = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const PROVISIONIERUNG_MAX_BYTES = 8 * 1024 * 1024; // 8 MB

// Der vom Browser gesendete Content-Type ist nur eine Behauptung (z.B. eine in .png
// umbenannte .txt-Datei) - deshalb zusaetzlich anhand der ersten Bytes selbst pruefen,
// was tatsaechlich ankam, statt dem Header blind zu vertrauen. Geliefert wird danach der
// ECHTE, erkannte Mime-Typ (nicht der behauptete) fuer Speicherung und Auslieferung.
function detectImageMime(buf) {
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  )
    return "image/png";
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP")
    return "image/webp";
  if (buf.length >= 6 && ["GIF87a", "GIF89a"].includes(buf.toString("ascii", 0, 6))) return "image/gif";
  return null;
}

router.put(
  "/provisionierung",
  express.raw({
    type: (req) => PROVISIONIERUNG_ALLOWED_MIME.has(req.headers["content-type"]),
    limit: PROVISIONIERUNG_MAX_BYTES,
  }),
  (req, res) => {
    const mime = req.headers["content-type"];
    if (!PROVISIONIERUNG_ALLOWED_MIME.has(mime))
      return res.status(400).json({ error: "Nur PNG, JPEG, WEBP oder GIF erlaubt." });
    if (!Buffer.isBuffer(req.body) || req.body.length === 0)
      return res.status(400).json({ error: "Kein Bild empfangen." });

    const detectedMime = detectImageMime(req.body);
    if (!detectedMime)
      return res
        .status(400)
        .json({ error: "Die Datei ist kein gültiges Bild (PNG, JPEG, WEBP oder GIF)." });

    db.prepare(
      `INSERT INTO provisionierung_image (id, mime, data, updated_at) VALUES (1, ?, ?, datetime('now'))
       ON CONFLICT(id) DO UPDATE SET mime = excluded.mime, data = excluded.data, updated_at = excluded.updated_at`
    ).run(detectedMime, req.body);
    res.json({ ok: true });
  }
);

module.exports = router;
