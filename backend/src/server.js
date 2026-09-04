// Server-Zeitzone: wichtig für "welcher Tag/welche Kalenderwoche ist heute" (Wochenziele,
// Tagesansicht). Falls nicht schon von außen gesetzt (z.B. TZ in docker-compose.yml),
// hier als Fallback auf die Zeitzone des Shops setzen statt UTC zu verwenden.
process.env.TZ = process.env.TZ || "Europe/Berlin";

const http = require("http");
const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const { Server: SocketIoServer } = require("socket.io");

const db = require("./db"); // Migration + Seed laufen beim Import
const { JWT_SECRET } = require("./auth");
const { markOnline, markOffline, onlineUserIds } = require("./presence");
const { setIo } = require("./liveEvents");

const authRoutes = require("./routes/auth");
const entriesRoutes = require("./routes/entries");
const weekRoutes = require("./routes/week");
const adminRoutes = require("./routes/admin");
const provisionierungRoutes = require("./routes/provisionierung");
const chatRoutes = require("./routes/chat");

const app = express();
app.use(cors());
app.use(express.json());

app.get("/api/health", (req, res) => res.json({ ok: true }));

app.use("/api/auth", authRoutes);
app.use("/api/entries", entriesRoutes);
app.use("/api/week", weekRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/provisionierung", provisionierungRoutes);
app.use("/api/chat", chatRoutes);

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Interner Serverfehler." });
});

// Chat läuft über WebSockets (Socket.IO) statt über Polling - dafür braucht express ein
// eigenes http.Server statt app.listen() direkt, damit Socket.IO sich an denselben Port
// anhängen kann (kein zweiter Port/Container nötig).
const server = http.createServer(app);
const io = new SocketIoServer(server, {
  // Kein eigenes CORS-Problem im normalen Betrieb (nginx/Caddy reichen alles über denselben
  // Origin durch), aber im lokalen Dev-Betrieb (Vite auf einem anderen Port) sonst blockiert.
  cors: { origin: true },
});
// Routen können ab jetzt Live-Events (z.B. week:changed) an alle Clients schicken.
setIo(io);

const MAX_MESSAGE_LENGTH = 2000;

const insertMessage = db.prepare(
  "INSERT INTO chat_messages (sender_id, recipient_id, body) VALUES (?, ?, ?)"
);
const getMessageWithSender = db.prepare(
  `SELECT m.id, m.sender_id AS senderId, u.display_name AS senderName, m.recipient_id AS recipientId,
          m.body, m.created_at AS createdAt
   FROM chat_messages m JOIN users u ON u.id = m.sender_id
   WHERE m.id = ?`
);
const getActiveUser = db.prepare("SELECT id, display_name, role, active FROM users WHERE id = ?");
const getRawMessage = db.prepare("SELECT id, sender_id AS senderId, recipient_id AS recipientId FROM chat_messages WHERE id = ?");
const deleteMessage = db.prepare("DELETE FROM chat_messages WHERE id = ?");

// Socket-Verbindungen per JWT authentifizieren - dasselbe Token wie für die normalen
// REST-Aufrufe, wird beim Verbindungsaufbau einmalig mitgeschickt (kein erneuter Login).
io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error("Nicht angemeldet."));
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = getActiveUser.get(payload.sub);
    if (!user || !user.active) return next(new Error("Konto nicht mehr aktiv."));
    socket.userId = user.id;
    socket.displayName = user.display_name;
    next();
  } catch (e) {
    next(new Error("Sitzung abgelaufen, bitte erneut anmelden."));
  }
});

function broadcastPresence() {
  io.emit("chat:presence", { onlineUserIds: onlineUserIds() });
}

io.on("connection", (socket) => {
  markOnline(socket.userId, socket.id);
  broadcastPresence();

  socket.on("chat:send", (payload, ack) => {
    try {
      const body = String(payload?.body || "").trim();
      const recipientId = payload?.recipientId ? Number(payload.recipientId) : null;
      if (!body) return ack?.({ error: "Nachricht darf nicht leer sein." });
      if (body.length > MAX_MESSAGE_LENGTH) return ack?.({ error: "Nachricht ist zu lang." });

      if (recipientId) {
        if (recipientId === socket.userId) return ack?.({ error: "Nicht an sich selbst sendbar." });
        const recipient = getActiveUser.get(recipientId);
        if (!recipient || !recipient.active) return ack?.({ error: "Empfänger nicht gefunden." });
      }

      const info = insertMessage.run(socket.userId, recipientId, body);
      const message = getMessageWithSender.get(info.lastInsertRowid);

      if (recipientId) {
        // Direktnachricht: nur an alle Verbindungen von Sender + Empfänger zustellen.
        io.to(`user:${recipientId}`).to(`user:${socket.userId}`).emit("chat:message", message);
      } else {
        // Team-Kanal: an alle verbundenen Clients.
        io.emit("chat:message", message);
      }
      ack?.({ ok: true, message });
    } catch (e) {
      console.error("chat:send fehlgeschlagen:", e);
      ack?.({ error: "Nachricht konnte nicht gesendet werden." });
    }
  });

  // Nachricht löschen - nur der Absender selbst darf das (serverseitig geprüft, der
  // Lösch-Button im Frontend wird zwar nur bei eigenen Nachrichten angezeigt, aber das
  // ersetzt keine echte Berechtigungsprüfung hier).
  socket.on("chat:delete", (payload, ack) => {
    try {
      const id = Number(payload?.id);
      if (!id) return ack?.({ error: "Ungültige Nachricht." });
      const message = getRawMessage.get(id);
      if (!message) return ack?.({ error: "Nachricht wurde bereits gelöscht." });
      if (message.senderId !== socket.userId) {
        return ack?.({ error: "Nur eigene Nachrichten können gelöscht werden." });
      }

      deleteMessage.run(id);

      const deletedPayload = { id, recipientId: message.recipientId };
      if (message.recipientId) {
        io.to(`user:${message.recipientId}`).to(`user:${socket.userId}`).emit("chat:deleted", deletedPayload);
      } else {
        io.emit("chat:deleted", deletedPayload);
      }
      ack?.({ ok: true });
    } catch (e) {
      console.error("chat:delete fehlgeschlagen:", e);
      ack?.({ error: "Nachricht konnte nicht gelöscht werden." });
    }
  });

  // Eigener Raum pro User (statt Socket-ID-Liste selbst zu verwalten) - so lassen sich
  // Direktnachrichten unabhängig von der Anzahl offener Tabs/Geräte gezielt zustellen.
  socket.join(`user:${socket.userId}`);

  socket.on("disconnect", () => {
    const wentOffline = markOffline(socket.userId, socket.id);
    if (wentOffline) broadcastPresence();
  });
});

const PORT = process.env.PORT || 8080;
server.listen(PORT, () => {
  console.log(`Monitoring-Shop-Backend läuft auf Port ${PORT}`);
});
