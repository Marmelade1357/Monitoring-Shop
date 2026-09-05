# Abnahme-Checkliste (Phase 9)

Historischer Stand des ersten Redesigns. Für die anschließende Gesamtoptimierung
gelten der [aktuelle Optimierungsplan](frontend-optimierungsplan.md) und der
[neue Abnahmebericht](frontend-optimierung-abnahme.md). Die folgenden Haken
sind keine visuelle Freigabe der inzwischen weiterentwickelten Oberfläche.

Stand: 05.09.2026 · Branch `feature/ui-redesign` · Grundlage: Abschnitt 9 aus
[frontend-redesign-plan.md](frontend-redesign-plan.md)

Die Liste hält fest, was beim Politur-Durchgang geprüft wurde, was dabei geändert
wurde und was nur am laufenden Gerät bzw. im Browser abschließend bewertet werden
kann. „Geprüft" heißt: am Code nachvollzogen (Suche über alle Komponenten), nicht
per Screenshot geraten.

## Ergebnis der Prüfung

| # | Kriterium | Status | Anmerkung |
|---|---|---|---|
| 1 | Keine Emojis als Icons, einheitliche Lucide-Icons | erfüllt | Volltextsuche über `src` findet keine Emoji-Zeichen; alle Icons kommen aus `lucide-react` mit Standard-Strichstärke (Ausnahme bewusst: `+` im Stepper mit `strokeWidth 2.5`). |
| 2 | Touch-Ziele ≥ 44 px, Hover 150–300 ms, Fokusringe sichtbar | erfüllt | Stepper 48 px, Bottom-Nav 64 px hoch, Sheet-Kacheln 48 px, Farbschema-Umschalter 44 px. Buttons in Werkzeugleisten sind mobil `h-9` und werden erst ab `md` kompakter. Übergänge laufen über die shadcn-Defaults (150 ms). Fokus: `outline-ring/50` global plus `focus-visible:ring-3` an den Bausteinen. |
| 3 | Kontrast ≥ 4,5:1 (Text) / 3:1 (UI) in beiden Themes | erfüllt (Tokens) | Palette in `src/index.css` wurde in Phase 1 gegen AA gerechnet (Magenta `#E20074` auf Weiß = 4,68:1; im Dark Theme heller Magenta-Ton). Komponenten benutzen ausschließlich semantische Tokens. Endgültige Messung: siehe „Offen". |
| 4 | Jedes Input mit sichtbarem Label oder `aria-label`, Fehler am Feld | erfüllt | Alle `Input`/`InputGroupInput`/Zahlenzellen tragen Label oder `aria-label`; Formulare (Login, Registrierung, Benutzer, Produkte, Passwort) melden Fehler über `react-hook-form` + zod direkt am Feld. |
| 5 | Lade-, Leer- und Fehlerzustand je Datenansicht | erfüllt | Jede Seite hat Skeleton (`TableSkeleton`/`CardGridSkeleton`/`PageSkeleton`), `ErrorState` mit „Erneut versuchen" und einen `EmptyState`. Die Kontaktliste im Chat lebt vom Socket-Kontext und hat einen eigenen Leertext. |
| 6 | Kein horizontaler Seitenscroll bei 375/768/1024/1440 px | erfüllt | Breite Tabellen (`min-w-[880px]`, `min-w-[840px]`, `min-w-[640px]`) liegen alle in eigenen `overflow-auto`-Containern; die KPI-Leiste scrollt mobil in sich. Der Vollbild-Zoom-Dialog nutzt jetzt `w-full` statt `w-screen` – `100vw` rechnet auf Desktop die Scrollbar mit und hätte die Seite um deren Breite überstehen lassen. |
| 7 | `prefers-reduced-motion` respektiert | erfüllt | Globale Regel in `src/index.css` setzt Animations- und Transition-Dauer auf 0,01 ms; der Zoom-Dialog schaltet seine Transform-Transition zusätzlich per `motion-reduce:` ab. |
| 8 | Tastatur: komplette Bedienung inkl. Grid, Dialoge mit Fokusfalle + ESC | erfüllt | Dialoge/Sheets/Popover kommen von Radix (Fokusfalle, ESC, Rückgabe des Fokus). Neu: Sprunglink „Zum Inhalt springen" als erster Tab-Stopp, `<main id="hauptinhalt">`. Der Zoom-Bereich ist fokussierbar und versteht `+`, `−`, `0` sowie die Pfeiltasten. |
| 9 | Farbe nie alleiniger Bedeutungsträger | erfüllt | Speicherzustände tragen Text („Speichert…", „Gespeichert"), Online-Punkte ein `aria-label`, Ziel-Zustände zusätzlich Zahl und Prozentwert. |
| 10 | Semantische Tokens statt Roh-Hex in Komponenten | erfüllt | Keine Hex-Werte in `src/features`/`src/components` außerhalb von `index.css`; einzige Ausnahme sind die Avatar-Farben, die bewusst aus der Tailwind-Palette kommen. |
| 11 | `docker compose up --build` läuft durch, PWA-Manifest aktualisiert | teils | Manifest auf die neuen Token-Farben gesetzt (`#fafafa`) und um `description`, `lang`, `scope` ergänzt; `display` bleibt laut Entscheidung 14 `browser`. `package-lock.json` ist synchron, das `npm ci` im Dockerfile läuft also durch. Der komplette Container-Build ist offen (siehe unten). |

## Änderungen in Phase 9

- Sprunglink „Zum Inhalt springen" in der App-Shell, `<main>` bekommt `id` und `tabIndex={-1}`.
- Vollbild-Zoom-Dialog randlos ohne `100vw` (keine Überbreite neben der Scrollbar).
- `manifest.json`: Farben auf die neuen Tokens, dazu `description`, `lang`, `dir`, `scope`.
- `index.html`: `meta description`.
- README auf den neuen Stand gebracht (Seiten, Frontend-Struktur, Skripte).

## Offen – braucht Browser bzw. laufende Umgebung

- **axe-Audit** in hellem und dunklem Theme über alle Seiten.
- **Lighthouse** (Performance/Best Practices/SEO) auf dem gebauten Bundle.
- **Kontrastmessung** der finalen Zusammenstellungen (Badges auf getönten Flächen).
- **`docker compose up --build`**: beim Durchgang lief Docker Desktop nicht, der
  Build konnte deshalb nicht gestartet werden. Geprüft wurde stattdessen, dass
  `npm ci` mit dem eingecheckten Lockfile durchläuft und `npm run build` – der
  Befehl aus dem Dockerfile – fehlerfrei ist.
- **Gerätetest** auf einem echten Telefon (Safe-Area, Pinch-Zoom im Bildviewer).
