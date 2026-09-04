import { useEffect, useMemo, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth-context";
import TopNav from "./components/TopNav";
import { remainingWorkdaysToQuarterEnd } from "./holidays";
import { getStoredTheme, resolveIsDark, toggleTheme } from "./theme";
import Login from "./pages/Login";
import MyWeek from "./pages/MyWeek";
import WeekMonitoring from "./pages/WeekMonitoring";
import Provisionierung from "./pages/Provisionierung";
import Chat from "./pages/Chat";
import Admin from "./pages/Admin";
import Breakdown from "./pages/Breakdown";

function QuarterBadge() {
  // Verbleibende Werktage (Mo-Sa, ohne NRW-Feiertage) bis zum Quartalsende - einmal
  // pro Seitenaufruf berechnet, ändert sich erst am nächsten Tag. Bewusst prominent
  // platziert (große Zahl) statt als kleine Nebeninfo - das ist für den Tagesbetrieb im
  // Shop eine der wichtigsten Kennzahlen überhaupt.
  const { count, quarterEndIso, quarter } = useMemo(() => remainingWorkdaysToQuarterEnd(new Date()), []);
  const endLabel = new Date(quarterEndIso + "T00:00:00").toLocaleDateString("de-AT", { day: "2-digit", month: "2-digit" });
  return (
    <div className="quarter-badge">
      <strong>{count}</strong>
      <span>Werktage bis Quartalsende</span>
      <span className="quarter-badge-detail">
        {quarter} · bis {endLabel}
      </span>
    </div>
  );
}

// Zeigt Mond/Sonne je nachdem, was gerade sichtbar ist (explizite Wahl oder System-
// Präferenz bei "system"), und reagiert live auf System-Umschaltungen, solange keine
// eigene Wahl gespeichert ist.
function ThemeToggle() {
  const [isDark, setIsDark] = useState(() => resolveIsDark(getStoredTheme()));

  useEffect(() => {
    if (getStoredTheme() !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = () => setIsDark(mq.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  function handleClick() {
    setIsDark(resolveIsDark(toggleTheme(getStoredTheme())));
  }

  return (
    <button
      className="btn btn-secondary btn-sm"
      onClick={handleClick}
      title={isDark ? "Helles Farbschema" : "Dunkles Farbschema"}
      aria-label={isDark ? "Helles Farbschema aktivieren" : "Dunkles Farbschema aktivieren"}
    >
      {isDark ? "☀️" : "🌙"}
    </button>
  );
}

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  const { user, logout } = useAuth();
  return (
    <div className="app-shell">
      <div className="top-bar">
        <div>
          <h1>{title}</h1>
          <QuarterBadge />
        </div>
        <div className="user-pill">
          <span>{user?.displayName}</span>
          <ThemeToggle />
          <button className="btn btn-secondary btn-sm" onClick={logout}>
            Abmelden
          </button>
        </div>
      </div>
      <TopNav />
      {children}
    </div>
  );
}

export default function App() {
  const { user, loading } = useAuth();

  if (loading) return <div className="loading-screen">Lädt…</div>;

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      {!user && <Route path="*" element={<Navigate to="/login" replace />} />}
      {user && (
        <>
          <Route
            path="/"
            element={
              <Shell title="Aktuelle Absätze">
                <MyWeek />
              </Shell>
            }
          />
          <Route
            path="/history"
            element={
              <Shell title="Wochenmonitoring">
                <WeekMonitoring />
              </Shell>
            }
          />
          <Route
            path="/provisionierung"
            element={
              <Shell title="Provisionierung">
                <Provisionierung />
              </Shell>
            }
          />
          <Route
            path="/chat"
            element={
              <Shell title="Chat">
                <Chat />
              </Shell>
            }
          />
          {user.role === "admin" && (
            <Route
              path="/breakdown"
              element={
                <Shell title="Aufschlüsselung">
                  <Breakdown />
                </Shell>
              }
            />
          )}
          {user.role === "admin" && (
            <Route
              path="/admin"
              element={
                <Shell title="Admin">
                  <Admin />
                </Shell>
              }
            />
          )}
          <Route path="*" element={<Navigate to="/" replace />} />
        </>
      )}
    </Routes>
  );
}
