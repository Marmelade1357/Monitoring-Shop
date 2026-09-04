const express = require("express");
const db = require("../db");
const { requireAuth } = require("../auth");

const router = express.Router();
router.use(requireAuth);

// Für alle eingeloggten Nutzer sichtbar - das vom Admin hochgeladene Bild mit dem
// Provisionsplan (Upload läuft über PUT /api/admin/provisionierung).
router.get("/", (req, res) => {
  const row = db.prepare("SELECT mime, data FROM provisionierung_image WHERE id = 1").get();
  if (!row) return res.status(404).json({ error: "Noch kein Bild hochgeladen." });
  res.setHeader("Content-Type", row.mime);
  res.setHeader("Cache-Control", "no-cache");
  res.send(row.data);
});

module.exports = router;
