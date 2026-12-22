const db = require("./db");
const { weekDates } = require("./isoWeek");
const { getOwnQuantity } = require("./entryLogic");

// Das Wochenziel eines Produkts gilt für ALLE Kalenderwochen gleichermaßen (kein
// Verlauf mehr pro Woche) - direkt auf der Produktzeile gepflegt. Admin kann den Wert
// jederzeit im Admin-Panel unter "Wochenziele" überschreiben; die Änderung wirkt sich
// dann sofort auf jede Woche (vergangen wie zukünftig) aus.
function getProductTarget(product) {
  return { target_qty: product.weekly_target_default, customer_rate_goal: product.customer_rate_goal_default };
}

function getWeekCustomers(isoYear, isoWeek) {
  const row = db
    .prepare("SELECT * FROM week_customers WHERE iso_year = ? AND iso_week = ?")
    .get(isoYear, isoWeek);
  return row ? row.customer_count : 0;
}

function parseComponentKeys(product) {
  if (!product.computed_from_keys) return null;
  try {
    const keys = JSON.parse(product.computed_from_keys);
    return Array.isArray(keys) && keys.length > 0 ? keys : null;
  } catch {
    return null;
  }
}

// Erstellt eine Funktion, die für ein Produkt (und optional einen einzelnen Mitarbeiter)
// die Tageswerte (Mo-Sa) liefert. Manche Produkte wie Postpaid sind ganz normal SELBST
// eintragbar, zählen aber ZUSÄTZLICH auch die Einträge anderer Produkte automatisch dazu
// (z.B. Erstkarte PK + Zweitkarte PK), rekursiv aufgelöst über die restlichen Produkte.
function makeDayQuantitiesGetter(dates) {
  const productsByKey = new Map(db.prepare("SELECT * FROM products").all().map((p) => [p.key, p]));
  const sumAllStmt = db.prepare(
    "SELECT COALESCE(SUM(quantity),0) AS n FROM entries WHERE product_id = ? AND entry_date = ?"
  );
  const sumUserStmt = db.prepare(
    "SELECT COALESCE(SUM(quantity),0) AS n FROM entries WHERE product_id = ? AND user_id = ? AND entry_date = ?"
  );

  function get(product, userId) {
    const ownQuantities = dates.map((d) =>
      userId ? sumUserStmt.get(product.id, userId, d).n : sumAllStmt.get(product.id, d).n
    );
    const componentKeys = parseComponentKeys(product);
    if (!componentKeys) return ownQuantities;

    const componentArrays = componentKeys
      .map((key) => productsByKey.get(key))
      .filter(Boolean)
      .map((comp) => get(comp, userId));
    return dates.map((_, i) => ownQuantities[i] + componentArrays.reduce((sum, arr) => sum + arr[i], 0));
  }

  return get;
}

// Rechenlogik 1:1 aus der Excel übernommen, bis auf die Kundenrate (siehe unten):
//   Q = MAX(0, Ziel - Summe(Mo..Sa))
//   S = Summe(Mo..Sa) / Ziel
function computeProductWeek({ targetQty, customerRateGoal, dayQuantities, customersInWeek }) {
  const sumQty = dayQuantities.reduce((a, b) => a + b, 0);
  const remainingToTarget = Math.max(0, targetQty - sumQty);
  const pctTarget = targetQty > 0 ? sumQty / targetQty : null;
  // Kundenrate (CR) laut Telekom-Glossar (PVG Power-BI-Portal) - dieselbe Rechnung wie bei
  // "App-Aktivierung CR", nur mit den Kunden DIESER Kalenderwoche statt des Quartals:
  // Absatz / (Kunden / 1,5) * 100. Division durch 1,5 nimmt Begleitpersonen (z. B.
  // Kleinkinder) aus der Kundenfrequenz heraus. `null`, solange keine Kundenanzahl für die
  // Woche gepflegt ist (Division durch 0 ergibt keine sinnvolle CR).
  const customerRate =
    customersInWeek > 0 ? Math.round((sumQty / (customersInWeek / 1.5)) * 100 * 100) / 100 : null;
  // Das Kundenrate-Ziel wird im Admin-Panel bewusst weiterhin als "1 : N" gepflegt (ein
  // Abschluss je N Kunden - vertraute Denkweise, keine Umgewöhnung nötig). Für den Vergleich
  // mit der jetzt prozentualen CR rechnen wir das Ziel in dieselbe Einheit um: bei genau N
  // Kunden und 1 Abschluss wäre CR = 1 / (N / 1,5) * 100 = 150 / N Prozent.
  const customerRateGoalPercent =
    customerRateGoal > 0 ? Math.round((150 / customerRateGoal) * 100) / 100 : null;
  // Erreichungsgrad des Kundenrate-Ziels - höher ist besser (CR in % vom Soll in %).
  const pctCustomerRate =
    customerRate !== null && customerRateGoalPercent !== null ? customerRate / customerRateGoalPercent : null;
  return { sumQty, remainingToTarget, pctTarget, customerRate, customerRateGoalPercent, pctCustomerRate };
}

