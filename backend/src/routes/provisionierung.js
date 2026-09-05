const express = require("express");
const db = require("../db");
const { requireAuth, requireAdmin } = require("../auth");
const { createHash } = require("crypto");

const router = express.Router();
router.use(requireAuth);

// The maintained transcription belongs to an exact image, never a replacement.
db.exec(`CREATE TABLE IF NOT EXISTS provisionierung_text (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  body TEXT NOT NULL,
  image_hash TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
)`);
function imageHash() {
  const image = db.prepare("SELECT data FROM provisionierung_image WHERE id = 1").get();
  return image ? createHash("sha256").update(image.data).digest("hex") : null;
}
router.get("/text", (req, res) => {
  const hash = imageHash();
  const row = db.prepare("SELECT body, image_hash, updated_at FROM provisionierung_text WHERE id = 1").get();
  res.json({ text: row?.image_hash === hash ? row.body : "", updatedAt: row?.image_hash === hash ? row.updated_at : null, imageHash: hash });
});
router.put("/text", requireAdmin, (req, res) => {
  const { text, imageHash: expectedHash } = req.body || {};
  if (typeof text !== "string" || text.length > 50000)
    return res.status(400).json({ error: "Text erforderlich, maximal 50.000 Zeichen." });
  const hash = imageHash();
  if (!hash) return res.status(400).json({ error: "Bitte zuerst einen Provisionsplan hochladen." });
  if (expectedHash !== hash)
    return res.status(409).json({ error: "Der Provisionsplan wurde inzwischen ersetzt. Bitte den aktuellen Plan prüfen und den Text erneut zuordnen." });
  db.prepare(`INSERT INTO provisionierung_text (id, body, image_hash, updated_at) VALUES (1, ?, ?, datetime('now'))
    ON CONFLICT(id) DO UPDATE SET body = excluded.body, image_hash = excluded.image_hash, updated_at = excluded.updated_at`).run(text.trim(), hash);
  res.json({ ok: true });
});

// Für alle eingeloggten Nutzer sichtbar - das vom Admin hochgeladene Bild mit dem
// Provisionsplan (Upload läuft über PUT /api/admin/provisionierung).
router.get("/", (req, res) => {
  const row = db.prepare("SELECT mime, data, updated_at FROM provisionierung_image WHERE id = 1").get();
  if (!row) return res.status(404).json({ error: "Noch kein Bild hochgeladen." });
  res.setHeader("Content-Type", row.mime);
  res.setHeader("Cache-Control", "no-cache");
  // Zeitpunkt des letzten Uploads (SQLite-UTC) - das Frontend zeigt daraus "Stand: …".
  res.setHeader("X-Updated-At", row.updated_at);
  res.setHeader("X-Image-Hash", createHash("sha256").update(row.data).digest("hex"));
  res.setHeader("Access-Control-Expose-Headers", "X-Updated-At, X-Image-Hash");
  res.send(row.data);
});

module.exports = router;
