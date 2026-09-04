const express = require("express");
const { requireAuth } = require("../auth");
const { isoWeekOf } = require("../isoWeek");
const { buildWeekSummary } = require("../weekLogic");

const router = express.Router();
router.use(requireAuth);

// Anonymisierte Team-Fortschritt-Ansicht - für ALLE eingeloggten Nutzer sichtbar
// (keine Aufschlüsselung, wer was eingetragen hat - das sieht nur der Admin unter /admin/week/breakdown).
router.get("/summary", (req, res) => {
  const current = isoWeekOf();
  const isoYear = Number(req.query.isoYear) || current.isoYear;
  const isoWeek = Number(req.query.isoWeek) || current.isoWeek;
  res.json(buildWeekSummary(isoYear, isoWeek));
});

module.exports = router;
