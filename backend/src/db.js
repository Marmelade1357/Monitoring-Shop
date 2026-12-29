const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const Database = require("better-sqlite3");
const bcrypt = require("bcryptjs");
const { SEED_PRODUCTS, COMPUTED_PRODUCTS, REMOVED_PRODUCT_KEYS } = require("./seedData");

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "data");
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new Database(path.join(DATA_DIR, "monitoring.sqlite"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','employee')),
  active INTEGER NOT NULL DEFAULT 1,
  pending_approval INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  group_name TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  weekly_target_default INTEGER NOT NULL DEFAULT 0,
  customer_rate_goal_default REAL NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  computed_from_keys TEXT
);

CREATE TABLE IF NOT EXISTS weekly_targets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id),
  iso_year INTEGER NOT NULL,
  iso_week INTEGER NOT NULL,
  target_qty INTEGER NOT NULL DEFAULT 0,
  customer_rate_goal REAL NOT NULL DEFAULT 0,
  UNIQUE(product_id, iso_year, iso_week)
);

CREATE TABLE IF NOT EXISTS week_customers (
  iso_year INTEGER NOT NULL,
  iso_week INTEGER NOT NULL,
  customer_count INTEGER NOT NULL DEFAULT 0,
  updated_by INTEGER REFERENCES users(id),
  updated_at TEXT,
  PRIMARY KEY (iso_year, iso_week)
);

CREATE TABLE IF NOT EXISTS entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  entry_date TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, product_id, entry_date)
);

CREATE INDEX IF NOT EXISTS idx_entries_date ON entries(entry_date);
CREATE INDEX IF NOT EXISTS idx_entries_user ON entries(user_id);

CREATE TABLE IF NOT EXISTS _migrations (
  name TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS provisionierung_image (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  mime TEXT NOT NULL,
  data BLOB NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

-- Chat: recipient_id NULL = Team-Kanal (alle sehen die Nachricht), sonst private
-- Direktnachricht zwischen sender_id und recipient_id (Reihenfolge der beiden ist dabei
-- egal - beim Lesen wird immer nach beiden Richtungen gefiltert, siehe routes/chat.js).
CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_id INTEGER NOT NULL REFERENCES users(id),
  recipient_id INTEGER REFERENCES users(id),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_team ON chat_messages(recipient_id, created_at);
CREATE INDEX IF NOT EXISTS idx_chat_messages_sender ON chat_messages(sender_id, created_at);

-- Stable send receipts survive message deletion so retrying a lost acknowledgement
-- never recreates a message. Old clients may continue sending without a request ID.
CREATE TABLE IF NOT EXISTS chat_send_receipts (
  sender_id INTEGER NOT NULL REFERENCES users(id),
  client_message_id TEXT NOT NULL,
  message_id INTEGER NOT NULL,
  PRIMARY KEY (sender_id, client_message_id),
  UNIQUE(message_id)
);

-- Merkt sich pro User und Konversation (Team-Kanal = peer_id 0, sonst die andere
-- User-ID) die zuletzt gelesene Nachricht - daraus lässt sich das Ungelesen-Abzeichen
-- serverseitig berechnen (funktioniert dadurch geräteübergreifend, nicht nur lokal im
-- Browser). peer_id bewusst NOT NULL mit Sentinel-Wert 0 statt NULL: SQLite behandelt
-- NULL in UNIQUE/PRIMARY-KEY-Spalten als "immer verschieden", ein NULL-Wert würde die
-- Eindeutigkeit pro User+Team-Kanal also nicht garantieren.
CREATE TABLE IF NOT EXISTS chat_reads (
  user_id INTEGER NOT NULL REFERENCES users(id),
  peer_id INTEGER NOT NULL DEFAULT 0,
  last_read_message_id INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, peer_id)
);

-- Wochenplan. Schichten und Personen werden nie hart gelöscht (active = 0), damit
-- vergangene Wochen vollständig bleiben. Personen sind bewusst von den Login-Konten
-- getrennt, damit auch Aushilfen ohne Konto eingeplant werden können.
CREATE TABLE IF NOT EXISTS shifts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  long_start TEXT,
  long_end TEXT,
  color_hue INTEGER NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS plan_people (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  user_id INTEGER UNIQUE REFERENCES users(id),
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);

-- long_day: NULL = automatisch (letzter Arbeitstag), -1 = keiner, 0-5 = Mo-Sa von Hand.
CREATE TABLE IF NOT EXISTS plan_weeks (
  person_id INTEGER NOT NULL REFERENCES plan_people(id),
  iso_year INTEGER NOT NULL,
  iso_week INTEGER NOT NULL,
  base_shift_id INTEGER REFERENCES shifts(id),
  long_day INTEGER,
  PRIMARY KEY (person_id, iso_year, iso_week)
);

-- Schichtdaten als Kopie je Eintrag, siehe planLogic.js.
CREATE TABLE IF NOT EXISTS plan_entries (
  person_id INTEGER NOT NULL REFERENCES plan_people(id),
  entry_date TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('shift','custom','roll','vacation','absent')),
  shift_id INTEGER REFERENCES shifts(id),
  shift_name TEXT,
  color_hue INTEGER,
  start_time TEXT,
  end_time TEXT,
  long_start TEXT,
  long_end TEXT,
  PRIMARY KEY (person_id, entry_date)
);