// Liefert die volle, anonymisierte Wochenübersicht (Summe über ALLE Mitarbeiter je Tag/Produkt).
function buildWeekSummary(isoYear, isoWeek) {
  const dates = weekDates(isoYear, isoWeek);
  const products = db.prepare("SELECT * FROM products WHERE active = 1 ORDER BY sort_order").all();
  const customersInWeek = getWeekCustomers(isoYear, isoWeek);
  const getDayQuantities = makeDayQuantitiesGetter(dates);

  const items = products.map((product) => {
    const target = getProductTarget(product);
    const dayQuantities = getDayQuantities(product, null);
    const computed = computeProductWeek({
      targetQty: target.target_qty,
      customerRateGoal: target.customer_rate_goal,
      dayQuantities,
      customersInWeek,
    });
    return {
      productId: product.id,
      key: product.key,
      name: product.name,
      groupName: product.group_name,
      isComputed: !!product.computed_from_keys,
      targetQty: target.target_qty,
      customerRateGoal: target.customer_rate_goal,
      dayQuantities,
      ...computed,
    };
  });

  return { isoYear, isoWeek, dates, customersInWeek, items };
}

// Wie buildWeekSummary, aber zusätzlich mit Aufschlüsselung je Mitarbeiter (nur für Admin).
function buildWeekBreakdown(isoYear, isoWeek) {
  const dates = weekDates(isoYear, isoWeek);
  const products = db.prepare("SELECT * FROM products WHERE active = 1 ORDER BY sort_order").all();
  // Alle aktiven Nutzer, nicht nur Mitarbeiter - ein Admin kann selbst auch Absätze
  // eintragen (unter "Meine Woche") und soll sich hier genauso wiederfinden und
  // korrigieren können wie jeder Mitarbeiter.
  const users = db
    .prepare("SELECT id, username, display_name FROM users WHERE active = 1 ORDER BY display_name")
    .all();
  const getDayQuantities = makeDayQuantitiesGetter(dates);

  const items = products.map((product) => {
    const byUser = users.map((u) => {
      const dayQuantities = getDayQuantities(product, u.id);
      const ownDayQuantities = dates.map((date) => getOwnQuantity(u.id, product.id, date));
      return {
        userId: u.id,
        displayName: u.display_name,
        dayQuantities,
        ownDayQuantities,
        ownTotal: ownDayQuantities.reduce((a, b) => a + b, 0),
        total: dayQuantities.reduce((a, b) => a + b, 0),
      };
    });
    return {
      productId: product.id,
      name: product.name,
      groupName: product.group_name,
      isComputed: !!product.computed_from_keys,
      byUser,
    };
  });

  return { isoYear, isoWeek, dates, users, items };
}

// Eigene Historie eines einzelnen Mitarbeiters für eine Kalenderwoche.
function buildUserHistory(userId, isoYear, isoWeek) {
  const dates = weekDates(isoYear, isoWeek);
  const products = db.prepare("SELECT * FROM products WHERE active = 1 ORDER BY sort_order").all();
  const getDayQuantities = makeDayQuantitiesGetter(dates);

  const items = products.map((product) => {
    const dayQuantities = getDayQuantities(product, userId);
    const ownDayQuantities = dates.map((date) => getOwnQuantity(userId, product.id, date));
    return {
      productId: product.id,
      name: product.name,
      groupName: product.group_name,
      isComputed: !!product.computed_from_keys,
      dayQuantities,
      ownDayQuantities,
      ownTotal: ownDayQuantities.reduce((a, b) => a + b, 0),
      total: dayQuantities.reduce((a, b) => a + b, 0),
    };
  });

  return { isoYear, isoWeek, dates, items };
}

module.exports = {
  getProductTarget,
  getWeekCustomers,
  computeProductWeek,
  buildWeekSummary,
  buildWeekBreakdown,
  buildUserHistory,
};
