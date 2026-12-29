// Schulferien in Nordrhein-Westfalen (erster bis letzter Ferientag) laut Ferienordnung des
// Schulministeriums, veröffentlicht bis zum Schuljahr 2029/30. Danach hier ergänzen.
// Bewegliche Ferientage legt jede Schule selbst fest - sie werden im Plan von Hand geändert.
const RANGES = [
  ["2026-10-17", "2026-10-31"],
  ["2026-12-23", "2027-01-06"],
  ["2027-03-22", "2027-04-03"],
  ["2027-05-18", "2027-05-18"],
  ["2027-07-19", "2027-08-31"],
  ["2027-10-23", "2027-11-06"],
  ["2027-12-24", "2028-01-08"],
  ["2028-04-10", "2028-04-22"],
  ["2028-07-10", "2028-08-22"],
  ["2028-10-23", "2028-11-04"],
  ["2028-12-21", "2029-01-05"],
  ["2029-03-26", "2029-04-07"],
  ["2029-05-22", "2029-05-22"],
  ["2029-07-02", "2029-08-14"],
  ["2029-10-15", "2029-10-27"],
  ["2029-12-20", "2030-01-04"],
  ["2030-04-15", "2030-04-27"],
  ["2030-06-24", "2030-08-06"],
];

const isSchoolHoliday = (iso) => RANGES.some(([start, end]) => iso >= start && iso <= end);

module.exports = { isSchoolHoliday };
