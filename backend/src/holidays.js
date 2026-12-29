// Gesetzliche Feiertage in Nordrhein-Westfalen - gleiche Regeln wie
// frontend/src/lib/holidays.ts. Der Wochenplan füllt Feiertage nicht automatisch.
const FIXED = new Set(["01-01", "05-01", "10-03", "11-01", "12-25", "12-26"]);
// Karfreitag, Ostermontag, Christi Himmelfahrt, Pfingstmontag, Fronleichnam
const EASTER_OFFSETS = new Set([-2, 1, 39, 50, 60]);

// Ostersonntag (Gauss/Meeus) als UTC-Zeitstempel - reine Datumsrechnung ohne Zeitzone.
function easterUtc(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const g = Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3);
  const h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monthDay = h + l - 7 * m + 114;
  return Date.UTC(year, Math.floor(monthDay / 31) - 1, (monthDay % 31) + 1);
}

function isHoliday(iso) {
  if (FIXED.has(iso.slice(5))) return true;
  const [year, month, day] = iso.split("-").map(Number);
  const offset = Math.round((Date.UTC(year, month - 1, day) - easterUtc(year)) / 86_400_000);
  return EASTER_OFFSETS.has(offset);
}

// Heiligabend und Silvester: verkürzte Öffnungszeit, alle Schichten arbeiten 09:30-14:30.
// Gleiche Regel wie SHORT_DAY in frontend/src/features/wochenplan/plan-utils.ts.
const SHORT_DAY = { start: "09:30", end: "14:30" };
const isShortDay = (iso) => iso.endsWith("-12-24") || iso.endsWith("-12-31");

module.exports = { isHoliday, isShortDay, SHORT_DAY };
