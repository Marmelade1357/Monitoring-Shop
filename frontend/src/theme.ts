export type ThemeChoice = "light" | "dark" | "system";

const STORAGE_KEY = "monitoring-shop-theme";

// Liest die gespeicherte Wahl (falls vorhanden), sonst "system" - dann entscheidet
// automatisch die Betriebssystem-/Browser-Einstellung (prefers-color-scheme) via CSS.
export function getStoredTheme(): ThemeChoice {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === "light" || raw === "dark") return raw;
  } catch {
    // localStorage kann in seltenen Fällen (privater Modus etc.) blockiert sein - dann
    // einfach bei "system" bleiben, statt die App abstürzen zu lassen.
  }
  return "system";
}

// Setzt das data-theme-Attribut auf <html>. "system" entfernt das Attribut komplett,
// damit die @media(prefers-color-scheme)-Regel in styles.css wieder greift.
export function applyTheme(theme: ThemeChoice) {
  const root = document.documentElement;
  if (theme === "system") {
    root.removeAttribute("data-theme");
  } else {
    root.setAttribute("data-theme", theme);
  }
}

export function setTheme(theme: ThemeChoice) {
  try {
    if (theme === "system") {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, theme);
    }
  } catch {
    // s.o. - Speichern ist ein Nice-to-have, kein Muss.
  }
  applyTheme(theme);
}

// Ermittelt, ob die App gerade tatsächlich dunkel dargestellt wird (explizite Wahl
// oder System-Präferenz bei "system") - für den Toggle-Button-Icon/Text nötig.
export function resolveIsDark(theme: ThemeChoice): boolean {
  if (theme === "dark") return true;
  if (theme === "light") return false;
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

// Schaltet einfach zwischen hell und dunkel um (system wird dabei zur jeweils
// aktuell sichtbaren Variante "aufgelöst" und dann explizit gesetzt).
export function toggleTheme(current: ThemeChoice): ThemeChoice {
  const next: ThemeChoice = resolveIsDark(current) ? "light" : "dark";
  setTheme(next);
  return next;
}
