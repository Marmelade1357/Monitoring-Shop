const { test } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const jwt = require("jsonwebtoken");
const { io } = require("../../frontend/node_modules/socket.io-client");

test("chat acknowledgements are idempotent and read receipts stop at displayed messages", { timeout: 20000 }, async (t) => {
  const dataDir = mkdtempSync(path.join(tmpdir(), "monitoring-chat-test-"));
  const port = 19000 + Math.floor(Math.random() * 10000);
  const secret = "isolated-chat-regression-test";
  const server = spawn(process.execPath, [path.resolve(__dirname, "../src/server.js")], {
    env: { ...process.env, DATA_DIR: dataDir, PORT: String(port), JWT_SECRET: secret, INITIAL_ADMIN_PASSWORD: "test-only-password" },
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const sockets = [];
  t.after(async () => {
    sockets.forEach((socket) => socket.disconnect());
    if (server.exitCode === null) {
      const exited = new Promise((resolve) => server.once("exit", resolve));
      server.kill();
      await exited;
    }
    // The exact isolated directory above is the only cleanup target.
    rmSync(dataDir, { recursive: true, force: true });
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.once("exit", (code) => reject(new Error(`Test server exited: ${code}`)));
    server.stdout.on("data", (chunk) => { if (String(chunk).includes("Backend")) resolve(); });
  });
  const base = `http://127.0.0.1:${port}`;
  const token = jwt.sign({ sub: 1, role: "admin" }, secret);
  const socket = io(base, { auth: { token }, transports: ["websocket"] });
  sockets.push(socket);
  await new Promise((resolve, reject) => { socket.once("connect", resolve); socket.once("connect_error", reject); });
  const emit = (name, body) => new Promise((resolve, reject) => socket.timeout(3000).emit(name, body, (error, ack) => error ? reject(error) : resolve(ack)));
  const request = async (route, body) => {
    const response = await fetch(`${base}/api/chat/${route}`, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
    assert.equal(response.ok, true);
    return response.json();
  };
  const payload = { body: "Retry must not duplicate", recipientId: null, clientMessageId: "request-000000000000001" };
  const first = await emit("chat:send", payload);
  assert.ok(first.ok);
  const retry = await emit("chat:send", payload);
  assert.equal(retry.message.id, first.message.id);
  assert.equal((await request("team")).messages.length, 1);
  assert.equal((await request("team")).messages[0].clientMessageId, payload.clientMessageId);
  const altered = await emit("chat:send", { ...payload, body: "Different content" });
  assert.ok(altered.error);
  const second = await emit("chat:send", { ...payload, clientMessageId: "request-000000000000002", body: "Arrived after reading" });
  assert.ok(second.message.id > first.message.id);
  const read = await request("read", { peerId: 0, lastMessageId: first.message.id });
  assert.equal(read.lastReadMessageId, first.message.id);
  assert.ok((await emit("chat:delete", { id: first.message.id })).ok);
  assert.ok((await emit("chat:send", payload)).error);
  assert.equal((await request("team")).messages.length, 1);
});
