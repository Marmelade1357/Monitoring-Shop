# Absatz-Monitoring (Monitoring Shop)

Web-App als Ersatz für `Tages_und_Wochenmonitoring.xlsm`: Mitarbeiter tragen ihre
Absätze über ihr Handy ein, der Admin sieht alles zentral - inkl. wer was
eingetragen hat. Läuft per Docker parallel zu anderen Diensten auf dem Pi
(z. B. FinanceAgent), auf eigenen Ports.

## Was die App macht

- Jede Person hat einen eigenen Login (Benutzername/Passwort).
- Jeder trägt für "Heute" (oder rückwirkend) pro Produkt seine Anzahl ein
  (großer +/- Stepper, mobil optimiert).
- **Team-Fortschritt**: alle sehen die Wochen-Summe je Produkt (Ziel, Mo-Sa,
  Rest bis Ziel, %-Zielerreichung, Kundenrate) - aber **ohne** zu sehen, wer
  wie viel beigetragen hat.
- **Admin-Panel**: sieht zusätzlich die Aufschlüsselung je Mitarbeiter, pflegt
  Wochenziele & Kundenrate-Soll pro Kalenderwoche, trägt "Kunden in KW" ein,
  legt Mitarbeiter-Konten an/deaktiviert sie/setzt Passwörter zurück.

Die Produktliste sowie die Rechenlogik (Ziel, Rest bis Ziel, % Zielerreichung,
Kundenrate, % Erreichung Kundenrate) sind 1:1 aus der Excel-Vorlage
("Wochenziele"-Blatt) übernommen - siehe `backend/src/seedData.js` und
`backend/src/weekLogic.js`. Die Startwerte für die Wochenziele stammen aus der
Excel; danach kann der Admin sie pro Woche im Admin-Panel anpassen (wird beim
Wechsel in eine neue Woche automatisch von der Vorwoche übernommen, falls
nichts geändert wird).

## Struktur

```
backend/    Node.js/Express-API + SQLite-Datenbank (better-sqlite3)
frontend/   React/Vite-Web-App (mobile-first), ausgeliefert über nginx
docker-compose.yml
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

## Auf dem Handy nutzen

Auf dem Handy im WLAN `http://<IP-des-Pi>:8090` öffnen und über den
Browser-Menüpunkt "Zum Startbildschirm hinzufügen" ablegen - dann startet die
App wie eine normale App-Kachel, ganz ohne App Store.

## Laufender Betrieb

- **Neue Woche**: nichts zu tun - die App legt beim ersten Zugriff auf eine
  neue Kalenderwoche automatisch neue Zielwerte an (Kopie der Vorwoche). Der
  Admin kann sie unter "Admin → Wochenziele" jederzeit anpassen.
- **Kunden in KW**: trägt der Admin unter "Admin → Kunden in KW" ein (wird für
  die Kundenraten-Berechnung gebraucht, wie `$W$1` in der Excel).
- **Mitarbeiter verwalten**: "Admin → Benutzer" - anlegen, deaktivieren,
  Passwort zurücksetzen. Es muss immer mindestens ein aktives Admin-Konto
  bestehen bleiben.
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

Der Vite-Dev-Server leitet `/api`-Aufrufe automatisch an `localhost:8080`
weiter (siehe `frontend/vite.config.ts`).
