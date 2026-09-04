const express = require("express");
const bcrypt = require("bcryptjs");
const db = require("../db");
const { issueToken, requireAuth } = require("../auth");

const router = express.Router();

router.post("/login", (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: "Benutzername und Passwort erforderlich." });

  const user = db.prepare("SELECT * FROM users WHERE username = ?").get(String(username).trim());
  if (!user || !bcrypt.compareSync(password, user.password_hash))
    return res.status(401).json({ error: "Benutzername oder Passwort falsch." });

  if (!user.active) {
    if (user.pending_approval) {
      return res.status(403).json({ error: "Dein Konto wartet noch auf Freischaltung durch den Admin." });
    }
    return res.status(403).json({ error: "Dieses Konto wurde deaktiviert. Bitte an den Admin wenden." });
  }

  const token = issueToken(user);
  res.json({
    token,
    user: { id: user.id, username: user.username, displayName: user.display_name, role: user.role },
  });
});

// Selbstregistrierung: legt ein NICHT aktives Mitarbeiter-Konto an, das erst nach
// Freischaltung durch den Admin (Admin-Panel → Benutzer) benutzt werden kann.
router.post("/register", (req, res) => {
  const { username, displayName, password } = req.body || {};
  if (!username || !displayName || !password)
    return res.status(400).json({ error: "Name, Benutzername und Passwort erforderlich." });
  if (String(password).length < 4) return res.status(400).json({ error: "Passwort muss mindestens 4 Zeichen haben." });

  const cleanUsername = String(username).trim();
  const exists = db.prepare("SELECT id FROM users WHERE username = ?").get(cleanUsername);
  if (exists) return res.status(409).json({ error: "Dieser Benutzername ist schon vergeben." });

  const hash = bcrypt.hashSync(password, 10);
  db.prepare(
    `INSERT INTO users (username, password_hash, display_name, role, active, pending_approval)
     VALUES (?, ?, ?, 'employee', 0, 1)`
  ).run(cleanUsername, hash, String(displayName).trim());

  res.status(201).json({ ok: true });
});

router.get("/me", requireAuth, (req, res) => {
  const user = db.prepare("SELECT id, username, display_name, role FROM users WHERE id = ?").get(req.user.sub);
  if (!user) return res.status(404).json({ error: "Benutzer nicht gefunden." });
  res.json({ id: user.id, username: user.username, displayName: user.display_name, role: user.role });
});

router.post("/change-password", requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!newPassword || String(newPassword).length < 4)
    return res.status(400).json({ error: "Neues Passwort muss mindestens 4 Zeichen haben." });

  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.sub);
  if (!user) return res.status(404).json({ error: "Benutzer nicht gefunden." });
  if (!bcrypt.compareSync(currentPassword || "", user.password_hash))
    return res.status(401).json({ error: "Aktuelles Passwort ist falsch." });

  const hash = bcrypt.hashSync(newPassword, 10);
  db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hash, user.id);
  res.json({ ok: true });
});

module.exports = router;
