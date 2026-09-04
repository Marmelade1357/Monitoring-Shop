import { FormEvent, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth";
import { api } from "@/lib/api";

export default function Login() {
  const { user, login } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");

  if (user) return <Navigate to="/" replace />;

  return (
    <div className="login-page">
      {mode === "login" ? (
        <LoginForm onSwitchToRegister={() => setMode("register")} login={login} />
      ) : (
        <RegisterForm onSwitchToLogin={() => setMode("login")} />
      )}
    </div>
  );
}

function LoginForm({
  onSwitchToRegister,
  login,
}: {
  onSwitchToRegister: () => void;
  login: (username: string, password: string) => Promise<void>;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(username.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login fehlgeschlagen.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="login-card" onSubmit={onSubmit}>
      <h1>Absatz-Monitoring</h1>
      <p className="sub">Melde dich mit deinem persönlichen Konto an.</p>

      <label htmlFor="username">Benutzername</label>
      <input
        id="username"
        type="text"
        autoComplete="username"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        required
      />

      <label htmlFor="password">Passwort</label>
      <input
        id="password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
      />

      {error && <p className="error-text">{error}</p>}

      <button className="btn btn-primary" type="submit" disabled={busy}>
        {busy ? "Anmelden…" : "Anmelden"}
      </button>

      <button
        type="button"
        className="btn btn-secondary"
        style={{ width: "100%", marginTop: 10 }}
        onClick={onSwitchToRegister}
      >
        Neu hier? Konto registrieren
      </button>
    </form>
  );
}

function RegisterForm({ onSwitchToLogin }: { onSwitchToLogin: () => void }) {
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== passwordConfirm) {
      setError("Passwörter stimmen nicht überein.");
      return;
    }
    setBusy(true);
    try {
      await api.post("/auth/register", {
        username: username.trim(),
        displayName: displayName.trim(),
        password,
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registrierung fehlgeschlagen.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="login-card">
        <h1>Fast geschafft</h1>
        <p className="sub">
          Dein Konto wurde angelegt und wartet jetzt auf Freischaltung durch den Admin. Sobald das erledigt
          ist, kannst du dich mit deinem Benutzernamen und Passwort anmelden.
        </p>
        <button className="btn btn-primary" onClick={onSwitchToLogin}>
          Zurück zum Login
        </button>
      </div>
    );
  }

  return (
    <form className="login-card" onSubmit={onSubmit}>
      <h1>Konto registrieren</h1>
      <p className="sub">Ein Admin muss dein Konto danach noch freischalten.</p>

      <label htmlFor="reg-name">Name</label>
      <input
        id="reg-name"
        type="text"
        value={displayName}
        onChange={(e) => setDisplayName(e.target.value)}
        required
      />

      <label htmlFor="reg-username">Benutzername (Login)</label>
      <input
        id="reg-username"
        type="text"
        autoComplete="username"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        required
      />

      <label htmlFor="reg-password">Passwort</label>
      <input
        id="reg-password"
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
        minLength={4}
      />

      <label htmlFor="reg-password2">Passwort wiederholen</label>
      <input
        id="reg-password2"
        type="password"
        autoComplete="new-password"
        value={passwordConfirm}
        onChange={(e) => setPasswordConfirm(e.target.value)}
        required
        minLength={4}
      />

      {error && <p className="error-text">{error}</p>}

      <button className="btn btn-primary" type="submit" disabled={busy}>
        {busy ? "Registrieren…" : "Registrieren"}
      </button>

      <button
        type="button"
        className="btn btn-secondary"
        style={{ width: "100%", marginTop: 10 }}
        onClick={onSwitchToLogin}
      >
        Zurück zum Login
      </button>
    </form>
  );
}
