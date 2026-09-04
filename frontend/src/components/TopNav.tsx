import { NavLink } from "react-router-dom";
import { useAuth } from "../auth-context";

// Desktop-Ansicht: horizontale Tab-Leiste unter dem Titel statt der früheren
// Handy-typischen Bottom-Nav.
export default function TopNav() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <nav className="top-nav">
      <NavLink to="/" end className={({ isActive }) => (isActive ? "active" : "")}>
        Meine Woche
      </NavLink>
      <NavLink to="/history" className={({ isActive }) => (isActive ? "active" : "")}>
        Wochenmonitoring
      </NavLink>
      <NavLink to="/provisionierung" className={({ isActive }) => (isActive ? "active" : "")}>
        Provisionierung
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