CREATE INDEX IF NOT EXISTS idx_plan_entries_date ON plan_entries(entry_date);
`);

// Kleines Migrations-System: jede benannte Migration läuft genau einmal, auch über
// Docker-Updates hinweg (bestehende Datenbank/Daten bleiben dabei erhalten).
function migrate(name, fn) {
  const already = db.prepare("SELECT 1 FROM _migrations WHERE name = ?").get(name);
  if (already) return;
  fn();
  db.prepare("INSERT INTO _migrations (name) VALUES (?)").run(name);
}

// --- Produkte einmalig aus der Excel-Vorlage seeden (nur beim allerersten Start) ---
const productCount = db.prepare("SELECT COUNT(*) AS n FROM products").get().n;
if (productCount === 0) {
  const insert = db.prepare(`
    INSERT INTO products (key, name, group_name, sort_order, weekly_target_default, customer_rate_goal_default, active)
    VALUES (@key, @name, @groupName, @sortOrder, @weeklyTargetDefault, @customerRateGoalDefault, 1)
  `);
  const tx = db.transaction((rows) => rows.forEach((r) => insert.run(r)));
  tx(SEED_PRODUCTS);
}

// --- Migrationen: bringen auch eine bereits laufende Installation auf den aktuellen Stand ---

migrate("2026-09_add_computed_from_keys_column", () => {
  const cols = db.prepare("PRAGMA table_info(products)").all().map((c) => c.name);
  if (!cols.includes("computed_from_keys")) {
    db.exec("ALTER TABLE products ADD COLUMN computed_from_keys TEXT");
  }
});

migrate("2026-09_insert_missing_seed_products", () => {
  const existingKeys = new Set(db.prepare("SELECT key FROM products").all().map((r) => r.key));
  const maxSort = db.prepare("SELECT COALESCE(MAX(sort_order),0) AS n FROM products").get().n;
  const insert = db.prepare(`
    INSERT INTO products (key, name, group_name, sort_order, weekly_target_default, customer_rate_goal_default, active)
    VALUES (@key, @name, @groupName, @sortOrder, @weeklyTargetDefault, @customerRateGoalDefault, 1)
  `);
  let nextSort = maxSort + 1;
  for (const p of SEED_PRODUCTS) {
    if (!existingKeys.has(p.key)) {
      insert.run({ ...p, sortOrder: nextSort });
      nextSort += 1;
    }
  }
});

migrate("2026-09_deactivate_removed_products", () => {
  const stmt = db.prepare("UPDATE products SET active = 0 WHERE key = ?");
  for (const key of REMOVED_PRODUCT_KEYS) stmt.run(key);
});

migrate("2026-09_set_computed_from_keys", () => {
  const stmt = db.prepare("UPDATE products SET computed_from_keys = ? WHERE key = ?");
  for (const [key, components] of Object.entries(COMPUTED_PRODUCTS)) {
    stmt.run(JSON.stringify(components), key);
  }
});

migrate("2026-09_resync_sort_order", () => {
  const stmt = db.prepare("UPDATE products SET sort_order = ? WHERE key = ?");
  SEED_PRODUCTS.forEach((p) => stmt.run(p.sortOrder, p.key));
});

migrate("2026-09_add_pending_approval_column", () => {
  const cols = db.prepare("PRAGMA table_info(users)").all().map((c) => c.name);
  if (!cols.includes("pending_approval")) {
    db.exec("ALTER TABLE users ADD COLUMN pending_approval INTEGER NOT NULL DEFAULT 0");
  }
});

// Korrektur einer früheren Fehlinterpretation: "Datenkarten" sollte nie eine eigene
// Produktzeile sein - Datenkarten werden direkt unter "Postpaid" miterfasst. Wer die
// vorherige Version schon laufen hatte, bekommt die Zeile hier wieder deaktiviert
// (Historie bleibt erhalten) und Postpaid zählt nur noch Erstkarte PK + Zweitkarte PK
// automatisch dazu (nicht mehr Datenkarten).
migrate("2026-09b_remove_datenkarten_line_item", () => {
  db.prepare("UPDATE products SET active = 0 WHERE key = 'datenkarten'").run();
});

migrate("2026-09b_fix_postpaid_components", () => {
  const stmt = db.prepare("UPDATE products SET computed_from_keys = ? WHERE key = ?");
  for (const [key, components] of Object.entries(COMPUTED_PRODUCTS)) {
    stmt.run(JSON.stringify(components), key);
  }
});

// Kategorien waren bisher nur ein freier Text auf jedem Produkt (group_name) - ab jetzt
// eine eigene, vom Admin verwaltbare Liste. Bestehende Kategorien-Namen werden hier aus
// den schon vorhandenen Produkten übernommen, damit nichts verloren geht und der Admin
// nicht bei Null anfängt.
migrate("2026-09c_seed_categories_from_products", () => {
  const rows = db
    .prepare(
      "SELECT group_name AS name, MIN(sort_order) AS minSort FROM products WHERE TRIM(group_name) != '' GROUP BY group_name ORDER BY minSort"
    )
    .all();
  const insert = db.prepare("INSERT OR IGNORE INTO categories (name, sort_order) VALUES (?, ?)");
  rows.forEach((r, i) => insert.run(r.name, i + 1));
});

// Korrektur eines Fehlers beim allerersten Admin-Anlegen: der Anzeigename wurde bisher
// immer fest auf "Admin" gesetzt, unabhängig vom tatsächlichen (per INITIAL_ADMIN_USER
// gewählten) Benutzernamen - dadurch stand z.B. in der Aufschlüsselung überall "Admin"
// statt des echten Namens. Betrifft nur Installationen, die NICHT zusätzlich über
// RESET_ADMIN_USERNAME/-PASSWORD umbenannt wurden (die haben den Namen schon korrekt).
migrate("2026-09c_fix_default_admin_display_name", () => {
  db.prepare("UPDATE users SET display_name = username WHERE role = 'admin' AND display_name = 'Admin'").run();
});

// Korrektur eines Fehlers beim Anlegen neuer Produkte über das Admin-Panel: neue Produkte
// bekamen bisher sort_order = MAX(sort_order)+1 über ALLE Produkte hinweg statt hinter den
// letzten Produkten ihrer eigenen Kategorie. "Meine Woche", "Aufschlüsselung" und
// "Wochenmonitoring" gruppieren aber rein anhand der sort_order-Reihenfolge (ein neuer
// Gruppen-Header erscheint, sobald sich group_name ändert) - dadurch tauchte ein neu
// angelegtes Produkt dort als eigener Block ganz unten auf, statt in seiner Kategorie.
// Ordnet hier einmalig alle Produkte pro Kategorie (in Kategorie-Reihenfolge) zu einem
// zusammenhängenden sort_order-Block neu, ohne die bisherige Reihenfolge INNERHALB einer
// Kategorie zu verändern. Kategorienlose/verwaiste group_names landen am Ende.
migrate("2026-09d_fix_broken_product_sort_order", () => {
  const categories = db.prepare("SELECT name FROM categories ORDER BY sort_order").all();
  const allProducts = db.prepare("SELECT id, group_name FROM products ORDER BY sort_order").all();

  const byGroup = new Map();
  for (const p of allProducts) {
    if (!byGroup.has(p.group_name)) byGroup.set(p.group_name, []);
    byGroup.get(p.group_name).push(p.id);
  }

  const orderedGroupNames = [];
  for (const c of categories) {
    if (byGroup.has(c.name)) orderedGroupNames.push(c.name);
  }
  for (const groupName of byGroup.keys()) {
    if (!orderedGroupNames.includes(groupName)) orderedGroupNames.push(groupName);
  }

  const update = db.prepare("UPDATE products SET sort_order = ? WHERE id = ?");
  let sortOrder = 1;
  for (const groupName of orderedGroupNames) {
    for (const id of byGroup.get(groupName)) {
      update.run(sortOrder, id);
      sortOrder += 1;
    }
  }
});

migrate("2026-12_seed_default_shifts", () => {
  const insert = db.prepare(
    `INSERT INTO shifts (name, start_time, end_time, long_start, long_end, color_hue, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  insert.run("Früh", "09:30", "17:30", "09:30", "18:00", 70, 1);
  insert.run("Spät", "12:30", "20:30", "12:00", "20:30", 245, 2);
});

