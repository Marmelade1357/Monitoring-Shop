const express = require("express");
const { requireAuth } = require("../auth");
const { isoWeekOf, todayLocalIso } = require("../isoWeek");
const { buildUserHistory } = require("../weekLogic");
const {
  getDisplayQuantity,
  getTeamDisplayQuantity,
  loadActiveProductIndex,
  findEnterableProduct,
  setQuantity,
  incrementQuantity,
} = require("../entryLogic");
const { emitWeekChangedForDate } = require("../liveEvents");

const router = express.Router();
router.use(requireAuth);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Eigene Einträge für einen einzelnen Tag (Default: heute) - für die "Absätze"-Ansicht.
// Alle aktiven Produkte sind hier eintragbar, auch Postpaid (Datenkarten & sonstige, nicht
// extra aufgeschlüsselte Postpaid-Verträge trägt man direkt hier ein). Zusätzlich zählen bei
// manchen Produkten wie Postpaid automatisch auch andere Produkte mit rein (siehe weekLogic.js) -
// die angezeigte Menge ist daher eigene Einträge + Komponenten, nicht nur die eigenen Einträge.
router.get("/", (req, res) => {
  const date = DATE_RE.test(req.query.date) ? req.query.date : todayLocalIso();
  const byKey = loadActiveProductIndex();
  const products = Array.from(byKey.values()).sort((a, b) => a.sort_order - b.sort_order);
  const items = products.map((p) => ({
    productId: p.id,
    key: p.key,
    name: p.name,
    groupName: p.group_name,
    isComputed: !!p.computed_from_keys,
    quantity: getDisplayQuantity(byKey, p, req.user.sub, date),
    teamQuantity: getTeamDisplayQuantity(byKey, p, date),
  }));
  res.json({ date, items });
});

// Absoluten Wert setzen (z.B. Zahleneingabe von Hand). Bei "berechneten" Produkten wie
// Postpaid ist der eingegebene Wert die gewünschte ANZEIGE-Summe (eigene Einträge +
// Komponenten) - der intern gespeicherte "eigene" Anteil wird entsprechend zurückgerechnet.
router.put("/", (req, res) => {
  const { productId, date, quantity } = req.body || {};
  if (!productId || !DATE_RE.test(date) || typeof quantity !== "number")
    return res.status(400).json({ error: "productId, date (YYYY-MM-DD) und quantity erforderlich." });

  const product = findEnterableProduct(productId);
  if (!product) return res.status(404).json({ error: "Produkt nicht gefunden." });

  const byKey = loadActiveProductIndex();
  const changed = setQuantity(req.user.sub, product, byKey, date, quantity);
  res.json({ date, changed });
  emitWeekChangedForDate(date);
});

// Schnelles +1 / -1 (Stepper-Buttons am Handy).
router.post("/increment", (req, res) => {
  const { productId, date, delta } = req.body || {};
  if (!productId || !DATE_RE.test(date) || typeof delta !== "number")
    return res.status(400).json({ error: "productId, date (YYYY-MM-DD) und delta erforderlich." });

  const product = findEnterableProduct(productId);
  if (!product) return res.status(404).json({ error: "Produkt nicht gefunden." });

  const byKey = loadActiveProductIndex();
  const changed = incrementQuantity(req.user.sub, product, byKey, date, delta);
  res.json({ date, changed });
  emitWeekChangedForDate(date);
});

// Eigene Historie für eine Kalenderwoche (Mo-Sa je Produkt) - für "Meine Historie".
// Postpaid erscheint hier mit eigenen Einträgen PLUS den eigenen Erstkarte-/Zweitkarte-Absätzen.
router.get("/history", (req, res) => {
  const isoYear = Number(req.query.isoYear) || isoWeekOf().isoYear;
  const isoWeek = Number(req.query.isoWeek) || isoWeekOf().isoWeek;
  res.json(buildUserHistory(req.user.sub, isoYear, isoWeek));
});

module.exports = router;
