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
const appAktivierungRoutes = require("./routes/appAktivierung");
const wochenplanRoutes = require("./routes/wochenplan");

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
app.use("/api/app-aktivierung", appAktivierungRoutes);
app.use("/api/wochenplan", wochenplanRoutes);

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  // express.raw()/express.json() werfen das bei ueberschrittenem `limit` (siehe
  // PROVISIONIERUNG_MAX_BYTES) - ohne diesen Zweig kaeme ein nichtssagender 500er statt
  // einer Meldung, die erklaert, woran der Upload tatsaechlich gescheitert ist.
  if (err && err.type === "entity.too.large") {
    return res.status(413).json({ error: "Die Datei ist zu groß. Maximal 8 MB." });
  }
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
          m.body, m.created_at AS createdAt,
          (SELECT client_message_id FROM chat_send_receipts WHERE message_id = m.id) AS clientMessageId
   FROM chat_messages m JOIN users u ON u.id = m.sender_id
   WHERE m.id = ?`
);
const getActiveUser = db.prepare("SELECT id, display_name, role, active FROM users WHERE id = ?");
const getRawMessage = db.prepare("SELECT id, sender_id AS senderId, recipient_id AS recipientId FROM chat_messages WHERE id = ?");
const deleteMessage = db.prepare("DELETE FROM chat_messages WHERE id = ?");
const getSendReceipt = db.prepare("SELECT message_id FROM chat_send_receipts WHERE sender_id = ? AND client_message_id = ?");
const insertSendReceipt = db.prepare("INSERT INTO chat_send_receipts (sender_id, client_message_id, message_id) VALUES (?, ?, ?)");
const saveMessage = db.transaction((senderId, recipientId, body, clientMessageId) => {
  const receipt = clientMessageId && getSendReceipt.get(senderId, clientMessageId);
  if (receipt) {
    const message = getMessageWithSender.get(receipt.message_id);
    if (!message) return { error: "Diese Nachricht wurde bereits gesendet und gelöscht." };
    if (message.body !== body || message.recipientId !== recipientId) return { error: "Ungültige Wiederholung einer Nachricht." };
    return { message, repeated: true };
  }
  const info = insertMessage.run(senderId, recipientId, body);
  if (clientMessageId) insertSendReceipt.run(senderId, clientMessageId, info.lastInsertRowid);
  return { message: getMessageWithSender.get(info.lastInsertRowid), repeated: false };
});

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
      const clientMessageId = payload?.clientMessageId ?? null;
      if (clientMessageId !== null && (typeof clientMessageId !== "string" || !/^[a-zA-Z0-9-]{16,80}$/.test(clientMessageId))) {
        return ack?.({ error: "Ungültige Nachrichtenkennung." });
      }
      if (!body) return ack?.({ error: "Nachricht darf nicht leer sein." });
      if (body.length > MAX_MESSAGE_LENGTH) return ack?.({ error: "Nachricht ist zu lang." });

      if (recipientId) {
        if (recipientId === socket.userId) return ack?.({ error: "Nicht an sich selbst sendbar." });
        const recipient = getActiveUser.get(recipientId);
        if (!recipient || !recipient.active) return ack?.({ error: "Empfänger nicht gefunden." });
      }

      const result = saveMessage(socket.userId, recipientId, body, clientMessageId);
      if (result.error) return ack?.({ error: result.error });
      const { message } = result;
      if (result.repeated) return ack?.({ ok: true, message });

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