// Bestehende aktive Konten einmalig als Personen in den Wochenplan übernehmen.
migrate("2026-12_seed_plan_people_from_users", () => {
  const users = db.prepare("SELECT id, display_name FROM users WHERE active = 1 ORDER BY display_name").all();
  const insert = db.prepare("INSERT INTO plan_people (name, user_id, sort_order) VALUES (?, ?, ?)");
  users.forEach((user, index) => insert.run(user.display_name, user.id, index + 1));
});

// Aushilfen erscheinen nur in Wochen, in denen sie eingetragen sind.
migrate("2026-12_add_plan_people_is_helper", () => {
  db.exec("ALTER TABLE plan_people ADD COLUMN is_helper INTEGER NOT NULL DEFAULT 0");
});

// Mittelschicht zwischen Früh und Spät ergänzen - außer der Admin hat schon selbst eine angelegt.
migrate("2026-12_add_middle_shift", () => {
  if (db.prepare("SELECT 1 FROM shifts WHERE active = 1 AND name LIKE 'mittel%'").get()) return;
  const early = db.prepare("SELECT sort_order FROM shifts WHERE active = 1 AND name = 'Früh'").get();
  const position = early
    ? early.sort_order + 1
    : db.prepare("SELECT COALESCE(MAX(sort_order), 0) + 1 AS n FROM shifts").get().n;
  db.prepare("UPDATE shifts SET sort_order = sort_order + 1 WHERE sort_order >= ?").run(position);
  db.prepare(
    "INSERT INTO shifts (name, start_time, end_time, color_hue, sort_order) VALUES ('Mittel', '11:00', '19:00', 160, ?)"
  ).run(position);
});

