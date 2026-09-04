// Server-Zeitzone: wichtig für "welcher Tag/welche Kalenderwoche ist heute" (Wochenziele,
// Tagesansicht). Falls nicht schon von außen gesetzt (z.B. TZ in docker-compose.yml),
// hier als Fallback auf die Zeitzone des Shops setzen statt UTC zu verwenden.
process.env.TZ = process.env.TZ || "Europe/Berlin";

const express = require("express");
const cors = require("cors");

require("./db"); // Migration + Seed laufen beim Import

const authRoutes = require("./routes/auth");
const entriesRoutes = require("./routes/entries");
const weekRoutes = require("./routes/week");
const adminRoutes = require("./routes/admin");
const provisionierungRoutes = require("./routes/provisionierung");

const app = express();
app.use(cors());
app.use(express.json());

app.get("/api/health", (req, res) => res.json({ ok: true }));

app.use("/api/auth", authRoutes);
app.use("/api/entries", entriesRoutes);
app.use("/api/week", weekRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/provisionierung", provisionierungRoutes);

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Interner Serverfehler." });
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
  console.log(`Monitoring-Shop-Backend läuft auf Port ${PORT}`);
});
