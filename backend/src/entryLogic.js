const db = require("./db");

// Gemeinsame Hilfsfunktionen für "berechnete" Produkte (z.B. Postpaid zählt auch
// Erstkarte PK und Zweitkarte PK automatisch dazu). Werden sowohl von der eigenen
// Tagesansicht ("Absätze") als auch von der Admin-Korrektur (Storno abziehen)
// gebraucht, damit sich beide identisch verhalten.

function getComponentKeys(product) {
  if (!product.computed_from_keys) return null;
  try {
    const keys = JSON.parse(product.computed_from_keys);
    return Array.isArray(keys) && keys.length > 0 ? keys : null;
  } catch {
    return null;
  }
}

function getOwnQuantity(userId, productId, date) {
  return (
    db
      .prepare("SELECT quantity FROM entries WHERE user_id = ? AND product_id = ? AND entry_date = ?")
      .get(userId, productId, date)?.quantity ?? 0
  );
}

// Eigene Menge PLUS (rekursiv) alle Komponenten - das, was tatsächlich angezeigt wird.
function getDisplayQuantity(byKey, product, userId, date) {
  const own = getOwnQuantity(userId, product.id, date);
  const keys = getComponentKeys(product);
  if (!keys) return own;
  const compSum = keys.reduce((sum, key) => {
    const comp = byKey.get(key);
    return comp ? sum + getDisplayQuantity(byKey, comp, userId, date) : sum;
  }, 0);
  return own + compSum;
}

function getTeamOwnQuantity(productId, date) {
  return (
    db.prepare("SELECT COALESCE(SUM(quantity),0) AS n FROM entries WHERE product_id = ? AND entry_date = ?").get(productId, date).n
  );
}

// Wie getDisplayQuantity, aber team-weit (alle Mitarbeiter zusammen) für einen Tag -
// für die Anzeige "Teamwert" bei Absätze.
function getTeamDisplayQuantity(byKey, product, date) {
  const own = getTeamOwnQuantity(product.id, date);
  const keys = getComponentKeys(product);
  if (!keys) return own;
  const compSum = keys.reduce((sum, key) => {
    const comp = byKey.get(key);
    return comp ? sum + getTeamDisplayQuantity(byKey, comp, date) : sum;
  }, 0);
  return own + compSum;
}

function getComponentsSum(byKey, product, userId, date) {
  const keys = getComponentKeys(product);
  if (!keys) return 0;
  return keys.reduce((sum, key) => {
    const comp = byKey.get(key);
    return comp ? sum + getDisplayQuantity(byKey, comp, userId, date) : sum;
  }, 0);
}

// Findet alle (auch indirekt) von "changedKey" abhängigen Produkte, z.B. Postpaid hängt
// direkt von Erstkarte PK ab. Wird gebraucht, damit nach einer Änderung an Erstkarte PK
// auch Postpaid mit dem neuen Wert zurückgemeldet wird.
function dependsOnKey(byKey, product, targetKey, seen) {
  const keys = getComponentKeys(product);
  if (!keys) return false;
  if (seen.has(product.key)) return false;
  seen.add(product.key);
  if (keys.includes(targetKey)) return true;
  return keys.some((k) => {
    const comp = byKey.get(k);
    return comp && dependsOnKey(byKey, comp, targetKey, seen);
  });
}

function findDependents(byKey, changedKey) {
  const result = [];
  for (const p of byKey.values()) {
    if (dependsOnKey(byKey, p, changedKey, new Set())) result.push(p);
  }
  return result;
}

function loadActiveProductIndex() {
  const products = db.prepare("SELECT * FROM products WHERE active = 1").all();
  return new Map(products.map((p) => [p.key, p]));
}

// Baut die Liste der Änderungen, die zurückgemeldet werden: das geänderte Produkt
// selbst plus alle (auch indirekt) davon abhängigen "berechneten" Produkte - jeweils
// mit ihrer aktuellen Anzeige-Menge (eigene Einträge + Komponenten) UND dem team-weiten
// Wert für diesen Tag (damit "Teamwert" bei Absätze ohne Neuladen mitzieht).
function buildChangedList(byKey, product, userId, date) {
  const changed = [
    { productId: product.id, quantity: getDisplayQuantity(byKey, product, userId, date), ownQuantity: getOwnQuantity(userId, product.id, date), teamQuantity: getTeamDisplayQuantity(byKey, product, date) },
  ];
  for (const dependent of findDependents(byKey, product.key)) {
    changed.push({
      productId: dependent.id,
      quantity: getDisplayQuantity(byKey, dependent, userId, date),
      ownQuantity: getOwnQuantity(userId, dependent.id, date),
      teamQuantity: getTeamDisplayQuantity(byKey, dependent, date),
    });
  }
  return changed;
}

function upsertQuantity(userId, productId, date, quantity) {
  const clamped = Math.max(0, Math.round(quantity));
  db.prepare(
    `INSERT INTO entries (user_id, product_id, entry_date, quantity, updated_at)
     VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(user_id, product_id, entry_date)
     DO UPDATE SET quantity = excluded.quantity, updated_at = datetime('now')`
  ).run(userId, productId, date, clamped);
  return clamped;
}

function findEnterableProduct(productId) {
  return db.prepare("SELECT * FROM products WHERE id = ? AND active = 1").get(productId);
}

// Absoluten Wert setzen (z.B. Zahleneingabe von Hand oder Admin-Korrektur). Bei
// "berechneten" Produkten wie Postpaid ist der übergebene Wert die gewünschte
// ANZEIGE-Summe (eigene Einträge + Komponenten) - der intern gespeicherte "eigene"
// Anteil wird entsprechend zurückgerechnet.
function setQuantity(userId, product, byKey, date, quantity) {
  const componentsSum = getComponentsSum(byKey, product, userId, date);
  const newOwn = Math.max(0, Math.round(quantity) - componentsSum);
  upsertQuantity(userId, product.id, date, newOwn);
  return buildChangedList(byKey, product, userId, date);
}

// Delta anwenden (z.B. Stepper +1/-1 oder Admin "abziehen"). Wirkt immer auf den
// EIGENEN Anteil - dadurch verschiebt sich die Anzeige-Summe (inkl. Komponenten)
// automatisch mit.
function incrementQuantity(userId, product, byKey, date, delta) {
  const current = getOwnQuantity(userId, product.id, date);
  upsertQuantity(userId, product.id, date, current + delta);
  return buildChangedList(byKey, product, userId, date);
}

module.exports = {
  getComponentKeys,
  getOwnQuantity,
  getDisplayQuantity,
  getTeamOwnQuantity,
  getTeamDisplayQuantity,
  getComponentsSum,
  findDependents,
  loadActiveProductIndex,
  buildChangedList,
  upsertQuantity,
  findEnterableProduct,
  setQuantity,
  incrementQuantity,
};