// Mindestbesetzung je Schicht (0 = keine Vorgabe). Wichtig sind Früh und Spät, Mittel ist
// optional und steht deshalb am Ende.
migrate("2026-12_add_shift_min_staff", () => {
  db.exec("ALTER TABLE shifts ADD COLUMN min_staff INTEGER NOT NULL DEFAULT 0");
  db.prepare("UPDATE shifts SET min_staff = 2 WHERE name IN ('Früh', 'Spät')").run();
  db.prepare("UPDATE shifts SET sort_order = (SELECT MAX(sort_order) + 1 FROM shifts) WHERE name = 'Mittel'").run();
});

migrate("2026-12_add_middle_long_day", () => {
  db.prepare(
    `UPDATE shifts SET long_start = '11:00', long_end = '19:30'
     WHERE name = 'Mittel' AND start_time = '11:00' AND end_time = '19:00' AND long_start IS NULL`
  ).run();
});

// Früh weiß (-1), Spät rot, Mittel grün - nur solange noch die alten Standardfarben gesetzt sind.
migrate("2026-12_shift_colors", () => {
  const recolor = db.prepare("UPDATE shifts SET color_hue = ? WHERE name = ? AND color_hue = ?");
  recolor.run(-1, "Früh", 70);
  recolor.run(25, "Spät", 245);
  db.prepare(
    `UPDATE plan_entries SET color_hue = (SELECT color_hue FROM shifts WHERE id = shift_id)
     WHERE shift_id IS NOT NULL`
  ).run();
});

