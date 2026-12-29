# Absatz-Monitoring (Monitoring Shop)

Web-App für ein Wochenmonitoring der Admin sieht alles zentral - inkl. wer was
eingetragen hat. Läuft per Docker parallel zu anderen Diensten auf dem Pi
, auf eigenen Ports.

## Was die App macht

- Jede Person hat einen eigenen Login (Benutzername/Passwort).
- **Aktuelle Absätze**: jeder trägt für "Heute" (oder rückwirkend) pro Produkt
  seine Anzahl ein - am Desktop im Wochen-Grid, mobil im Tages-Modus mit großem
  +/- Stepper. Gespeichert wird sofort, der Status steht in der Kopfzeile.
- **Wochenmonitoring**: alle sehen die Wochen-Summe je Produkt (Ziel, Mo-Sa,
  Rest bis Ziel, %-Zielerreichung, Kundenrate) - aber **ohne** zu sehen, wer
  wie viel beigetragen hat. Vergleichsliste mit Suche, Filtern, Sortierung und
  aufklappbaren Produktdetails; Tageswerte und Kundenrate optional einblenden.
- **App-Aktivierung CR**: pro Kalenderquartal die Anzahl App-Aktivierungen und
  die Kunden des Quartals eintragen - die Kundenrate (CR%) wird automatisch
  berechnet und beim Verlassen des Feldes sofort gespeichert, kein eigener
  Speichern-Button nötig.
- **Provisionierung**: der aktuelle Provisionsplan als Bild, per Klick im
  Vollbild mit Zoom. Admins prüfen eine Vorschau vor dem Veröffentlichen und
  können eine Textfassung hinterlegen, die an genau diese Bildversion gebunden ist.
- **Wochenplan**: alle sehen den Schichtplan der Woche (auch kommende Wochen), nur
  Admins tragen ein: Über "Bearbeiten" entsteht ein Entwurf, den das Team erst nach dem
  Speichern sieht. Abbrechen verwirft ihn. Eine Wochenschicht füllt Mo-Sa, danach wird nur noch der Rolltag
  gesetzt; einzelne Tage lassen sich abweichend eintragen. Der letzte Arbeitstag ist
  automatisch der lange Tag. Heiligabend und Silvester gehen für alle von 09:30 bis 14:30. Aushilfen für einzelne Tage trägt der Admin direkt auf der
  Seite ein, sie erscheinen nur in der jeweiligen Woche. Azubis haben feste Schultage (außer in den NRW-Schulferien) und zählen
  nicht zur Besetzung; Urlaub lässt sich von-bis eintragen. Unten steht, wie viele Personen je Tag und Schicht da sind;
  Früh und Spät sind unter 2 Personen rot markiert (je Schicht einstellbar).
- **Chat**: Team-Chat und Direktnachrichten in Echtzeit (Socket.IO), mit
  Ungelesen-Zähler in der Navigation, erhaltenen Entwürfen und bestätigtem Senden
  mit sicherer Wiederholung fehlgeschlagener Nachrichten.
- **Nur für Admins**: die **Aufschlüsselung** je Mitarbeiter (inkl. CSV-Export)
  und der **Admin**-Bereich - global geltende Produktziele & Kundenrate-Soll,
  Produkte & Kategorien, Schichten und Personen für den Wochenplan, Mitarbeiter-Konten anlegen/deaktivieren/Passwort
  zurücksetzen, Provisionierungsbild hochladen. "Kunden in KW" trägt der Admin
  direkt im Wochenmonitoring ein.
- Helles und dunkles Farbschema (oder "System"), Bedienung komplett per
  Tastatur, mobil als Bottom-Navigation.

Die Kundenrate (CR) wird dabei als Prozentwert nach der Telekom-CR-Formel berechnet
(Absatz / (Kunden / 1,5) × 100 - dieselbe Rechnung wie bei „App-Aktivierung CR",
nur mit den Kunden der Kalenderwoche statt des Quartals). Im Admin-Panel wird nur
das Kundenrate-Soll weiterhin in der vertrauten Form „1 : N" gepflegt und für den
Vergleich intern in dieselbe prozentuale Einheit umgerechnet.

