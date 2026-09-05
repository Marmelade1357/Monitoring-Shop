# Frontend-Redesign: Absatz-Monitoring

Stand: 05.09.2026 · Status: **Phasen 0-10 auf Branch `feature/ui-redesign` umgesetzt; offene Prüfpunkte in [abnahme-checkliste.md](abnahme-checkliste.md)** · Constraints: shadcn/ui + Tailwind CSS

> **Nachtrag nach `git pull` (main `6276b9c`)**: Auf main wurden drei fachliche Änderungen gemacht, die der Plan übernimmt:
> 1. Die Startseite heißt jetzt **„Aktuelle Absätze"** (vorher „Meine Woche") - Titel und Navigation.
> 2. Die Referenzspalten rechts im Wochen-Grid sind jetzt **„Woche"** (Team-Gesamtsumme), **„meine Absätze"** (eigener Anteil) und **„bis Ziel"** (Team-Restmenge, zählt runter; bei erreichtem Ziel „✓ erreicht", ohne Ziel „–"). Die Spalten „Team" und „Ziel" entfallen.
> 3. Der **Quartals-Countdown ist eine Kern-Kennzahl** („eine der wichtigsten Kennzahlen überhaupt") und wird prominent mit großer Zahl dargestellt - nicht als dezenter Badge.

---

## 0. Zusammenfassung

Das bestehende Frontend (React 18 / Vite 5 / eine 890-Zeilen-`styles.css`) wird vollständig auf **Tailwind CSS v4 + shadcn/ui** umgestellt. Der Umbau ist kein reines Re-Styling, sondern eine Neuordnung von Informationsarchitektur, Navigation, Datenschicht, Feedback-System und Barrierefreiheit. Das Backend bleibt unangetastet (alle bestehenden API-Endpunkte werden 1:1 weiterverwendet); optionale, kleine Backend-Erweiterungen sind als solche markiert.

Leitidee: **„Operatives Cockpit für ein Vertriebsteam"** - ruhig, dicht, präzise, mit Telekom-Magenta als einzigem Akzent. Jede Zahl ist auf einen Blick lesbar, jede Eingabe braucht maximal eine Berührung, jeder Zustand (lädt / gespeichert / Fehler) ist sichtbar.

---

## 1. Ist-Analyse

### 1.1 Technischer Stand

| Bereich | Ist | Bewertung |
|---|---|---|
| Framework | React 18.3, Vite 5.4, TypeScript 5.5, react-router-dom 6.26 | solide, aber veraltet |
| Styling | Eine globale `styles.css` (~890 Zeilen), CSS-Variablen, Dark Mode via `data-theme` + `prefers-color-scheme` (Blöcke dupliziert) | kein Designsystem, keine Utilities |
| Komponenten | 4 eigene (`ConfirmModal`, `QuantityModal`, `ProgressBar`, `TopNav`) | keine Fokus-Falle, kein ESC, keine ARIA-Rollen |
| Icons | Emojis (☀️ 🌙 💬 🗑) | plattformabhängig, nicht themebar |
| Datenschicht | Roh-`fetch` + `useState`/`useEffect` pro Seite | kein Cache, **Ladefehler werden verschluckt** (`.finally` ohne `.catch` → leere Seite) |
| Formulare | manuelles State-Handling, `type="text"` für Passwörter im Admin | keine Validierung vor Submit |
| Feedback | pro Seite eigener `toast`-State mit `setTimeout` (6× dupliziert), kein `aria-live` | inkonsistent |
| Tests / Lint | keine | - |
| Docker | `COPY package.json` + `npm install` (ohne Lockfile) | nicht reproduzierbar |
| PWA | Manifest `display: "browser"`, feste `theme_color` | App wird laut Code-Kommentaren als PWA installiert |

### 1.2 Seiten und ihre Schwächen

**Login / Registrierung** (`Login.tsx`)
- Funktional korrekt, aber visuell generisch; Fehler nur als Text unter dem Formular; kein Passwort-Sichtbarkeits-Toggle; kein Ladezustand außer Button-Text.

**Aktuelle Absätze** (`MyWeek.tsx`, bis vor Kurzem „Meine Woche") - die täglich meistgenutzte Seite
- Excel-artige Tabelle Mo-Sa × 22 Produkte mit Debounce-Autosave (400 ms). Gut: Gruppenzeilen, heutige Spalte hervorgehoben, Zukunft gesperrt.
- Schwächen: `<input type="number">` mit Spinner-Pfeilen, Wert `0` lässt sich nicht leeren (controlled `value={q}` → beim Tippen wird `""` sofort zu `0`); **kein Speicher-Feedback** (nichts zeigt „gespeichert" an); keine Tastaturnavigation zwischen Zellen (Enter → nächste Zeile); Zukunfts-Sperre ohne Erklärung; Wochen-Pfeile ‹ › ~30 px groß (Touch-Ziel < 44 px); kein „Heute"-Sprung.
- **Mobil ungeeignet**: 10-spaltige Tabelle auf 375 px Breite. Die README verspricht einen „großen +/- Stepper, mobil optimiert" - der Backend-Endpunkt `POST /entries/increment` existiert, wird aber vom Frontend nicht mehr genutzt.

**Wochenmonitoring** (`WeekMonitoring.tsx`)
- 22 Karten untereinander → langes Scrollen ohne Überblick; keine Gesamt-KPIs (wie viele Produkte im Ziel? Ø Zielerreichung?); keine Sortierung/Filter; Fortschrittsbalken ohne `role="progressbar"`; Kundenrate-Logik (niedriger = besser, Ziel/Ist ≥ 100 % = gut) ist ohne Erklärung schwer lesbar.

**Aufschlüsselung** (`Breakdown.tsx`, Admin)
- Nur Sicht „pro Produkt → Mitarbeiter"; keine Sicht „pro Mitarbeiter → Produkte"; keine Summenzeilen; gleiches Zell-Input-Problem wie Meine Woche.

**Chat** (`Chat.tsx`)
- Desktop-Layout mit fixer 240-px-Sidebar, `height: calc(100vh - 230px)` - **auf dem Handy bricht das Layout** (kein Listen→Konversation-Wechsel). Keine Tages-Trenner, keine Avatare, Löschen nur über Emoji-Button, `<input>` statt `<textarea>` (keine Mehrzeiler).

**Provisionierung** (`Provisionierung.tsx`)
- Bild in Karte, kein Zoom, kein „zuletzt aktualisiert", Leerzustand als reiner Text.

**Admin** (`Admin.tsx`, 880 Zeilen, 15 Unterkomponenten)
- Pill-Tabs ohne URL-Bindung; Benutzer als Kartenliste mit Inline-Formularen; ~40 `style={{…}}`-Inline-Styles; Passwort-Reset zeigt Klartext-Input; **Backend-Fähigkeiten ohne UI**: Rolle ändern, Deaktivieren/Aktivieren, Anzeigename ändern (`PATCH /admin/users/:id`), sowie **„Eigenes Passwort ändern"** (`POST /auth/change-password`) - nirgends im Frontend erreichbar.

**App-Shell** (`App.tsx`, `TopNav.tsx`)
- Sticky Top-Bar + horizontale Tab-Leiste (überlaufend auf Mobil). Wochen-Auswahl ist **pro Seite lokal** → Seitenwechsel setzt die Woche zurück. Quartals-Countdown wurde auf main bereits als große Zahl hervorgehoben - das ist fachlich eine Kern-Kennzahl und bleibt prominent.

### 1.3 Was erhalten bleibt (funktioniert gut)

- Fachlogik: Excel-treue Berechnung, `isComputed` (Postpaid = eigene + Erstkarte + Zweitkarte PK), Gruppierung nach Kategorie, Zukunfts-Sperre, Debounce-Autosave mit `changed[]`-Rückmeldung.
- `holidays.ts` (NRW-Feiertage, Quartalsberechnung), `isoWeek.ts` - werden weiterverwendet und sogar stärker genutzt (Feiertage in Spaltenköpfen).
- Socket-Architektur (`chat-context.tsx`: eine Verbindung für die ganze App, Live-Badges).
- Theme-Präferenz-Logik (Light/Dark/System) - wird auf shadcn-Konvention (`.dark`-Klasse) portiert.
- Alle API-Verträge in `types.ts`.

---

## 2. Design-System

### 2.1 Designrichtung

Das Skill-Tool (`ui-ux-pro-max --design-system`) schlug „Real-Time Monitoring" mit Blau-Palette und Fira-Schriften vor. Übernommen werden die Stilmerkmale (Statusindikatoren, ruhige Live-Updates, WCAG AA, Light+Dark voll). **Bewusst abweichend:** Die Farbwelt folgt der Marke (Produkte „Magenta Eins", „Magenta TV", bestehender Akzent `#e2007a`) - ein blaues Dashboard für ein Telekom-Vertriebsteam wäre fremd. Ebenso keine Scroll-Reveal-Animationen (GSAP) - das ist ein Arbeitswerkzeug, kein Marketing-Auftritt.

Prinzipien:
1. **Ein Akzent.** Magenta nur für Primäraktionen, aktive Navigation, „heute". Alles andere neutral.
2. **Zahlen zuerst.** Tabular-Ziffern überall, KPI-Werte groß, Labels klein und gedämpft.
3. **Status ist sichtbar.** Speichern, Laden, Fehler, Online, Ziel erreicht - immer mit Icon + Farbe + Text (nie nur Farbe).
4. **Dichte mit Luft.** 8-px-Raster, Tabellen kompakt (Dichte 7/10), Karten und Formulare großzügiger.
5. **Motion trägt Bedeutung.** 150-250 ms, nur für Zustandswechsel; `prefers-reduced-motion` respektiert.

### 2.2 Farb-Tokens (OKLCH, shadcn-Konvention)

| Token | Light | Dark | Verwendung |
|---|---|---|---|
| `--primary` | Telekom-Magenta `#E20074` (oklch ≈ 0.60 0.24 350) | helleres Magenta `#FF4FA8`-Bereich, Foreground dunkel | Buttons, aktive Nav, heute-Spalte (10-15 % Alpha) |
| `--background` / `--card` | `zinc-50` / weiß | `zinc-950` / `zinc-900` | Seite / Karten |
| `--muted` / `--muted-foreground` | `zinc-100` / `zinc-500` | `zinc-800` / `zinc-400` | Gruppenzeilen, Labels |
| `--border` | `zinc-200` | `zinc-800` | 1 px Linien |
| `--success` | `emerald-600` | `emerald-400` | Ziel erreicht, online, gespeichert |
| `--warning` | `amber-600` | `amber-400` | 60-99 % Zielerreichung |
| `--destructive` | `red-600` | `red-400` | < 60 %, Löschen, Fehler |
| `--info` | `sky-600` | `sky-400` | Hinweise |
| `--chart-1…5` | Magenta-Skala + Neutral | dito | Tagesbalken, Sparklines |

Kontrast (geprüft): Weiß auf `#E20074` ≈ 6,1:1 (AA für Fließtext). Neutralbasis **Zinc** (kühl) statt Neutral/Stone - passt besser zu Magenta. Alle Werte werden final im Browser mit beiden Themes gegen 4,5:1 (Text) / 3:1 (UI) geprüft.

### 2.3 Typografie

- **Schrift: Inter (variable), self-hosted via `@fontsource-variable/inter`** - kein Google-CDN, weil die App auf einem Raspberry Pi im lokalen Netz läuft (ggf. ohne Internet). Inter hat exzellente Tabular-Ziffern (`font-variant-numeric: tabular-nums`) und `ss01`/`cv11`-Alternativen für offene Ziffern.
- Alternative (Entscheidung): Geist Sans + Geist Mono für KPI-Zahlen; oder System-Font-Stack (0 kB, aber uneinheitlich zwischen Android/iOS/Windows).
- Skala: Body 14 px (Tabellen 13 px), Labels 12 px, H1 20 px/600, KPI-Wert 28-32 px/600 mit `tabular-nums`. Zeilenhöhe 1,5 (Text) / 1,2 (KPIs).

### 2.4 Form und Abstand

- Radius `0.625rem` (shadcn-Default), Tabellenzellen `0.375rem`.
- Spacing: 4/8/12/16/24/32/48. Seitenränder 16 px (mobil) → 24 px (≥ 768) → 32 px (≥ 1280). Inhaltsbreite max. 1400 px.
- Schatten minimal (`shadow-xs`); Hierarchie über Border + Hintergrundstufen, nicht über Schatten.
- Icons: **lucide-react**, 16 px in Tabellen/Buttons, 20 px in Navigation, Strichstärke 2 (einheitlich).

### 2.5 shadcn-Komponenten (Bestand)

`button`, `input`, `label`, `form`, `select`, `switch`, `checkbox`, `textarea`, `card`, `badge`, `table`, `tabs`, `dialog`, `alert-dialog`, `sheet`, `drawer` (mobil), `dropdown-menu`, `popover`, `tooltip`, `progress`, `skeleton`, `separator`, `scroll-area`, `avatar`, `alert`, `sonner` (Toasts), `sidebar`, `toggle-group`, `command` (optional, Schnellsuche), `collapsible`, `kbd`.

### 2.6 Eigene Bausteine (auf shadcn aufgesetzt)

| Komponente | Zweck |
|---|---|
| `AppShell` / `AppSidebar` / `BottomNav` / `PageHeader` | Layout (siehe 3.) |
| `WeekPicker` | ‹ › + „KW 36 · 01.09.-06.09." + „Heute" + Popover mit Wochenliste; Touch-Ziele 44 px; Tastatur ← → |
| `KpiCard` | Wert groß, Label, optional Delta/Progress/Icon |
| `NumberCell` | Zell-Eingabe: `type="text" inputMode="numeric"`, kein Spinner, leerbar während des Tippens, Commit bei Blur/Enter, ↑/↓ = ±1, Enter = nächste Zeile, Tab = nächste Spalte, `aria-label="Magenta Eins, Dienstag 02.09."`, Speicherstatus-Indikator (Punkt: grau → Spinner → grünes Häkchen, 1,2 s ausblendend; rot bei Fehler) |
| `SaveStatus` | Globaler Indikator im PageHeader: „Alle Änderungen gespeichert" / „Speichert…" / „1 Fehler" |
| `GoalProgress` | Fortschrittsbalken + %-Badge, semantische Farbe (< 60 rot, 60-99 amber, ≥ 100 grün), `role="progressbar"` mit `aria-valuenow`; Farbe nie alleiniger Träger (Badge-Text) |
| `DayBars` | 6 Mini-Balken Mo-Sa (Sparkline), heute markiert, Tooltip mit Wert |
| `Stepper` | Großer −/+ mit Zahl (mobil), 48-px-Ziele, Haptik-ähnliches Feedback (scale 0.97, 120 ms) |
| `EmptyState` | Icon + Titel + Text + optional Aktion |
| `ErrorState` | Meldung + „Erneut versuchen" |
| `CategorySection` | Zusammenklappbare Gruppen-Überschrift (Zustand in `localStorage`) |
| `UserAvatar` | Initialen-Avatar mit deterministischer Farbe, Online-Punkt |
| `HolidayBadge` | Kleines „Feiertag"-Label in Spaltenköpfen (aus `holidays.ts`) |

---

## 3. Informationsarchitektur und Navigation

### 3.1 Struktur

```
/login
/                     Aktuelle Absätze       (alle)
/team                 Wochenmonitoring       (alle)   [heute: /history]
/provisionierung      Provisionierung        (alle)
/chat                 Chat - Liste           (alle)
/chat/team            Team-Chat              (alle)
/chat/dm/:userId      Direktnachricht        (alle)
/aufschluesselung     Aufschlüsselung        (admin)  [heute: /breakdown]
/admin                → redirect /admin/benutzer
/admin/benutzer       Benutzer               (admin)
/admin/ziele          Wochenziele            (admin)
/admin/produkte       Produkte & Kategorien  (admin)
/admin/einstellungen  Einstellungen          (admin)
```

Alte Pfade (`/history`, `/breakdown`) werden per Redirect weitergeleitet (Lesezeichen auf Handys).

**Wochen-Kontext in der URL**: `?kw=2026-W36` wird von Aktuelle Absätze, Wochenmonitoring und Aufschlüsselung gemeinsam gelesen/geschrieben. Seitenwechsel behält die Woche; ohne Parameter = aktuelle Woche; Reload behält Zustand; Links sind teilbar.

### 3.2 Navigation

**Desktop (≥ 1024 px)**: shadcn `Sidebar` links, einklappbar auf Icon-Leiste (Zustand persistiert). Aufbau: Logo/Titel → Hauptbereich (Aktuelle Absätze, Wochenmonitoring, Provisionierung, Chat mit Badge) → Gruppe „Admin" (Aufschlüsselung, Admin) → unten Benutzer-Menü (Avatar, Name, Rolle → Dropdown: Farbschema, Passwort ändern, Abmelden).

**Tablet (768-1023 px)**: Sidebar eingeklappt (Icons + Tooltips).

**Mobil (< 768 px)**: Bottom-Navigation mit max. 5 Zielen: Absätze · Wochenmonitoring · Chat (Badge) · Provisionierung · **Mehr** (Sheet mit Admin-Punkten, Farbschema, Passwort, Abmelden). Für Mitarbeiter ohne Admin-Punkte bleibt „Mehr" für Konto-Aktionen. Safe-Area (`env(safe-area-inset-bottom)`) beachtet; Inhalt bekommt Bottom-Padding.

**PageHeader** (alle Breakpoints): Seitentitel, kontextueller `WeekPicker` (nur auf Wochenseiten), `SaveStatus`, rechts der **Quartals-Countdown als prominente Kennzahl** (`QuarterCountdown`: große Zahl 24-28 px in Magenta, „Werktage bis Quartalsende", darunter klein „Q3 · bis 30.09."; Tooltip „Mo-Sa ohne NRW-Feiertage, inkl. heute"). Auf Mobil wandert er als erste KPI-Karte in den Seiteninhalt der Startseite und ist in der Sidebar/„Mehr" nicht nötig.

---

## 4. Seiten im Detail

### 4.1 Login / Registrierung

- Zentrierte Karte (max. 400 px), Markenzeichen (SVG-Wortmarke „Absatz-Monitoring"), darunter `Tabs` „Anmelden | Registrieren" (statt Button-Wechsel).
- Felder mit sichtbaren Labels, Passwort mit Auge-Toggle, `autoComplete` korrekt, `zod`-Validierung (Benutzername ≥ 2, Passwort ≥ 4, Wiederholung identisch) inline bei Blur.
- Fehler als `Alert variant="destructive"` mit Icon; Server-Fehlertexte 1:1 („Dein Konto wartet noch auf Freischaltung…").
- Erfolgs-Zustand nach Registrierung: Illustration/Icon, klare Erklärung, „Zurück zur Anmeldung".
- Theme-Toggle oben rechts; Hintergrund mit sehr dezentem Magenta-Radialverlauf (Light) / tiefem Zinc (Dark).

### 4.2 Aktuelle Absätze (Kernseite, Route `/`)

**Header-Zeile**: `WeekPicker` · `SaveStatus` · KPI-Streifen (horizontal scrollbar auf Mobil): **Quartals-Countdown** (Werktage bis Quartalsende, prominent), „Meine Absätze diese Woche" (Summe eigener Einträge), „Heute" (eigene Einträge heute), „Team-Zielerreichung Ø".

**Desktop-Grid** (≥ 768 px):
- shadcn `Table` in `ScrollArea`; sticky Kopfzeile + sticky Produktspalte.
- Spaltenköpfe: „Mo 01.09." … mit `HolidayBadge`; heutige Spalte mit Magenta-Tint (Header + Zellen), zukünftige Spalten mit Schräg-Schraffur-Hintergrund + Tooltip „Zukünftige Tage können nicht vorab erfasst werden".
- `CategorySection`-Zeilen zusammenklappbar; Produktname mit `Tooltip` bei `isComputed` („Enthält automatisch Erstkarte PK + Zweitkarte PK").
- Zellen: `NumberCell`. Leere Zellen zeigen gedämpftes „–" (statt 0-Flut), Werte > 0 in Vollfarbe.
- Rechts drei Referenzspalten (wie auf main eingeführt): **„Woche"** = Team-Gesamtsumme des Produkts, **„meine Absätze"** = eigener Wochenanteil (fett, Hauptzahl der Zeile), **„bis Ziel"** = Team-Restmenge als Countdown; bei erreichtem Ziel grünes `CircleCheck` + „erreicht", ohne gesetztes Ziel „–". Ergänzend ein 40-px-`GoalProgress`-Mini-Balken unter „bis Ziel" für den Blick auf die Zielerreichung.
- Fußzeile: Summen pro Tag.
- Tastatur: Pfeile/Enter/Tab wie in 2.6; `Esc` verwirft Änderung der aktuellen Zelle.
- Optimistische Updates mit TanStack Query; `changed[]` aus der Antwort aktualisiert Postpaid mit; Fehler → Rollback + Toast „Konnte nicht speichern – erneut versuchen".

**Mobil-Modus** (< 768 px) - **Tages-Erfassung**:
- Segmentierte Tagesleiste (`ToggleGroup`) Mo-Sa, heute vorgewählt, Zukunft deaktiviert, Feiertag markiert.
- Darunter Produktliste nach Kategorie: je Zeile Name, Team-Summe klein, rechts `Stepper` (−  [Zahl]  +). Tap auf Zahl → Zahlenfeld (Ziffernblock). Nutzt `POST /entries/increment` (existiert bereits).
- Umschalter „Wochenansicht" (Sheet mit horizontal scrollbarer Tabelle) für den Blick auf die ganze Woche.
- Sticky unten (über Bottom-Nav): Tages-Summe + Speicherstatus.

### 4.3 Wochenmonitoring (Team)

- **KPI-Zeile**: „Kunden in KW" (Admin: Klick → `Popover` mit Zahlenfeld statt Modal), „Produkte im Ziel" (x von 22, Ring-Progress), „Ø Zielerreichung", „Verbleibende Tage der Woche" (Mo-Sa, ohne Feiertage).
- **Ansicht-Umschalter** (`ToggleGroup`, persistiert): *Karten* | *Tabelle*.
  - *Karten*: responsives Raster (1/2/3 Spalten), gruppiert nach Kategorie (klappbar). Karte: Name, „17 / 20" groß, `GoalProgress` mit %-Badge, `DayBars`, Fußzeile „Noch 3 bis Ziel" oder „Ziel erreicht ✓" (Icon `CircleCheck`), Kundenrate „1 : 48 (Soll 1 : 50)" mit Badge grün/amber/rot und Tooltip-Erklärung.
  - *Tabelle*: kompakte Zeilen mit denselben Werten, sortierbar (Name, %, Rest), für schnellen Vergleich.
- Filter-Chips: „Nur offene Ziele", „Ziel erreicht". Sortierung: Reihenfolge / Zielerreichung ↑↓.
- Kundenrate verständlich machen: Darstellung „1 Abschluss je N Kunden" statt Dezimalzahl, Legende via Tooltip.

### 4.4 Aufschlüsselung (Admin)

- Umschalter *Nach Produkt* | *Nach Mitarbeiter* (Pivot client-seitig aus denselben Daten).
- Nach Produkt: pro Produkt eine klappbare Sektion mit Tabelle Mitarbeiter × Mo-Sa × Woche, `NumberCell` editierbar, Summenzeile; Produkte mit 0 standardmäßig eingeklappt (Schalter „Leere anzeigen").
- Nach Mitarbeiter: `Select` Mitarbeiter (oder Tabs), Tabelle Produkt × Tage - dieselbe Optik wie „Aktuelle Absätze" dieser Person.
- Summen-KPI oben: Team-Gesamt, Top-Produkt, aktive Mitarbeiter.
- Optional: CSV-Export (client-seitig, `Download`-Icon).

### 4.5 Chat

- **Desktop**: zwei Spalten (Liste 300 px + Konversation), Liste mit Suche (`Input` mit Lupe), Team-Chat oben angepinnt, Kontakte alphabetisch mit `UserAvatar`, Online-Punkt, Ungelesen-Badge, letzter Zeitstempel.
- **Mobil**: `/chat` = Liste; `/chat/team` bzw. `/chat/dm/:id` = Vollbild-Konversation mit Zurück-Pfeil im Header.
- Konversation: Tages-Trenner („Heute", „Gestern", „Mo, 01.09."), Nachrichten desselben Absenders innerhalb 5 min gruppiert, eigene rechts (Magenta), fremde links (Muted) mit Name im Team-Chat; Zeit klein; Löschen über `DropdownMenu` (Hover/Long-Press, `MoreHorizontal`) → `AlertDialog`.
- Eingabe: `Textarea` auto-grow (1-5 Zeilen), Enter sendet, Shift+Enter Zeilenumbruch, Senden-Button mit `Send`-Icon, Zeichenzähler ab 1800/2000.
- „↓ Neue Nachrichten"-Button, wenn nicht am Ende gescrollt; Verbindungsstatus („Verbindung wird aufgebaut…") als dezente Leiste.
- Leerzustände: „Noch keine Nachrichten – schreib die erste."

### 4.6 Provisionierung

- Bild in Karte mit `object-fit: contain`, Klick → Vollbild-`Dialog` mit Zoom (CSS `scale` + Pan, oder Pinch auf Touch). 
- Admin sieht Button „Bild ersetzen" direkt hier (nutzt bestehendes `PUT /admin/provisionierung`).
- Leerzustand mit Icon `ImageOff`, Text, Admin-CTA.
- Optional (Backend, 3 Zeilen): `updated_at` als Header mitliefern → „Stand: 02.09.2026".

### 4.7 Admin

Unterseiten als URL-gebundene `Tabs` (Desktop) / horizontal scrollbare Tab-Leiste (Mobil).

**Benutzer**
- Oben `Alert` „2 neue Registrierungen warten" mit Liste + Freischalten/Ablehnen (`AlertDialog` bei Ablehnen).
- `Table` (TanStack Table): Avatar+Name, @username, Rolle-Badge, Status-Badge (Aktiv/Deaktiviert/Wartet), Erstellt; Suche; Zeilen-Aktionen im `DropdownMenu`: Bearbeiten (Name, Rolle) · Passwort zurücksetzen · Deaktivieren/Aktivieren · Löschen. Nutzt erstmals `PATCH /admin/users/:id`.
- „Mitarbeiter anlegen" → `Sheet` (Desktop) / `Drawer` (Mobil) mit `Form` (zod): Name, Benutzername, Passwort (mit Generator-Button + Kopieren), Rolle.
- Passwort-Reset: `Dialog`, Passwort-Feld mit Sichtbarkeits-Toggle, Hinweis „Bitte dem Mitarbeiter mitteilen".
- Schutzregeln (mind. 1 aktiver Admin) als deaktivierte Menüpunkte mit Tooltip.

**Wochenziele**
- `Alert variant="info"`: „Änderungen gelten sofort für alle Kalenderwochen."
- Tabelle Produkt (gruppiert) · Ziel/Woche · Kundenrate-Soll, `NumberCell` mit Autosave + `SaveStatus`.

**Produkte & Kategorien**
- Zwei Karten nebeneinander (Desktop) / untereinander (Mobil).
- Kategorien: Liste mit Produktanzahl-Badge, Umbenennen inline (Stift-Icon → Input), Löschen deaktiviert bei > 0 Produkten (Tooltip).
- Produkte: Tabelle gruppiert, Status-`Switch` direkt in der Zeile (Aktiv/Deaktiviert), Bearbeiten/Löschen via Dropdown; Anlegen/Bearbeiten in `Dialog`-Form; Lösch-Dialog erklärt „wird deaktiviert statt gelöscht, falls Absätze existieren".

**Einstellungen**
- Provisionierungsbild: Dropzone (Drag & Drop + Klick), Vorschau, Größen-/Typ-Hinweis, Fortschritt beim Upload, Erfolg-Toast.
- Platz für Künftiges (z. B. Team-Name).

### 4.8 Konto (überall über Benutzer-Menü)

- Farbschema: Hell / Dunkel / System als `DropdownMenuRadioGroup`.
- **Passwort ändern** (`Dialog`, `POST /auth/change-password`) - bisher fehlende UI.
- Abmelden.

---

## 5. Querschnitt

### 5.1 Datenschicht

- **TanStack Query v5**: Query-Keys pro Ressource (`['history', kw]`, `['summary', kw]`, `['breakdown', kw]`, `['admin','users']` …), `staleTime` 30 s, Refetch bei Fokus, Invalidation nach Mutationen, **optimistische Updates** für Zellen/Stepper mit Rollback.
- `api.ts`: typisierter `ApiError` (Status, Message), 401 → `queryClient.clear()` + Router-Navigation (kein Full-Reload).
- Lade-Zustände: `Skeleton`-Layouts, die die Zielform nachbilden (Tabelle mit 8 Zeilen, KPI-Karten). Fehler: `ErrorState` mit Retry. Nie mehr stille leere Seite.
- Route-Level `ErrorBoundary` mit freundlicher Meldung + „Neu laden".

### 5.2 Feedback

- **sonner**-Toaster (unten rechts Desktop, oben Mobil), `richColors`, Icons, Dauer 3 s, Fehler 5 s, mit „Erneut versuchen"-Aktion wo sinnvoll. `aria-live` durch sonner.
- Bestätigungen für destruktive Aktionen ausschließlich per `AlertDialog` (Fokus-Falle, ESC, Beschreibung des Effekts, destruktiver Button rechts).
- Inline-Speicherstatus statt Toast bei Autosave (Toast nur bei Fehler).

### 5.3 Barrierefreiheit (WCAG 2.1 AA)

- Alle interaktiven Elemente ≥ 44 × 44 px (Touch) bzw. sichtbarer `focus-visible`-Ring (2 px Ring in `--ring`, Offset 2 px) - auch in Tabellenzellen.
- Vollständige Tastaturbedienung inkl. Grid-Navigation; Tab-Reihenfolge = visuelle Reihenfolge; keine Fokus-Fallen außer in Dialogen (Radix).
- Jede Zelleingabe mit sprechendem `aria-label`; Tabellen mit `<caption>` (visuell versteckt) und `scope`.
- Farbe nie alleiniger Informationsträger (Badge-Text, Icons).
- `prefers-reduced-motion`: alle Transitions auf 0 ms, keine Auto-Animationen.
- Kontrast in beiden Themes geprüft (axe DevTools + manueller Check); Dark Mode eigenständig getestet.
- Sprache `lang="de"`, Zahlen/Daten via `Intl` (`de-DE`).

### 5.4 Responsive Matrix

| Breite | Nav | Aktuelle Absätze | Wochenmonitoring | Chat |
|---|---|---|---|---|
| 375 px | Bottom-Nav | Tages-Stepper | 1 Spalte Karten | Liste → Vollbild |
| 768 px | Sidebar (Icons) | Grid (Scroll) | 2 Spalten | 2 Spalten (Liste 260) |
| 1024 px | Sidebar (voll) | Grid | 2-3 Spalten | 2 Spalten |
| 1440 px | Sidebar | Grid ohne Scroll | 3 Spalten | 2 Spalten (Liste 320) |

Kein horizontaler Seitenscroll; `viewport-fit=cover`; Zoom nicht deaktiviert.

### 5.5 Performance

- Route-basiertes Code-Splitting (`React.lazy` + `Suspense` mit Seiten-Skeleton).
- Schriften self-hosted, `font-display: swap`, nur `latin`-Subset (~100 kB → variable Inter ~45 kB woff2).
- Ziel-Bundle (gzip): initial < 180 kB, Admin/Chat als eigene Chunks.
- Tailwind v4 generiert nur genutzte Klassen; kein Runtime-CSS-in-JS.
- Bilder (Provisionierung) mit `loading="lazy"`, Platzhalter-Höhe gegen Layout-Shift.

### 5.6 Theme-Handling

- Klassenbasiert (`.dark` auf `<html>`), Wahl Hell/Dunkel/System in `localStorage`, Inline-Script in `index.html` setzt Klasse **vor** dem ersten Render (kein Flash). `color-scheme` mitgesetzt (native Scrollbars/Inputs). `theme-color`-Meta dynamisch je Theme.

---

## 6. Technischer Stack (Ziel)

| Bereich | Ziel | Bemerkung |
|---|---|---|
| React | 19.x | shadcn-Komponenten sind für 19 optimiert (keine forwardRefs); Risiko gering |
| Vite | 7.x | `@tailwindcss/vite`-Plugin |
| TypeScript | 5.x (aktuell) | `strict` bleibt; `@/`-Alias |
| Tailwind | **v4** (`@import "tailwindcss"`, `@theme inline`, OKLCH) | benötigt moderne Browser: Safari ≥ 16.4, Chrome ≥ 111, Firefox ≥ 128 - **zu klären, ob alte Diensthandys im Einsatz sind** (sonst v3.4) |
| shadcn/ui | aktuelle CLI, Style „new-york", Base „zinc", CSS-Variablen | Primitives: **Radix** (Default, stabil) - Alternative Base UI |
| Icons | lucide-react | |
| Daten | @tanstack/react-query 5 | |
| Tabellen | @tanstack/react-table 8 (nur Admin-Benutzer/Produkte; Wochen-Grids bleiben handgebaut, weil Zell-Editing-Logik dominiert) | |
| Formulare | react-hook-form + zod + `@hookform/resolvers` | |
| Toasts | sonner | |
| Routing | react-router 7 (Library-Modus, API-kompatibel zu v6) | |
| Datum | date-fns 4 | bereits im Einsatz |
| Schrift | @fontsource-variable/inter | |
| Qualität | ESLint (typescript-eslint, react-hooks, jsx-a11y) + Prettier | bisher nichts vorhanden |
| Tests | Vitest + Testing Library für `NumberCell`, `WeekPicker`, `isoWeek`/`holidays` | optional |

Entfernt: `styles.css`, `theme.ts` (ersetzt durch `ThemeProvider`), alle 4 Alt-Komponenten, Emojis.

Docker: `COPY package.json package-lock.json` + `npm ci`; nginx unverändert.

---

## 7. Struktur `frontend/src` (Stand nach Phase 10)

Zwei Abweichungen vom ursprünglichen Entwurf haben sich während der Umsetzung
ergeben und wurden beibehalten: die Ordner unter `features/` heißen wie die
Seiten in der Navigation (Entscheidung 10), und die Query-/Mutations-Hooks
liegen bei ihrer Seite statt in einem eigenen `queries/`-Ordner - eine Seite ist
damit in genau einem Ordner vollständig.

```
src/
  main.tsx                    Provider-Baum (Query, Auth, Theme, Router, Toaster)
  router.tsx                  Routen (lazy), Guards, Redirects, Seitentitel
  index.css                   @import tailwindcss, @theme, Tokens light/dark, Basisregeln
  lib/
    api.ts                    fetch-Wrapper, ApiError, Blob-Upload/-Download
    query-client.ts           QueryClient mit Defaults
    utils.ts                  cn()
    format.ts                 Intl-Formatierer (Zahl, Prozent, Datum, KW, Kundenrate)
    week-params.ts            ?kw= lesen/schreiben (useWeekParam, useWeekSearch)
    iso-week.ts               ISO-Wochen-Rechnung wie im Backend
    holidays.ts               Feiertage NRW, Quartals-Countdown
    week-days.ts              Wochentage mit Vergangenheit/Feiertag/heute
    csv.ts                    CSV-Export der Aufschlüsselung
  types/api.ts                API-Typen
  hooks/
    use-auth.tsx              AuthProvider, useAuth
    use-socket.tsx            SocketProvider: Chat, Präsenz, week:changed
    use-cell-status.ts        Speicherzustand je Zelle
    use-local-storage.ts      persistente Ansichtseinstellungen
    use-mobile.ts             Breakpoint-Hook (shadcn)
  components/
    ui/                       shadcn (generiert)
    layout/                   app-shell, app-sidebar, bottom-nav, page-header,
                              user-menu, nav-items, route-error-boundary
    shared/                   week-picker, kpi-card, kpi-strip, number-cell, stepper,
                              save-status, goal-progress, day-bars, category-section,
                              customer-rate, computed-hint, quarter-countdown,
                              user-avatar, password-input, brand, states
                              (EmptyState/ErrorState/Skelette)
  features/
    auth/                     login-page (Login + Registrierung), auth-layout,
                              require-auth, change-password-dialog
    absaetze/                 absaetze-page, week-grid (Desktop), day-entry (mobil),
                              use-absaetze
    wochenmonitoring/         wochenmonitoring-page, product-card, product-table,
                              customers-kpi, use-customers
    aufschluesselung/         aufschluesselung-page, by-product-view, by-user-view,
                              entry-grid, use-breakdown
    provisionierung/          provisionierung-page, image-zoom-dialog,
                              upload-dropzone, use-provisionierung
    chat/                     chat-layout, contact-list, conversation, message-bubble,
                              composer, use-chat
    admin/                    admin-layout, users-tab, targets-tab, products-tab,
                              settings-tab, user-dialogs, product-dialog, use-admin
```

---

## 8. Umsetzungsphasen

| Phase | Inhalt | Stand |
|---|---|---|
| **0 Fundament** | Branch `feature/ui-redesign`; Dependency-Upgrades; Tailwind v4 + shadcn init; Alias; Fonts; ESLint/Prettier; Docker `npm ci` | erledigt (`e8991e9`) |
| **1 Shell & Kern-Bausteine** | Tokens, ThemeProvider, AppShell/Sidebar/BottomNav/PageHeader, QueryClient, Toaster, ErrorBoundary, lazy Routes, Redirects; `WeekPicker`, `NumberCell`, `SaveStatus`, `KpiCard`, `GoalProgress`, `EmptyState`, `Skeleton`-Layouts | erledigt (`07f2d9c`) |
| **2 Login** | Login/Register mit Form+zod, Erfolgszustand | erledigt (`39c8ddc`) |
| **3 Aktuelle Absätze** | Desktop-Grid, Mobil-Tages-Stepper, optimistische Mutationen, Feiertage, KPIs | erledigt (`af374a8`) |
| **4 Wochenmonitoring** | KPIs, Karten/Tabelle, Filter/Sortierung, Kunden-Popover | erledigt (`b8c9f3e`) |
| **5 Aufschlüsselung** | Beide Sichten, Summen, (CSV) | erledigt (`fbf7f42`) |
| **6 Admin + Konto** | 4 Unterseiten, Benutzer-Tabelle mit allen PATCH-Aktionen, Passwort-ändern-Dialog | erledigt (`f596a04`) |
| **7 Chat** | Responsive Routen, Gruppierung, Composer, Löschen | erledigt (`3fb9834`) |
| **8 Provisionierung** | Viewer, Zoom, Admin-Ersetzen | erledigt (`3a11adb`) |
| **9 Politur & Audit** | axe-Audit beide Themes, Tastatur-Durchlauf, Responsive-Matrix (375/768/1024/1440), reduced-motion, Lighthouse, Docker-Build-Test, README-Update | erledigt (`dec5935`), offene Punkte in der Abnahme-Checkliste |
| **10 Aufräumen** | Alt-Dateien löschen, tote Exporte, finale Struktur | erledigt |

Reihenfolge ist so gewählt, dass nach Phase 3 die tägliche Nutzung bereits vollständig mit der neuen UI möglich ist.

---

## 9. Abnahme-Checkliste (Auszug, aus ui-ux-pro-max)

- [ ] Keine Emojis als Icons; einheitliche Lucide-Icons, eine Strichstärke
- [ ] Alle Touch-Ziele ≥ 44 px; Hover-Zustände 150-300 ms; Fokusringe sichtbar
- [ ] Kontrast ≥ 4,5:1 (Text) / 3:1 (UI) in **beiden** Themes
- [ ] Jedes Input mit sichtbarem Label oder `aria-label`; Fehler am Feld
- [ ] Lade-, Leer- und Fehlerzustand für jede Datenansicht
- [ ] Kein horizontaler Seitenscroll bei 375 / 768 / 1024 / 1440 px
- [ ] `prefers-reduced-motion` respektiert
- [ ] Tastatur: komplette Bedienung inkl. Grid, Dialoge mit Fokus-Falle + ESC
- [ ] Farbe nie alleiniger Bedeutungsträger
- [ ] Semantische Tokens statt Roh-Hex in Komponenten
- [ ] `docker compose up --build` läuft durch; PWA-Manifest aktualisiert

---

## 10. Entscheidungen (getroffen am 04.09.2026)

| # | Frage | Entscheidung |
|---|---|---|
| 1 | Markenfarbe | **Telekom-Magenta `#E20074`** als Primary |
| 2 | Navigation | **Sidebar (Desktop) + Bottom-Nav (Mobil)** |
| 3 | Mobile Erfassung | **Tages-Stepper-Modus** (nutzt `/entries/increment`) + Wochenansicht als Sheet |
| 4 | Schrift | **Inter variable**, self-hosted (`@fontsource-variable/inter`) |
| 5 | Tailwind-Version | **v4** (Geräte sind aktuell) |
| 6 | Framework-Upgrades | **React 19 + Vite 7 + Router 7 + TanStack Query** |
| 7 | shadcn-Primitives | Radix (Default) |
| 8 | Datenschicht | TanStack Query mit optimistischen Updates |
| 9 | Wochen-Kontext | in URL `?kw=`, seitenübergreifend |
| 10 | Bezeichnungen | **Unverändert** (Stand main 6276b9c): „Aktuelle Absätze", „Wochenmonitoring", „Provisionierung", „Chat", „Aufschlüsselung", „Admin". In der Bottom-Nav wird „Wochenmonitoring" ggf. auf zwei Zeilen oder mit verkleinerter Schrift gesetzt; Icon trägt die Bedeutung mit. |
| 11 | Nice-to-haves im Scope | **Ja**: Pivot „Nach Mitarbeiter", Bild-Zoom, CSV-Export der Aufschlüsselung. **Nein**: Passwort-Generator, Vitest-Tests (Kunden-Popover ist Kernumfang, kein Extra). |
| 12 | Backend-Änderungen | **Kleine Ergänzungen erlaubt.** Vorgesehen: (a) `updated_at` als Response-Header/Feld bei `GET /provisionierung` → „Stand: …"; (b) Socket-Event `week:changed { isoYear, isoWeek }` nach jeder Eintrags-Mutation → Wochenmonitoring/Aufschlüsselung invalidieren ihre Queries live, ohne Reload. Beide Änderungen sind additiv und brechen keine bestehenden Clients. |
| 13 | Qualitätswerkzeuge | ESLint + Prettier ja; keine Tests |
| 14 | PWA-Manifest | `display` bleibt `browser`; nur Farben (`theme_color`, `background_color`) an neue Tokens angepasst |

### Auswirkungen auf die Phasen

- Phase 5 (Aufschlüsselung) enthält Pivot-Sicht **und** CSV-Export.
- Phase 8 (Provisionierung) enthält Zoom-Dialog **und** die kleine Backend-Ergänzung `updated_at`.
- Neue Phase-4-Ergänzung: Backend sendet `week:changed`; `ChatProvider` wird zu einem allgemeinen `SocketProvider`, der das Event an TanStack Query weiterreicht (`invalidateQueries(['summary', kw])`, `['breakdown', kw]`).
- Aus Phase 6 entfällt der Passwort-Generator; Passwort-Feld bekommt nur Sichtbarkeits-Toggle.
- Aus Phase 9 entfällt Vitest-Setup; die manuelle Abnahme-Checkliste (Abschnitt 9) bleibt verbindlich.
