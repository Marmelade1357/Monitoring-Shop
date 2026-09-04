import { NavLink } from "react-router-dom";
import { useAuth } from "../auth-context";
import { useChat } from "../chat-context";

// Desktop-Ansicht: horizontale Tab-Leiste unter dem Titel statt der früheren
// Handy-typischen Bottom-Nav.
export default function TopNav() {
  const { user } = useAuth();
  const { totalUnread } = useChat();
  if (!user) return null;
  return (
    <nav className="top-nav">
      <NavLink to="/" end className={({ isActive }) => (isActive ? "active" : "")}>
        Aktuelle Absätze
      </NavLink>
      <NavLink to="/history" className={({ isActive }) => (isActive ? "active" : "")}>
        Wochenmonitoring
      </NavLink>
      <NavLink to="/provisionierung" className={({ isActive }) => (isActive ? "active" : "")}>
        Provisionierung
      </NavLink>
      <NavLink to="/chat" className={({ isActive }) => (isActive ? "active" : "")}>
        Chat{totalUnread > 0 && <span className="nav-badge">{totalUnread > 99 ? "99+" : totalUnread}</span>}
      </NavLink>
      {user.role === "admin" && (
        <NavLink to="/breakdown" className={({ isActive }) => (isActive ? "active" : "")}>
          Aufschlüsselung
        </NavLink>
      )}
      {user.role === "admin" && (
        <NavLink to="/admin" className={({ isActive }) => (isActive ? "active" : "")}>
          Admin
        </NavLink>
      )}
    </nav>
  );
}
