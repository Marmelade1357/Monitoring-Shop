const { test } = require("node:test");
const assert = require("node:assert/strict");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");

test("composite direct entries remain editable and contribute exactly once to totals", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "monitoring-entry-test-"));
  const previous = process.env.DATA_DIR;
  process.env.DATA_DIR = directory;
  process.env.INITIAL_ADMIN_PASSWORD = "isolated-test-password";
  const db = require("../src/db");
  try {
    const { buildUserHistory, buildWeekBreakdown } = require("../src/weekLogic");
    const { loadActiveProductIndex, setQuantity } = require("../src/entryLogic");
    const insert = db.prepare("INSERT INTO products (key, name, group_name, computed_from_keys) VALUES (?, ?, ?, ?)");
    const childId = Number(insert.run("regression-child", "Component", "Regression", null).lastInsertRowid);
    const parentId = Number(insert.run("regression-parent", "Composite", "Regression", JSON.stringify(["regression-child"])).lastInsertRowid);
    const index = loadActiveProductIndex();
    setQuantity(1, index.get("regression-child"), index, "2026-08-31", 3);
    const response = setQuantity(1, index.get("regression-parent"), index, "2026-08-31", 5);
    assert.equal(response[0].quantity, 5);
    assert.equal(response[0].ownQuantity, 2);
    const history = buildUserHistory(1, 2026, 36);
    const selected = history.items.filter((item) => [childId, parentId].includes(item.productId));
    assert.equal(selected.reduce((sum, item) => sum + item.total, 0), 8);
    assert.equal(selected.reduce((sum, item) => sum + item.ownTotal, 0), 5);
    const breakdown = buildWeekBreakdown(2026, 36);
    const rows = breakdown.items.filter((item) => [childId, parentId].includes(item.productId));
    assert.equal(rows.reduce((sum, item) => sum + item.byUser.find((user) => user.userId === 1).ownTotal, 0), 5);
    const limited = setQuantity(1, index.get("regression-parent"), index, "2026-08-31", 1);
    assert.equal(limited[0].quantity, 3);
    assert.equal(limited[0].ownQuantity, 0);
  } finally {
    db.close();
    if (previous === undefined) delete process.env.DATA_DIR; else process.env.DATA_DIR = previous;
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(tmpdir()));
    assert.ok(path.basename(directory).startsWith("monitoring-entry-test-"));
    rmSync(directory, { recursive: true, force: true });
  }
});
