const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const { createHash } = require("node:crypto");
const jwt = require("jsonwebtoken");

test("plan text belongs to exact image bytes and only admins may publish it", { timeout: 20000 }, async (t) => {
  const dataDir = mkdtempSync(path.join(tmpdir(), "monitoring-plan-test-"));
  const port = 29000 + Math.floor(Math.random() * 10000);
  const secret = "isolated-plan-regression-test";
  const server = spawn(process.execPath, [path.resolve(__dirname, "../src/server.js")], {
    env: { ...process.env, DATA_DIR: dataDir, PORT: String(port), JWT_SECRET: secret, INITIAL_ADMIN_PASSWORD: "test-only-password" },
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  t.after(async () => {
    if (server.exitCode === null) {
      const exited = new Promise((resolve) => server.once("exit", resolve));
      server.kill();
      await exited;
    }
    rmSync(dataDir, { recursive: true, force: true });
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.once("exit", (code) => reject(new Error(`Test server exited: ${code}`)));
    server.stdout.on("data", (chunk) => { if (String(chunk).includes("Backend")) resolve(); });
  });
  const admin = jwt.sign({ sub: 1, role: "admin" }, secret);
  const employee = jwt.sign({ sub: 1, role: "employee" }, secret);
  const base = `http://127.0.0.1:${port}/api`;
  const call = (route, token = admin, options = {}) => fetch(`${base}${route}`, {
    ...options, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers },
  });
  const putText = (text, imageHash, token = admin) => call("/provisionierung/text", token, {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, imageHash }),
  });
  assert.equal((await call("/provisionierung/text", null)).status, 401);
  assert.equal((await putText("Not allowed", "unknown", employee)).status, 403);
  assert.equal((await putText("No image yet", null)).status, 400);
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN1cAAAAASUVORK5CYII=", "base64");
  const upload = (body) => call("/admin/provisionierung", admin, { method: "PUT", headers: { "Content-Type": "image/png" }, body });
  assert.equal((await upload(png)).status, 200);
  const hash = createHash("sha256").update(png).digest("hex");
  assert.equal((await call("/provisionierung")).headers.get("X-Image-Hash"), hash);
  assert.equal((await putText("Accessible plan content", hash)).status, 200);
  assert.equal((await (await call("/provisionierung/text", employee)).json()).text, "Accessible plan content");
  assert.equal((await putText("stale", "different-hash")).status, 409);
  assert.equal((await upload(Buffer.concat([png, Buffer.from([0])]))).status, 200);
  const replaced = await (await call("/provisionierung/text")).json();
  assert.notEqual(replaced.imageHash, hash);
  assert.equal(replaced.text, "");
  assert.equal((await putText("Old image draft", hash)).status, 409);
});
