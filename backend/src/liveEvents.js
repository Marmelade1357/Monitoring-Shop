// Live-Benachrichtigungen an alle verbundenen Clients, wenn sich Wochendaten ändern
// (eigene Einträge, Admin-Korrekturen, Kundenanzahl, Ziele). Das Frontend invalidiert
// daraufhin seine Wochen-Caches, sodass Team-Summen im Wochenmonitoring und in
// "Aktuelle Absätze" ohne Neuladen nachziehen.
//
// Die Socket.IO-Instanz entsteht erst in server.js - deshalb wird sie hier per setIo()
// nachgereicht; bis dahin (und in Tests) sind die emit-Funktionen wirkungslos.

const { isoWeekOf } = require("./isoWeek");

let io = null;

function setIo(instance) {
  io = instance;
}

// Änderung an einem konkreten Datum (YYYY-MM-DD) -> betroffene Kalenderwoche melden.
function emitWeekChangedForDate(date) {
  if (!io) return;
  const { isoYear, isoWeek } = isoWeekOf(date);
  io.emit("week:changed", { isoYear, isoWeek });
}

// Änderung an einer bestimmten Kalenderwoche (z.B. Kundenanzahl).
function emitWeekChanged(isoYear, isoWeek) {
  if (!io) return;
  io.emit("week:changed", { isoYear: Number(isoYear), isoWeek: Number(isoWeek) });
}

// Änderung, die alle Wochen betrifft (z.B. Wochenziele, Produkte).
function emitAllWeeksChanged() {
  if (!io) return;
  io.emit("week:changed", { all: true });
}

// Änderung am Wochenplan: eine bestimmte Woche oder (ohne Angabe) alle, z.B. bei
// geänderten Schichten oder Personen.
function emitPlanChanged(isoYear, isoWeek) {
  if (!io) return;
  io.emit("plan:changed", isoYear ? { isoYear, isoWeek } : { all: true });
}

module.exports = { emitPlanChanged, setIo, emitWeekChangedForDate, emitWeekChanged, emitAllWeeksChanged };