Die Produktliste sowie die Rechenlogik (Ziel, Rest bis Ziel, % Zielerreichung,
Kundenrate, % Erreichung Kundenrate) sind 1:1 aus der Excel-Vorlage
("Wochenziele"-Blatt) übernommen - siehe `backend/src/seedData.js` und
`backend/src/weekLogic.js`. Die Startwerte für die Wochenziele stammen aus der
Excel; danach kann der Admin sie im Admin-Panel explizit speichern. Änderungen
gelten global, auch bei der Anzeige vergangener Kalenderwochen. Nur die
Kundenzahl und die erfassten Absätze gehören zur ausgewählten Kalenderwoche.

Summenprodukte zeigen eigene direkte Einträge plus ihre Komponenten. Allgemeine
Absatzsummen zählen direkte Einträge genau einmal, damit Komponenten nicht
doppelt gezählt werden. Die Aufschlüsselung startet schreibgeschützt; Bearbeiten
muss bewusst aktiviert werden. Ihr CSV-Export enthält die gesamte bestätigte
Woche, einschließlich separat ausgewiesener Summenprodukte.

Erfassungsentwürfe bleiben bei Fehlern und Navigation erhalten; nach einem Reload
werden unbestätigte Werte zur Prüfung angeboten. „Gespeichert“ bedeutet eine
Serverbestätigung. Dies ersetzt keine serverseitige Konfliktversionierung für
gleichzeitige Änderungen derselben Zelle durch mehrere Personen.

## Stand der Frontend-Optimierung

Der [Optimierungsplan](docs/frontend-optimierungsplan.md) enthält die laufende
Checkliste. Der [Abnahmebericht](docs/frontend-optimierung-abnahme.md) trennt
technische Nachweise von noch offenen Browser- und Mitarbeitertests.
Die Komponentenübersicht ist lokal im Vite-Entwicklungsmodus nach Anmeldung
unter `/designsystem` erreichbar, nicht im Produktionsbuild.

Prüfkommandos (im Ordner `frontend`):

```powershell
npm.cmd test
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
```

Backend-Integrationstests vom Repository-Stamm aus:

```powershell
node --test backend/test/chat-reliability.test.cjs backend/test/provisionierung.test.cjs backend/test/entry-totals.test.cjs backend/test/provisionierung-text.test.js backend/test/wochenplan.test.cjs
```

Die Tests nutzen temporäre Datenbanken, nicht die Shop-Datenbank. Frontend und
Backend gemeinsam aktualisieren: Der Umbau ergänzt direkte Mengen im API-Vertrag,
Chat-Sendebestätigungen und die bildgebundene Textfassung. Neue SQLite-Tabellen
werden beim Backend-Start additiv angelegt. Vor einem produktiven Update ein
Datenbank-Backup erstellen; dieses Redesign wurde noch nicht veröffentlicht.

## Struktur

```
backend/    Node.js/Express-API + SQLite (better-sqlite3) + Socket.IO
frontend/   React 19 / Vite / TypeScript, Tailwind CSS v4 + shadcn/ui,
            TanStack Query; ausgeliefert über nginx
docs/       Frontend-Redesign-Plan und Abnahme-Checkliste
docker-compose.yml
```

Der Frontend-Code liegt unter `frontend/src`:

```
components/ui/        shadcn-Bausteine (generiert)
components/shared/    eigene Bausteine (WeekPicker, KpiCard, Stepper, …)
components/layout/    App-Shell, Sidebar, Bottom-Nav, Seitenkopf
features/<bereich>/   je Seite: Komponenten + TanStack-Query-Hooks
lib/                  API-Client, Formatierung, ISO-Wochen, CSV
```

## Lokal am PC testen (Windows, Docker Desktop)

Wenn Docker Desktop bereits installiert ist (z. B. weil FinanceAgent schon
darüber läuft), reicht ein Doppelklick auf `start.bat` im Ordner: legt beim
ersten Mal `.env` an, baut die Container und öffnet danach automatisch
`http://localhost:8090` im Browser. Zum Beenden `stop.bat` doppelklicken.

Alternativ per PowerShell/Eingabeaufforderung im Ordner:
```powershell
copy .env.example .env
docker compose up -d --build
```
Danach `http://localhost:8090` öffnen. `docker compose down` stoppt wieder.

## Erste Einrichtung auf dem Raspberry Pi

1. Diesen Ordner auf den Pi bringen (z. B. `git clone`, `scp -r`, oder über ein
   Netzlaufwerk kopieren).