// Gelb (100) ersetzt Weiß (-1) als Farbe der Frühschicht.
migrate("2026-12_early_shift_yellow", () => {
  db.exec("UPDATE shifts SET color_hue = 100 WHERE color_hue = -1");
  db.exec("UPDATE plan_entries SET color_hue = 100 WHERE color_hue = -1");
});

// Azubis mit festen Berufsschultagen (JSON-Liste, 0-5 = Mo-Sa), gültig ab school_since.
migrate("2026-12_add_trainees", () => {
  db.exec(`
    ALTER TABLE plan_people ADD COLUMN is_trainee INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE plan_people ADD COLUMN school_days TEXT NOT NULL DEFAULT '[]';
    ALTER TABLE plan_people ADD COLUMN school_since TEXT;
  `);
});

// Neue Art "school". SQLite kann einen CHECK nicht ändern, daher Tabelle neu anlegen.
migrate("2026-12_plan_entries_school", () => {
  db.transaction(() => {
    db.exec(`
      CREATE TABLE plan_entries_new (
        person_id INTEGER NOT NULL REFERENCES plan_people(id),
        entry_date TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('shift','custom','roll','vacation','absent','school')),
        shift_id INTEGER REFERENCES shifts(id),
        shift_name TEXT,
        color_hue INTEGER,
        start_time TEXT,
        end_time TEXT,
        long_start TEXT,
        long_end TEXT,
        PRIMARY KEY (person_id, entry_date)
      );
      INSERT INTO plan_entries_new SELECT person_id, entry_date, kind, shift_id, shift_name, color_hue,
        start_time, end_time, long_start, long_end FROM plan_entries;
      DROP TABLE plan_entries;
      ALTER TABLE plan_entries_new RENAME TO plan_entries;
      CREATE INDEX idx_plan_entries_date ON plan_entries(entry_date);
    `);
  })();
});

// Urlaub von-bis. Liegt über den Einträgen: wird er gelöscht, gilt wieder der Plan darunter.
migrate("2026-12_add_plan_vacations", () => {
  db.exec(`
    CREATE TABLE plan_vacations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_id INTEGER NOT NULL REFERENCES plan_people(id),
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL
    );
    CREATE INDEX idx_plan_vacations_person ON plan_vacations(person_id, end_date);
  `);
});

