const express = require("express");
const db = require("../db");
const { requireAuth } = require("../auth");

const router = express.Router();
router.use(requireAuth);

// Eigene, kleine Tabelle statt Wiederverwendung von week_customers - die App-Aktivierung
// wird bewusst aufs KALENDERQUARTAL gerechnet (nicht auf die Kalenderwoche), weil laut
// Telekom-Kennzahl "App-Aktivierung" immer auf Quartalsbasis bewertet wird.
db.exec(`CREATE TABLE IF NOT EXISTS app_aktivierung_quarter (
  year INTEGER NOT NULL,
  quarter INTEGER NOT NULL CHECK (quarter BETWEEN 1 AND 4),
  activations INTEGER NOT NULL DEFAULT 0,
  customers INTEGER NOT NULL DEFAULT 0,
  updated_by INTEGER REFERENCES users(id),
  updated_at TEXT,
  PRIMARY KEY (year, quarter)
)`);

// Kalenderquartal (Q1 Jan-Mär, Q2 Apr-Jun, Q3 Jul-Sep, Q4 Okt-Dez) von "heute" in der
// Server-Zeitzone (TZ wird in server.js gesetzt) - analog zu isoWeekOf() in isoWeek.js.
function quarterOf(date = new Date()) {
  const year = date.getFullYear();
  const quarter = Math.floor(date.getMonth() / 3) + 1;
  return { year, quarter };
}

// CR laut Telekom-Glossar (PVG Power-BI-Portal): Absatz / (KDF / 1,5) * 100.
// Division der Kundenfrequenz (KDF) durch den Faktor 1,5, um Begleitpersonen (z.B.
// Kleinkinder) aus der CR herauszurechnen. Hier: Absatz = App-Aktivierungen, KDF = Kunden
// des Quartals.
function computeCr(activations, customers) {
  if (!customers || customers <= 0) return null;
  return Math.round((activations / (customers / 1.5)) * 100 * 100) / 100;
}

function rowFor(year, quarter) {
  const row = db
    .prepare("SELECT * FROM app_aktivierung_quarter WHERE year = ? AND quarter = ?")
    .get(year, quarter);
  const activations = row?.activations ?? 0;
  const customers = row?.customers ?? 0;
  return {
    year,
    quarter,
    activations,
    customers,
    cr: computeCr(activations, customers),
    updatedAt: row?.updated_at ?? null,
  };
}

router.get("/", (req, res) => {
  const current = quarterOf();
  const year = Number(req.query.year) || current.year;
  const quarter = Number(req.query.quarter) || current.quarter;
  if (quarter < 1 || quarter > 4) return res.status(400).json({ error: "quarter muss 1-4 sein." });
  res.json(rowFor(year, quarter));
});

router.put("/", (req, res) => {
  const { year, quarter, activations, customers } = req.body || {};
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(quarter) ||
    typeof activations !== "number" ||
    typeof customers !== "number"
  )
    return res.status(400).json({ error: "year, quarter, activations, customers erforderlich." });
  if (quarter < 1 || quarter > 4) return res.status(400).json({ error: "quarter muss 1-4 sein." });

  db.prepare(
    `INSERT INTO app_aktivierung_quarter (year, quarter, activations, customers, updated_by, updated_at)
     VALUES (?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(year, quarter) DO UPDATE SET
       activations = excluded.activations,
       customers = excluded.customers,
       updated_by = excluded.updated_by,
       updated_at = excluded.updated_at`
  ).run(year, quarter, Math.max(0, Math.round(activations)), Math.max(0, Math.round(customers)), req.user.sub);

  res.json(rowFor(year, quarter));
});

module.exports = router;
