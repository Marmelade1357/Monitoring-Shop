# Frontend-Optimierung: Implementierung und Abnahme

Stand: 05.09.2026 · Branch: `feature/ui-redesign` · Kontext: überwiegend Desktop im Shop.

## Aussagekraft

Die Implementierung wurde anhand des Quellcodes und automatisierter Tests geprüft.
Eine Browser-Verbindung stand nicht zur Verfügung. Es gibt deshalb noch keine
visuelle Freigabe, WCAG-Konformitätsbestätigung, gemessenen Aufgabenzeiten oder
belegte Vorher/Nachher-Verbesserungsquoten. Die frühere `abnahme-checkliste.md`
beschreibt den vorherigen Redesign-Stand und ist kein Nachweis für diese Umsetzung.

## Planabgleich

| Bereich | Implementiert / im Code geprüft | Noch zu prüfen |
|---|---|---|
| App-Rahmen | Gemeinsame Bezugskanten und Seitenränder, Navigationsgruppen, mobil beschriftete Navigation, prominenter Countdown | Alle Auflösungen, überdeckter Fokus, Zoom |
| Monitoring | Vergleichsliste, Suche, Filter, Gruppierung, optionale Tages-/Ratenspalten, verlinkbare Details, neutrale Zielbewertung | Auffindbarkeit und Verständnis im Shop |
| Erfassung | Suche, Wochen-/Tagesansicht, geordnete Schreibvorgänge, separate Entwürfe, Retry und bestätigter Speicherstatus | Reales langsames Netz, Touch, Mehrbenutzerabläufe |
| Aufschlüsselung | Expliziter Bearbeitungsmodus, Entwürfe, eindeutiger Exportumfang, direkte Beiträge ohne Doppelzählung | Admin-Aufgaben und großer Datenbestand |
| Verwaltung | Globale Zielgeltung, explizites Speichern/Verwerfen, Suche, Formularzustände und zentraler Upload-Einstieg | Tastatur- und Dialogabläufe vollständig |
| Chat | Entwürfe/Outbox, idempotente Sendebestätigung, begrenzte Lesebestätigung, IME-sicherer Composer, Fehlerwiederholung | Echtes Reconnect, Scrollposition, mobile Tastatur |
| Provisionierung | Vorschau vor Veröffentlichung, Vollbild-/Zoomtasten, Textfassung für exakte Bildversion | Repräsentative Bilder, Zoom und redaktionelle Vollständigkeit der Textfassung |
| Anmeldung/Konto | Ruhiges Layout, Labels, Passwortmanager-Unterstützung, Status und Rückkehr zum gewünschten Ziel | Screenreader und vollständige Autofill-Prüfung |
| Designsystem | Gemeinsame Tokens/Komponenten, Zustandsübersicht im Entwicklungsmodus | Gerenderte Kontraste und alle Interaktionszustände |

Phasen 1–5 wurden als zusammenhängende Implementierung durchgeführt; die geplanten
visuellen Entwurfs- und Prototypprüfungen konnten dabei nicht nachgewiesen werden.
Phase 0 ist nur hinsichtlich Quellcode und Fachlogik abgeschlossen. Phase 6 ist
technisch prüfbar, visuell offen; Phase 7 erfordert repräsentative Teilnehmer.

## Technische Nachweise

- Frontend: 29 Tests in sechs Dateien für Zahlenfelder, Entwurfsversionen,
  serielle Mutationen, Fehler ohne falsche Speicherbestätigung, Produktdetail-URL,
  Kundenzahl-Fehler und Fortschritts-ARIA. Davon 14 Prüfungen ausgewählter
  Light-/Dark-Farbtokenpaare, keine vollständige gerenderte Kontrastprüfung.
- Backend: vier Integrationstests mit isolierten temporären Datenbanken für
  idempotentes Chat-Senden und Lesebestätigungen, bildgebundene Textfassung mit
  Admin-Autorisierung und Textlängenvalidierung sowie direkte Beiträge in bearbeitbaren Summenprodukten.
- Typecheck, Lint und Produktionsbuild: finaler Lauf im Optimierungsplan protokolliert.
- Produktionsbuild: bestehende Warnung zur Größe des Hauptchunks; Laufzeit,
  Core Web Vitals und Verhalten auf dem Shop-Gerät sind noch nicht gemessen.

## Bewusste technische Grenzen

- Serialisierung gilt pro angemeldetem Bearbeiter/Woche. Das Backend bietet
  weiterhin keine versionsbasierte Konfliktauflösung zwischen mehreren Clients.
- Browser-Entwürfe sind lokale Wiederherstellungshilfen, kein serverseitiges Backup.
  Unbestätigte Entwürfe nach Reload werden nicht stillschweigend erneut gesendet.
- Die Textfassung des Provisionsplans muss ein Admin fachlich vollständig pflegen.
  Sie wird bei abweichender Bildversion nicht als passend angezeigt.
- Keine produktive Bereitstellung oder Änderung echter Shop-Daten durchgeführt.

## Offene manuelle Abnahme

Nach Nutzerfeedback wurden fehlende Abschnittsabstände (Kollision von Tailwind-4-
`space-y` mit Kind-Margins) auf echte Flex-Gaps umgestellt. Die eingeklappte
Navigation ist nun 72 px breit mit 48-px-Flächen und 24-px-Navigationsicons;
Logo und Kontomenü werden mittig ausgerichtet. Erneute technische Prüfung:
29 Frontend-Tests, Typecheck, Lint und Build erfolgreich. Browser-Erkennung erneut
ohne Ergebnis; diese Nachbesserungen sind noch nicht visuell freigegeben.

- [ ] Light/Dark bei 360/390, 768, 1280, 1440 und 1920 px dokumentieren.
- [ ] 200 % Zoom sowie Reflow bei 320 CSS-Pixel prüfen.
- [ ] Kernaufgaben vollständig per Tastatur, Dialogfokus und Screenreader-Stichproben prüfen.
- [ ] Gerenderte Kontraste, Touchflächen, reduzierte Bewegung und lange Produktnamen prüfen.
- [ ] Offline/Timeout/Reconnect und Wochenwechsel während laufender Speicherung prüfen.
- [ ] Chat mit zwei Konten, langen Verläufen und ungelesenen Nachrichten prüfen.
- [ ] Provisionsbild und Textfassung mit realistischen, nicht sensiblen Beispieldaten prüfen.
- [ ] Reale Shop-Auflösung, Browser und Leistungswerte protokollieren.

## Fallstudie: auszufüllendes Prüfprotokoll

Ausgangshypothese: Vergleichbare Zeilen, gezielte Details und explizite
Speicherzustände reduzieren Suchaufwand und Unsicherheit gegenüber der früheren
kartenlastigen Darstellung. Dies ist eine Hypothese, noch kein Nutzerergebnis.

Aufgaben: heutigen Absatz erfassen; offene Produktziele und Fehlmenge finden;
Kundenrate erklären; vergangene Woche korrigieren; globale Ziele ändern;
fehlgeschlagene Speicherung und Chat-Nachricht wiederholen.

Für jede Aufgabe erfassen: anonymisierte Teilnehmerkennung und Rolle, Gerät,
Datensatz, Version, Erfolg ohne Hilfe, Dauer, Fehler, Hilfestellung, Verständnis
und Beobachtung. Vorher/Nachher mit identischen anonymisierten Daten und
wechselnder Reihenfolge vergleichen. Zwei formative Runden mit etwa fünf
Personen anstreben; Befunde beheben und erneut testen. Keine Ergebnisse ergänzen,
bevor die entsprechenden Beobachtungen vorliegen.
