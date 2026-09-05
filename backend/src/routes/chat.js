const express = require("express");
const db = require("../db");
const { requireAuth } = require("../auth");
const { isOnline } = require("../presence");

const router = express.Router();
router.use(requireAuth);

// Wie viel Historie beim Öffnen einer Konversation geladen wird - für ein kleines Team
// reicht ein fester Rahmen ohne extra Paginierung völlig aus.
const HISTORY_LIMIT = 200;

// peerId 0 = Team-Kanal (siehe chat_reads-Kommentar in db.js), sonst die User-ID der
// Direktnachricht.
function unreadCountFor(userId, peerId) {
  const read = db.prepare("SELECT last_read_message_id AS n FROM chat_reads WHERE user_id = ? AND peer_id = ?").get(userId, peerId);
  const lastRead = read ? read.n : 0;
  if (peerId === 0) {
    return db
      .prepare("SELECT COUNT(*) AS n FROM chat_messages WHERE recipient_id IS NULL AND id > ? AND sender_id != ?")
      .get(lastRead, userId).n;
  }
  return db
    .prepare(
      `SELECT COUNT(*) AS n FROM chat_messages
       WHERE ((sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)) AND id > ? AND sender_id != ?`
    )
    .get(peerId, userId, userId, peerId, lastRead, userId).n;
}

// Kontaktliste: Team-Kanal + alle anderen aktiven Nutzer, je mit Online-Status und
// Anzahl ungelesener Nachrichten (serverseitig aus chat_reads berechnet, funktioniert
// dadurch geräteübergreifend statt nur lokal im Browser).
router.get("/contacts", (req, res) => {
  const me = req.user.sub;
  const users = db
    .prepare("SELECT id, username, display_name, role FROM users WHERE active = 1 AND id != ? ORDER BY display_name")
    .all(me);
  res.json({
    team: { unreadCount: unreadCountFor(me, 0) },
    users: users.map((u) => ({
      id: u.id,
      username: u.username,
      displayName: u.display_name,
      role: u.role,
      online: isOnline(u.id),
      unreadCount: unreadCountFor(me, u.id),
    })),
  });
});

router.get("/team", (req, res) => {
  const rows = db
    .prepare(
      `SELECT m.id, m.sender_id AS senderId, u.display_name AS senderName, m.recipient_id AS recipientId,
              m.body, m.created_at AS createdAt,
              (SELECT client_message_id FROM chat_send_receipts WHERE message_id = m.id) AS clientMessageId
       FROM chat_messages m JOIN users u ON u.id = m.sender_id
       WHERE m.recipient_id IS NULL
       ORDER BY m.id DESC LIMIT ?`
    )
    .all(HISTORY_LIMIT);
  res.json({ messages: rows.reverse() });
});

router.get("/dm/:userId", (req, res) => {
  const me = req.user.sub;
  const peerId = Number(req.params.userId);
  if (!peerId || peerId === me) return res.status(400).json({ error: "Ungültige Konversation." });
  const peer = db.prepare("SELECT id FROM users WHERE id = ?").get(peerId);
  if (!peer) return res.status(404).json({ error: "Nutzer nicht gefunden." });

  const rows = db
    .prepare(
      `SELECT m.id, m.sender_id AS senderId, u.display_name AS senderName, m.recipient_id AS recipientId,
              m.body, m.created_at AS createdAt,
              (SELECT client_message_id FROM chat_send_receipts WHERE message_id = m.id) AS clientMessageId
       FROM chat_messages m JOIN users u ON u.id = m.sender_id
       WHERE (m.sender_id = ? AND m.recipient_id = ?) OR (m.sender_id = ? AND m.recipient_id = ?)
       ORDER BY m.id DESC LIMIT ?`
    )
    .all(me, peerId, peerId, me, HISTORY_LIMIT);
  res.json({ messages: rows.reverse() });
});

// Markiert eine Konversation als (bis jetzt) gelesen - vom Frontend aufgerufen, sobald
// eine Konversation geöffnet bzw. eine neue Nachricht darin sichtbar wird.
router.post("/read", (req, res) => {
  const me = req.user.sub;
  const peerId = Number(req.body?.peerId) || 0;
  if (peerId !== 0) {
    const peer = db.prepare("SELECT id FROM users WHERE id = ?").get(peerId);
    if (!peer) return res.status(404).json({ error: "Nutzer nicht gefunden." });
  }

  const latestId =
    peerId === 0
      ? db.prepare("SELECT COALESCE(MAX(id),0) AS n FROM chat_messages WHERE recipient_id IS NULL").get().n
      : db
          .prepare(
            `SELECT COALESCE(MAX(id),0) AS n FROM chat_messages
             WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)`
          )
          .get(me, peerId, peerId, me).n;

  // Only acknowledge messages the client has actually displayed. The optional
  // bound keeps the endpoint backwards compatible with older clients.
  const requestedId = Number(req.body?.lastMessageId);
  const lastId = Number.isSafeInteger(requestedId) && requestedId >= 0 ? Math.min(latestId, requestedId) : latestId;
  db.prepare(
    `INSERT INTO chat_reads (user_id, peer_id, last_read_message_id) VALUES (?, ?, ?)
     ON CONFLICT(user_id, peer_id) DO UPDATE SET last_read_message_id = MAX(last_read_message_id, excluded.last_read_message_id)`
  ).run(me, peerId, lastId);
  res.json({ ok: true, lastReadMessageId: lastId });
});

module.exports = router;