// Heiligabend/Silvester 09:30-14:30 auch für schon eingetragene kommende Schichten.
migrate("2026-12_short_days", () => {
  db.exec(`
    UPDATE plan_entries SET start_time = '09:30', end_time = '14:30', long_start = NULL, long_end = NULL
    WHERE kind = 'shift' AND substr(entry_date, 6) IN ('12-24', '12-31')
      AND entry_date >= date('now', 'localtime')
  `);
});

// --- Ersten Admin-Account anlegen, falls noch keiner existiert ---
const userCount = db.prepare("SELECT COUNT(*) AS n FROM users").get().n;
if (userCount === 0) {
  const initialUsername = process.env.INITIAL_ADMIN_USER || "admin";
  const initialPassword = process.env.INITIAL_ADMIN_PASSWORD || crypto.randomBytes(6).toString("base64url");
  const hash = bcrypt.hashSync(initialPassword, 10);
  // Anzeigename entspricht dem gewählten Benutzernamen (z.B. "Oualid") statt eines
  // festen Platzhaltertexts - der taucht sonst überall (Aufschlüsselung, Wochenmonitoring,
  // Top-Bar) fälschlich als "Admin" statt des echten Namens auf.
  db.prepare(
    "INSERT INTO users (username, password_hash, display_name, role, active) VALUES (?, ?, ?, 'admin', 1)"
  ).run(initialUsername, hash, initialUsername);
  // In die Log-Ausgabe schreiben, damit der Betreiber sich beim ersten Start einloggen kann.
  // Wird NICHT in die DB oder eine Datei geschrieben - nur einmalig auf der Konsole sichtbar.
  console.log("=".repeat(60));
  console.log("Erstes Admin-Konto angelegt:");
  console.log(`  Benutzername: ${initialUsername}`);
  console.log(`  Passwort:     ${initialPassword}`);
  console.log("Bitte nach dem ersten Login im Admin-Panel ändern!");
  console.log("=".repeat(60));
}

// Optional: Admin-Zugangsdaten einmalig per .env überschreiben (z.B. um Benutzername/
// Passwort auf einen persönlichen Login umzustellen). Läuft nur EINMAL, aber - anders als
// die migrate()-Helper oben - erst dann, wenn RESET_ADMIN_USERNAME/RESET_ADMIN_PASSWORD
// tatsächlich gesetzt sind (nicht schon beim ersten Boot ohne diese Variablen "verbraucht").
// Ein späteres Ändern des Passworts über das Admin-Panel bleibt danach bestehen und wird
// bei einem Neustart nicht wieder zurückgesetzt.
{
  const alreadyApplied = db
    .prepare("SELECT 1 FROM _migrations WHERE name = ?")
    .get("2026-09b_apply_admin_credentials_override");
  const newUsername = process.env.RESET_ADMIN_USERNAME;
  const newPassword = process.env.RESET_ADMIN_PASSWORD;

  if (!alreadyApplied && newUsername && newPassword) {
    const admin = db.prepare("SELECT * FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").get();
    const usernameTaken = admin
      ? db.prepare("SELECT id FROM users WHERE username = ? AND id != ?").get(newUsername, admin.id)
      : null;

    if (!admin) {
      console.warn("RESET_ADMIN_USERNAME/RESET_ADMIN_PASSWORD gesetzt, aber kein Admin-Konto gefunden.");
    } else if (usernameTaken) {
      console.warn(
        `RESET_ADMIN_USERNAME "${newUsername}" ist bereits vergeben - Admin-Zugangsdaten wurden NICHT geändert.`
      );
    } else {
      const hash = bcrypt.hashSync(newPassword, 10);
      db.prepare("UPDATE users SET username = ?, password_hash = ?, display_name = ? WHERE id = ?").run(
        newUsername,
        hash,
        newUsername,
        admin.id
      );
      db.prepare("INSERT INTO _migrations (name) VALUES (?)").run("2026-09b_apply_admin_credentials_override");
      console.log(`Admin-Zugangsdaten aus .env übernommen: Benutzername ist jetzt "${newUsername}".`);
    }
  }
}

module.exports = db;
