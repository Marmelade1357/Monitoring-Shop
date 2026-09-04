// Produktliste 1:1 aus "Tages_und_Wochenmonitoring.xlsm" (Sheet "Wochenziele") übernommen.
// weeklyTarget      = Spalte C  ("Ziele" je Produkt für die Woche)
// customerRateGoal  = Spalte W  ("Kundenrate soll")
// Diese Werte sind der Startwert und gelten danach für ALLE Kalenderwochen gleichzeitig
// (kein Verlauf pro Woche) - der Admin kann sie im Admin-Panel unter "Wochenziele"
// jederzeit ändern, die Änderung wirkt sich sofort auf jede Woche aus.
const slugify = (s) =>
  s
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

const rawGroups = [
  {
    group: "Verträge & Neuanschlüsse",
    items: [
      ["Magenta Eins", 7, 50],
      ["Breitband Neu PK", 11, 55],
      ["Magenta TV Neu", 9, 45],
      ["TV Wechsler", 2, 150],
      ["FTTH", 1, 0],
      ["Winback", 3, 200],
      ["SpeedUp (PK)", 6, 70],
    ],
  },
  {
    group: "Mobilfunk, VVL & Geschäftskunden",
    items: [
      // Postpaid ist ganz normal direkt eintragbar (z.B. Datenkarten und alle sonstigen,
      // nicht extra aufgeschlüsselten Postpaid-Verträge trägt man HIER ein) - zusätzlich
      // zählen aber auch die separat erfassten Erstkarte-PK- und Zweitkarte-PK-Absätze mit
      // in die Postpaid-Summe rein (siehe COMPUTED_PRODUCTS unten). Beispiel: 1 Erstkarte PK
      // + 2 Zweitkarte PK + 3 direkt unter Postpaid eingetragen = 6 Postpaid gesamt.
      ["Postpaid", 10, 70],
      ["Erstkarte PK", 8, 20],
      ["Zweitkarte PK", 9, 20],
      ["VVL", 10, 20],
      ["Breitband Neu GK", 2, 200],
      ["HS Neu & SpeedUp GK", 1, 200],
      ["Postpaid Neu GK", 4, 180],
      ["Postpaid VVL GK", 3, 200],
    ],
  },
  {
    group: "Leads, KEK & Sonstiges",
    items: [
      ["OTV", 30, 20],
      ["Leads", 50, 7],
      ["KEK Festnetz", 10, 20],
      ["KEK Mobilfunk", 25, 20],
      ["FTTH VVM", 5, 0],
      ["FTTH NVM", 5, 0],
      ["Zuhause Sofort", 1, 0],
      ["POM", 15, 0],
    ],
  },
];

let sortOrder = 0;
const SEED_PRODUCTS = [];
for (const g of rawGroups) {
  for (const [name, weeklyTarget, customerRateGoal] of g.items) {
    sortOrder += 1;
    SEED_PRODUCTS.push({
      key: slugify(name),
      name,
      groupName: g.group,
      sortOrder,
      weeklyTargetDefault: weeklyTarget,
      customerRateGoalDefault: customerRateGoal,
    });
  }
}

// Produkte, in deren Wochensumme ZUSÄTZLICH zu den eigenen Einträgen auch die Einträge
// anderer Produkte (per key) mitgezählt werden. Postpaid bleibt normal eintragbar - die
// Absätze von Erstkarte PK und Zweitkarte PK werden aber automatisch dazugerechnet.
const COMPUTED_PRODUCTS = {
  postpaid: ["erstkarte_pk", "zweitkarte_pk"],
};

// Produkte, die es früher gab und die aus der App entfernt werden sollen (werden bei
// bestehenden Installationen per Migration deaktiviert, nicht gelöscht - Historie bleibt).
// "datenkarten" war ein Missverständnis in einer früheren Version (Datenkarten werden
// direkt unter "Postpaid" miterfasst, nicht als eigene Zeile) und wird hier mit entfernt.
const REMOVED_PRODUCT_KEYS = ["versicherung_handy", "datenkarten"];

module.exports = { SEED_PRODUCTS, COMPUTED_PRODUCTS, REMOVED_PRODUCT_KEYS };
