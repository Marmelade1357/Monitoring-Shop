const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

test("provision text is admin maintained and tied to the exact published image", async () => {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "monitoring-provision-test-"));
  process.env.JWT_SECRET = "isolated-provision-test-secret";
  process.env.INITIAL_ADMIN_PASSWORD = "test-only-password";
  const express = require("express");
  const db = require("../src/db");
  const { issueToken } = require("../src/auth");
  const app = express();
  app.use(express.json());
  app.use("/api/provisionierung", require("../src/routes/provisionierung"));
  const server = await new Promise((resolve) => { const listening = app.listen(0, "127.0.0.1", () => resolve(listening)); });
  const base = `http://127.0.0.1:${server.address().port}/api/provisionierung/text`;
  const token = (role) => issueToken({ id: 1, username: "test", role, display_name: "Test" });
  const read = () => fetch(base, { headers: { Authorization: `Bearer ${token("employee")}` } });
  const put = (role, body) => fetch(base, { method: "PUT", headers: { Authorization: `Bearer ${token(role)}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  try {
    assert.equal((await fetch(base)).status, 401);
    assert.equal((await put("employee", { text: "test" })).status, 403);
    db.prepare("INSERT INTO provisionierung_image (id, mime, data) VALUES (1, 'image/png', ?)").run(Buffer.from("first-image"));
    const initial = await (await read()).json();
    assert.equal(initial.text, "");
    assert.equal((await put("admin", { text: "Betrag: 10 Euro", imageHash: initial.imageHash })).status, 200);
    assert.equal((await (await read()).json()).text, "Betrag: 10 Euro");
    assert.equal((await put("admin", { text: "x".repeat(50001), imageHash: initial.imageHash })).status, 400);
    db.prepare("UPDATE provisionierung_image SET data = ? WHERE id = 1").run(Buffer.from("replacement-image"));
    const replacement = await (await read()).json();
    assert.equal(replacement.text, "");
    assert.notEqual(replacement.imageHash, initial.imageHash);
    assert.equal((await put("admin", { text: "Stale text", imageHash: initial.imageHash })).status, 409);
    assert.equal((await put("admin", { text: "Aktueller Betrag: 12 Euro", imageHash: replacement.imageHash })).status, 200);
    assert.equal((await (await read()).json()).text, "Aktueller Betrag: 12 Euro");
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    db.close();
    const testDirectory = path.resolve(process.env.DATA_DIR);
    assert.equal(path.dirname(testDirectory), path.resolve(os.tmpdir()));
    assert.ok(path.basename(testDirectory).startsWith("monitoring-provision-test-"));
    fs.rmSync(testDirectory, { recursive: true, force: true });
  }
});