2. Einmalig Umgebungsdatei anlegen:
   ```bash
   cp .env.example .env
   ```
   Optional in `.env` gleich ein eigenes Start-Admin-Passwort setzen
   (`INITIAL_ADMIN_PASSWORD`) - sonst wird beim ersten Start automatisch eins
   erzeugt und in den Server-Logs ausgegeben.
3. Container bauen und starten:
   ```bash
   docker compose up -d --build
   ```
4. Erstes Admin-Passwort ablesen (nur nötig, falls in `.env` nicht gesetzt):
   ```bash
   docker compose logs backend | grep -A3 "Admin-Konto"
   ```
5. Im Browser auf dem Pi (oder von einem Handy im selben Netzwerk) öffnen:
   ```
   http://<IP-des-Pi>:8090
   ```
   Mit `admin` + dem Passwort aus Schritt 4 einloggen und im Admin-Panel unter
   "Benutzer" die Mitarbeiter-Konten anlegen.

## Ports

| Dienst              | Port | Zweck                                   |
|---------------------|------|------------------------------------------|
| frontend (nginx)    | 8090 | Web-App (das, was Mitarbeiter aufrufen)  |
| backend (API)        | 8091 | Nur für Debugging direkt erreichbar       |

Diese Ports kollidieren nicht mit FinanceAgent (8080/8081/8443) - beide können
gleichzeitig auf demselben Pi laufen.


## Laufender Betrieb

- **Neue Woche**: nichts zu tun - die App legt beim ersten Zugriff auf eine
  neue Kalenderwoche automatisch neue Zielwerte an (Kopie der Vorwoche). Der
  Admin kann sie unter "Admin → Wochenziele" jederzeit anpassen.
- **Kunden in KW**: trägt der Admin im Wochenmonitoring in der Kachel "Kunden
  in KW" ein (wird für die Kundenraten-Berechnung gebraucht, wie `$W$1` in der
  Excel).
- **Mitarbeiter verwalten**: "Admin → Benutzer" - anlegen, deaktivieren,
  Passwort zurücksetzen. Es muss immer mindestens ein aktives Admin-Konto
  bestehen bleiben.
- **Wochenplan pflegen**: "Admin → Wochenplan" - Schichten und Personen anlegen,
  ändern, sortieren, entfernen. Personen sind unabhängig von den Login-Konten
  (Aushilfen brauchen keins); neue Konten erscheinen nicht automatisch im Plan.
  Geänderte Schichtzeiten gelten ab heute, vergangene Tage bleiben unverändert.
  Die Wochenstunden rechnen pro Arbeitstag 30 Minuten Pause heraus.
  Feiertag, Urlaub, Abwesenheit, Heiligabend und Silvester zählen wie ein normaler Tag (7,5 Std.),
  zusammen höchstens bis 38 Stunden.
- **Schulferien**: Die NRW-Termine für die Schultage der Azubis stehen bis zum Schuljahr
  2029/30 in `backend/src/schoolHolidays.js` und müssen danach ergänzt werden.
- **Daten sichern**: Die SQLite-Datenbank liegt im Docker-Volume
  `monitoring_data`. Sicherung z. B. mit:
  ```bash
  docker run --rm -v monitoring-shop_monitoring_data:/data -v "$PWD":/backup \
    alpine tar czf /backup/monitoring-backup-$(date +%F).tar.gz -C /data .
  ```

## Update (nach Code-Änderungen)

```bash
docker compose down
docker compose up -d --build
```

Die Daten (Benutzer, Einträge, Ziele) bleiben im Volume erhalten.

## Entwicklung / lokal testen (ohne Docker)

```bash
# Backend
cd backend && npm install && npm start        # http://localhost:8080

# Frontend (separates Terminal)
cd frontend && npm install && npm run dev      # http://localhost:5173
```

Der Vite-Dev-Server leitet `/api`- und `/socket.io`-Aufrufe automatisch an
`localhost:8080` weiter (siehe `frontend/vite.config.ts`).

Weitere Skripte im Ordner `frontend`:

```bash
npm run typecheck   # TypeScript prüfen
npm run lint        # ESLint (inkl. jsx-a11y)
npm run build       # Produktions-Build wie im Docker-Image
```

Der Umbau der Oberfläche ist in `docs/frontend-redesign-plan.md` beschrieben,
die Abnahme-Kriterien in `docs/abnahme-checkliste.md`.
