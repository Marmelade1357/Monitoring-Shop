# Frontend-Optimierungsplan

Stand: 05.09.2026. Status: Implementierung im Branch `feature/ui-redesign` technisch geprüft; visuelle Abnahme und Mitarbeitertests offen.

## Aktueller Umsetzungsstand

### Nachbesserung nach Nutzerfeedback: Abstände und Seitenleiste

- [x] Ursache des fehlenden Abstands zwischen Team-KPIs und Ansichtswechsel behoben: Tailwind-4-`space-y` kollidierte mit `mb-0`; Abschnittslayout auf `gap` umgestellt.
- [x] Aufschlüsselung einschließlich beider Unteransichten, Verwaltungsseiten und Provisionierung auf gemeinsame Abschnittsabstände umgestellt.
- [x] Eingeklappte Navigation von 48 auf 72 px verbreitert, Navigationsflächen auf 48 px und Icons auf 24 px vergrößert; Logo und Kontomenü zentriert.
- [x] 29 Frontend-Tests, Typecheck, Lint und Build nach der Nachbesserung erfolgreich.
- [ ] Visuell verifizieren: Browser-Verbindung erneut geprüft, weiterhin kein Browser verfügbar. Die gemeldeten Darstellungsfehler zeigen ausdrücklich, dass die bisherige Codeprüfung keine visuelle Abnahme ersetzt.

### Gesamtumsetzung

Fortschritt wird bei jeder abgeschlossenen Etappe aktualisiert. Ein Haken bezeichnet nur den konkret genannten Umfang, keine pauschale Qualitätszertifizierung.

- [x] Desktop im Shop als primären Nutzungskontext festgelegt.
- [x] Quellcode und Backend-Zielgeltung geprüft: Produktziele gelten global über alle Kalenderwochen.
- [x] Gemeinsamen Seitenrahmen, Navigationsgruppen, Abstände, lesbare mobile Navigation und prominenten Countdown umgesetzt.
- [x] Wochenmonitoring als Vergleichsliste mit Suche, Filtern, stabilen Kategorien, optionalen Vergleichsspalten und verlinkbaren Produktdetails umgesetzt.
- [x] Neutrale Fortschrittsdarstellung und korrekte ARIA-Werte bei Übererfüllung umgesetzt.
- [x] Erfassung mit Produktsuche, separaten Entwürfen, geordneten Schreibvorgängen und sichtbarer Fehlerwiederholung umgesetzt.
- [x] Globalen Speicherhinweis korrigiert; fehlgeschlagene Mutationen werden nicht als gespeichert bestätigt.
- [x] Zielverwaltung mit explizitem Speichern/Verwerfen und je Admin gespeicherten Entwürfen umgesetzt.
- [x] Aufschlüsselung mit bewusst aktiviertem Bearbeitungsmodus und eindeutigem CSV-Umfang umgesetzt.
- [x] Benutzer-/Produktverwaltung und Anmelde-/Kontodialoge überarbeitet.
- [x] Chat mit Entwürfen, bestätigtem Senden, idempotenter Wiederholung, Scroll-/Lesestatus und Fehlerbehandlung umgesetzt.
- [x] Provisionierung mit Vorschau vor Upload, explizitem Zoom und pflegbarer Textfassung umgesetzt; Textfassung an exakte Bildversion gebunden.
- [x] Erste technische Integration geprüft: 13 Frontend-Interaktionstests und 2 Backend-Integrationstests bestanden; Typecheck und Lint bestanden.
- [x] Direkte Beiträge in Summenprodukten bei Gesamtsummen korrekt berücksichtigen und regressionsprüfen; bestehende Bearbeitbarkeit erhalten.
- [x] Interne Komponentenübersicht (`/designsystem` im Entwicklungsmodus), README und Abnahmebericht mit Planabgleich erstellen.
- [x] Abschließende technische Prüfung: 29 Frontend-Tests, 4 Backend-Integrationstests, Typecheck, Lint und Produktionsbuild erfolgreich (05.09.2026); Chunkgrößenwarnung dokumentiert.
- [x] Implementierung in nachvollziehbaren Commits im aktuellen Branch festgehalten: `c7bb907` (Grundsystem), `383e685` (Kernabläufe/Tests), `3bf4b19` (Chat), `c41a2f8` (Konto/Provisionierung), `4ec2bf2` (Dokumentation/Komponentenübersicht); ergänzender Test im anschließenden Testcommit.
- [ ] Visuelle Prüfung in Light/Dark, auf vereinbarten Bildschirmgrößen und mit Zoom durchführen (Browser-Verbindung derzeit nicht verfügbar).
- [ ] Reale Aufgaben mit Mitarbeitern durchführen und Vorher/Nachher-Fallstudie mit tatsächlichen Ergebnissen vervollständigen (erfordert Teilnehmer).

Aktuelle Grenze: Automatisierte DOM-Tests prüfen Verhalten, nicht die tatsächliche Darstellung im Browser. Es werden keine visuellen Messungen oder Nutzertestergebnisse vorgetäuscht.

## 1. Ziel und Rahmen

Das gesamte Frontend wird als Arbeitswerkzeug für den Shop neu durchdacht. Primärer Nutzungskontext laut Nutzer: Desktop im Shop. Smartphone und Tablet bleiben vollständig bedienbar, bekommen aber passende, vereinfachte Arbeitsabläufe.

„Perfekt“ bezeichnet hier ein überprüfbares Qualitätsziel: Menschen finden die richtigen Informationen, erledigen ihre Aufgaben zuverlässig und verstehen den Zustand ihrer Daten. Ein schöner Screenshot oder ein bestandenes automatisches Audit reicht dafür nicht aus.

Dieser Plan entwickelt den bisherigen Redesign-Plan weiter. Dessen historische Ist-Analyse beschreibt teilweise das Frontend vor dem bereits umgesetzten Redesign und ist keine aktuelle Fehlerliste. Die vorhandene Abnahme-Checkliste ist kein Nachweis einer visuellen Prüfung.

Ausgangspunkte:

- React, TypeScript, Tailwind und shadcn/Radix weiterverwenden. Kein Frameworkwechsel erforderlich.
- Markenfarbe Magenta, etablierte Seitenbezeichnungen und prominenter Quartals-Countdown bleiben Ausgangspunkt der Gestaltung; so sind sie im bisherigen Plan fachlich begründet.
- Bestehende Rollen, Fachberechnungen, Exporte, Bild-Zoom und Wochenkontext erhalten.
- Fachlogikänderungen und neue Backend-Funktionen gesondert ausweisen. Ein UI-Umbau darf Kennzahlen nicht stillschweigend umdefinieren.
- Bestehende lokale Änderungen, insbesondere an der Provisionierungsseite, bei späterer Umsetzung berücksichtigen.
- Die Umsetzung und eigenständige Commits sind seit dem Folgeauftrag autorisiert. Eine Veröffentlichung ist nicht Bestandteil der bisherigen Ausführung.

## 2. Leitentscheidungen

1. Jede Seite bekommt eine erkennbare Hauptaufgabe und eine darauf abgestimmte Informationshierarchie.
2. Desktop-Vergleiche erfolgen bevorzugt in ausgerichteten Zeilen und Spalten. Karten sind für eigenständige Inhalte und Zusammenfassungen vorgesehen.
3. Primärinformationen sind sofort sichtbar; selten benötigte Details werden gezielt geöffnet.
4. Wiederkehrende Elemente haben dieselbe Position, Bedeutung und Bedienung.
5. Farbe signalisiert Auswahl, Handlung oder belegbaren Status. Niedrige Wochenprozente sind allein kein Warnsignal.
6. Eingaben bleiben bei Fehlern nachvollziehbar und wiederherstellbar. „Gespeichert“ setzt eine Bestätigung voraus.
7. Dichte wird nach Aufgabe gestaltet: kompakte Vergleichstabellen, großzügigere Formulare und Touch-Eingaben.
8. Qualität wird anhand realer Aufgaben und gemessener Darstellung belegt.

## 3. Aktuelle Befunde und Prüfbedarf

Die folgenden Befunde stammen aus dem Quellcode. Eine Browser-Verbindung war bei der Bestandsaufnahme nicht verfügbar. Tatsächliche Überläufe, Kontraste und Abstände müssen in Phase 0 gemessen werden.

| Priorität | Befund / Quelle | Konsequenz |
|---|---|---|
| Hoch | `wochenmonitoring/product-card.tsx`: mehrere gleichzeitige Kennzahlendarstellungen pro Karte | Hauptaussage und Details neu gewichten |
| Hoch | `shared/goal-progress.tsx`: unter 60 % rot, ohne Zeitkontext | Fortschritt neutral; Warnlogik gesondert definieren |
| Hoch | `shared/day-bars.tsx`: Skalierung pro Produkt auf dessen Maximum | Keine produktübergreifende Vergleichbarkeit suggerieren |
| Hoch | `wochenmonitoring-page.tsx`: ungewichteter Durchschnitt der Produktprozente | Aggregation erklären, im Überblick zurückstufen |
| Hoch | `wochenmonitoring-page.tsx`: Sortierung hebt Kategorien auf | Gruppierung und Sortierung unabhängig gestalten |
| Hoch | `chat/composer.tsx` leert Entwurf unmittelbar; `conversation.tsx` meldet Sendefehler danach | Entwurf bzw. fehlgeschlagene Nachricht erhalten und erneutes Senden ermöglichen |
| Hoch | `admin/targets-tab.tsx` beschreibt globale Produktziele; README beschreibt Ziele je KW | Backend-Verhalten prüfen, verbindliche Fachbeschreibung erstellen, UI-Texte angleichen |
| Mittel | `layout/app-shell.tsx`: unterschiedliche horizontale Raster für Kopf und Inhalt | Gemeinsame Bezugskanten definieren und visuell prüfen |
| Mittel | `shared/kpi-strip.tsx`: mobile Kennzahlen horizontal scrollbar, Scrollbar verborgen | Wichtige Informationen ohne Entdeckungsaufwand sichtbar machen |
| Mittel | `product-card.tsx`: Produktname abgeschnitten, Kundenrate kompakt ohne Label | Verständliche Namen und Bezeichnungen priorisieren |
| Mittel | Alte Abnahme nennt Touchflächen ≥44 px erfüllt und gleichzeitig `h-9` | Kriterien und tatsächliche Messwerte getrennt dokumentieren |
| Mittel | Farb-Kontrastangaben in Plan und CSS/Checkliste widersprechen sich | Gerenderte Farbkombinationen messen, keine Kommentarwerte übernehmen |

## 4. Informationsarchitektur und App-Rahmen

Die Navigation bleibt vertraut, bekommt aber eine klare Gruppierung:

| Bereich | Seiten | Zweck |
|---|---|---|
| Tagesgeschäft | Aktuelle Absätze, Wochenmonitoring | Erfassen und Teamstand verstehen |
| Zusammenarbeit und Referenz | Chat, Provisionierung | Austausch und Nachschlagen |
| Administration | Aufschlüsselung, Admin | Beiträge analysieren und Stammdaten verwalten |
| Konto | Farbschema, Passwort ändern, Abmelden | Persönliche Einstellungen |

Desktop: beschriftete Seitenleiste, optional einklappbar. Keine zusätzliche Dashboard-Startseite: Die tägliche Erfassung bleibt direkt erreichbar. Navigation, Seitentitel und Hauptinhalt bilden feste Bezugspunkte.

Seitenkopf: Titel und kurze, bei Bedarf eingesetzte Erklärung; Wochenwahl auf Wochenseiten immer am gleichen Ort. Quartals-Countdown als gut lesbare Kennzahl mit eindeutiger Einheit und Berechnungsbeschreibung. Seine Prominenz bleibt erhalten, ohne jede Seite mit weiteren Kennzahlkacheln zu füllen.

Seitenübergreifend:

- Wochenkontext bei Wechsel zwischen Erfassung, Monitoring und Aufschlüsselung behalten; aktuelle und historische Woche sichtbar unterscheiden.
- Filter aktiv kennzeichnen, Trefferzahl und Zurücksetzen anbieten. Eine gespeicherte Einstellung darf keine unerklärlich leere Seite verursachen.
- Aufgeklappte Gruppen je Seite speichern, damit Aktionen auf einer Seite keine andere unerwartet verändern.
- Browser-Zurück, Reload und direkte Links für wichtige Detailzustände definieren und prüfen.
- Globale Ziele in der Administration nicht durch eine Wochenwahl als wochenbezogene Einstellung darstellen.
- Mobile Navigation mit lesbaren Labels; Kernaufgaben ohne Umweg, Konto und Administration über „Mehr“. Keine verkleinerte Schrift als Standardlösung für zu lange Labels.

## 5. Zielbild je Seite

### Aktuelle Absätze

Hauptaufgabe: eigene Verkäufe schnell und korrekt eintragen.

- Desktop: Wochenraster als zentrale Arbeitsfläche. Produktnamen und Spaltenköpfe beim Scrollen sichtbar halten, ohne Inhalte zu verdecken.
- Heute eindeutig markieren; ausgewählten Tag, Zukunft, Feiertag und rückwirkende Eingabe verständlich unterscheiden.
- Eigene Eingaben und Team-Referenzwerte räumlich und sprachlich unterscheiden. Bestehende fachliche Spaltenzuordnung bewahren und mit Nutzern auf Verständnis prüfen.
- Team-KPIs gegenüber der Eingabe zurückstufen. Quartals-Countdown und notwendiger Kontext bleiben sichtbar.
- Bei Bedarf Produktsuche; Kategorien und Reihenfolge stabil. Kein automatisches Umsortieren während der Eingabe.
- Tab, Enter, Escape und Pfeiltasten erhalten ein dokumentiertes Verhalten. Escape verwirft nur den unbestätigten Entwurf; bestätigte Werte werden dadurch nicht zurückgesetzt.
- Speichern pro betroffener Eingabe anzeigen; Fehler mit Wiederholungsmöglichkeit und erhaltenem Entwurf. Schnelle Folgeeingaben und Live-Aktualisierungen gezielt prüfen.
- Mobil: Tagesliste mit 44–48 px Bedienzielen, direkter Zahleneingabe und sichtbarem Datum. Wochenraster bleibt ergänzende Ansicht.

### Wochenmonitoring

Hauptaufgabe: Teamfortschritt und fehlende Mengen schnell vergleichen.

Desktop-Aufbau, von oben nach unten:

1. Wochenkontext und Quartals-Countdown.
2. Kompakte Zusammenfassung: erreichte/offene Produktziele, verbleibende Arbeitstage. Kundenanzahl klar beschriftet und für Admins explizit bearbeitbar.
3. Werkzeugleiste: Suche, Statusfilter mit Anzahl, Kategorie, Sortierung; fortgeschrittene Optionen nachgeordnet.
4. Vergleichsliste: Produkt | Ist / Ziel | Fortschritt | Noch offen | Details.
5. Produktdetails: Tageswerte, Kundenrate inklusive Soll und verständlicher Erklärung, Hinweis auf berechnete Produkte.

Regeln:

- „Alle“ als nachvollziehbarer Standard; stabile Kategorie-/Produktreihenfolge. „Offene Ziele“ gezielt wählbar.
- Kein Ziel, offenes Ziel und erreichtes Ziel sind eigenständige Zustände. Zielüberschreitung korrekt als Zahl zeigen.
- Fehlende Daten und gemessene Null unterscheiden, soweit die API diese Unterscheidung unterstützt. Andernfalls Datenbegrenzung offen benennen.
- Kundenrate nicht als Conversion-Prozent umdeuten. Kundenbasis, Berechnung und Stand verständlich erklären.
- Durchschnittliche Zielerreichung zunächst nur ergänzend. Berechnete Produkte und ihre Komponenten auf Doppelgewichtung prüfen.
- Fortschrittsbalken neutral, Erfolg bei erreichtem Ziel. Zeitabhängige Prognosen erst nach fachlicher Definition der Arbeitstage, Tagesverteilung und Datenvollständigkeit.
- Ein Detailpanel ersetzt keine Vergleichsansicht: Falls Mitarbeiter Tages- oder Kundenratenvergleich regelmäßig benötigen, dafür gezielt zuschaltbare Spalten anbieten.
- Mobil: dieselbe Priorität in kompakten Produktzeilen; Details aufklappbar, zentrale Aussage ohne horizontales Scrollen.

### Aufschlüsselung

Hauptaufgabe: Beiträge einzelner Mitarbeiter nachvollziehen und bei Bedarf korrigieren.

- „Nach Mitarbeiter“ und „Nach Produkt“ als klar benannte Perspektiven behalten.
- Zeitraum, aktive Person und Filter direkt über dem Ergebnis zeigen.
- Summen und berechnete Produkte fachlich sauber erklären; keine Doppelzählung in Gesamtwerten.
- Lesemodus als ruhiger Standard; Bearbeiten explizit aktivieren. Beim Editieren Mitarbeiter, Produkt und Datum eindeutig anzeigen.
- Exportbeschriftung nennt den Umfang. Filterwirkung auf Export verbindlich definieren und in der UI anzeigen.
- Keine Ranglisten oder Leistungsbewertung ohne fachlichen Auftrag; bestehende „Top“-KPIs auf tatsächlichen Nutzen prüfen.

### Chat

Hauptaufgabe: Nachrichten lesen und zuverlässig versenden.

- Desktop: Gesprächsliste und aktive Unterhaltung; klare Empfängeranzeige und Ungelesen-Markierung.
- Eingabe bleibt erreichbar; beim Lesen älterer Nachrichten springt die Ansicht nicht ungefragt nach unten.
- Entwurf pro Gespräch erhalten. Sendestatus: ausstehend, bestätigt, fehlgeschlagen; Fehler mit erneutem Senden.
- Verbindungszustand anhand tatsächlicher Verbindung, nicht allein anhand eines vorhandenen Socket-Objekts behandeln.
- Wiederholtes Senden darf keine stillen Duplikate erzeugen. Vor Umsetzung prüfen, ob dafür eine additive Backend-Idempotenz nötig ist.
- Enter/Shift+Enter am Desktop verständlich; Texteingabe mit IME und mobiler Tastatur prüfen.
- Leertexte unterscheiden Team-Chat und Direktnachricht. Löschen zeigt Wirkung und Empfängerumfang.
- Mobil: Liste → Gespräch → Zurück, mit erhaltenem Entwurf und Scrollposition.

### Provisionierung

Hauptaufgabe: aktuellen Plan lesen und Details erkennen.

- Dokumentfläche priorisieren; Aktualisierungsstand und Zoom gut auffindbar.
- Vollbild, Vergrößern, Verkleinern und Zurücksetzen explizit bedienbar; Tastatur und Touch prüfen.
- Admin-Upload mit Vorschau, verständlichen Dateianforderungen, Fortschritt und Fehlerbehandlung; vorhandenes Bild bis zum bestätigten Ersatz erhalten.
- Bildinhalt ist mit einem allgemeinen Alt-Text nicht barrierefrei erschlossen. Strukturierte Textalternative als fachlichen Zusatzbedarf aufnehmen; Aufwand und Pflegeprozess separat klären.

### Administration

- Benutzer: aktive, ausstehende und deaktivierte Konten klar unterscheiden; Suche, Freischalten und Bearbeiten auffindbar.
- Rollen-/Statusänderungen zeigen betroffene Person und Konsequenz. Schutzregeln für das letzte Admin-Konto bleiben erhalten.
- Produkte: Kategorie, Aktivität und berechnete Produkte verständlich darstellen. Deaktivieren versus Löschen mit Folgen erklären.
- Ziele: Geltungsbereich direkt an der Arbeitsfläche sichtbar. Nach Backend-Prüfung vorzugsweise expliziter Speichervorgang für Änderungen mit globaler Wirkung; Entwurf, Verwerfen und Anzahl geänderter Werte anzeigen.
- Einstellungen: bestehende Funktionen vollständig inventarisieren; gleiche Aktion nicht mit verschiedenen Beschriftungen an mehreren Orten anbieten.
- Formulare teilen Feldabstände, Fehlerdarstellung, Aktionenausrichtung und Fokusverhalten.

### Anmeldung und Konto

- Anmeldung bleibt Hauptaktion, Registrierung klar nachgeordnet.
- Freischaltung, fehlgeschlagene Anmeldung und Verbindungsfehler unterscheidbar formulieren.
- Passwortmanager, Autofill, sichtbare Labels und Passwortanzeige unterstützen.
- Nach Anmeldung zum ursprünglich gewünschten Ziel zurückkehren.
- Passwortänderung mit verständlichen Anforderungen und klarer Erfolgsrückmeldung; vorhandene Backend-Regeln nicht still verändern.

## 6. Verbindliches Designsystem

Die folgenden Werte sind konkrete Startwerte für Prototyp und Messung, keine bereits abgenommenen Ergebnisse.

| Ebene | Regel |
|---|---|
| Abstandsskala | 4 / 8 / 12 / 16 / 24 / 32 / 48 px; benannte Rollen für Feld, Gruppe, Abschnitt und Seitenrand |
| Seitenränder | Mobil 16 px, Desktop 24 px, große Ansichten 32 px; Kopf und Inhalt auf demselben Raster |
| Inhaltsbreiten | Datenseiten zunächst maximal 1440 px; Formulare etwa 640 px, Anmeldung etwa 440 px; breite Monitore und Zoom prüfen |
| Abschnittsabstand | 24–32 px; innerhalb zusammengehöriger Gruppen 12–16 px, Label zu Feld 8 px |
| Schrift | Inter beibehalten; Standardtext 14–16 px, Formularfelder mobil 16 px, Hilfstext 12–13 px, Titel 24 px; keine wesentliche Information in 10–11 px |
| Tabellen | Startwert 44 px Zeilenhöhe; Eingabetabellen bei nachgewiesenem Bedarf dichter, Touch-Modus großzügiger |
| Zahlen | Tabellarische Ziffern; vergleichbare Zahlen rechtsbündig, Einheit/Bezugsgröße konsistent |
| Bedienelemente | Desktop gewöhnlich 36–40 px Höhe; Touch mindestens 44×44 px, häufige Stepper 48×48 px |
| Farbe | Neutrale Arbeitsfläche; Magenta für Auswahl und primäre Aktion; Grün für bestätigten Erfolg, Rot für Fehler bzw. destruktive Aktionen |
| Flächen | Wenige Hintergrundstufen und Linien; Schatten nur bei tatsächlicher Überlagerung; keine Karte um jeden Abschnitt |
| Radien | Wenige gemeinsame Größen, z. B. 6 px für Controls und 10 px für Flächen; Pills nur für passende Status-/Filterelemente |
| Icons | Lucide, gemeinsame Größen und Strichstärke; Labels bei nicht selbsterklärenden Aktionen |
| Bewegung | Kurze funktionale Zustandswechsel; reduzierte Bewegung respektieren; keine dekorativen Zähleranimationen |

Layout-Verantwortung: App-Rahmen besitzt Seitenränder, Abschnitt besitzt vertikale Gliederung, Komponente besitzt inneres Padding. Keine kompensierenden negativen Ränder außerhalb dokumentierter Vollbreitenbereiche.

Gemeinsame Bausteine: Seitenrahmen, Seitenkopf, Abschnitt, Werkzeugleiste, Wochenwahl, Zusammenfassung, Datentabelle, Produktzeile, Detailbereich, Zahlenfeld, Speicherstatus und Formularaktionen. Vorhandene Komponenten konsolidieren, keine parallele zweite Komponentenbibliothek aufbauen.

Eine interne Komponentenübersicht zeigt beide Themes sowie normale, fokussierte, deaktivierte, ladende und fehlerhafte Zustände. Dafür ist kein neues Storybook-Setup zwingend erforderlich.

## 7. Zuverlässigkeit und Barrierefreiheit

Für jede Datenansicht werden Erstladen, Nachladen, leerer Datenbestand, leeres Filterergebnis, Fehler, veraltete Daten und fehlende Berechtigung definiert. Bestehende Daten bei Nachladefehlern nicht kommentarlos entfernen. Toasts ergänzen dauerhafte lokale Fehlermeldungen.

Für jede Mutation: Auslöser, Entwurf, ausstehender Zustand, Bestätigung, Fehler, Wiederholung und Verhalten bei Navigation dokumentieren. Optimistische Anzeige und bestätigte Speicherung unterscheiden. Paralleländerungen, Live-Updates während des Tippens und Wochenwechsel während ausstehender Speicherung gehören zur Abnahme.

Ziel ist WCAG 2.2 AA mit manueller Prüfung. Für Touch setzt das Produkt bewusst 44 px an; WCAG 2.2 AA fordert bei Zielgrößen grundsätzlich 24×24 CSS-Pixel mit definierten Ausnahmen. Diese beiden Maßstäbe getrennt dokumentieren. [W3C: Target Size Minimum](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum)

Textkontraste, UI-Kontraste, sichtbarer und nicht verdeckter Fokus, zugängliche Namen, Fehlerzuordnung, Statusmeldungen und Dialog-Fokus prüfen. Fortschrittswerte müssen innerhalb ihres ARIA-Bereichs liegen; Übererfüllung zusätzlich als verständlicher Text.

Bei 200 % Zoom und 320 CSS-Pixel Breite bleiben Kernaufgaben nutzbar. Zweidimensionale Datentabellen dürfen einen eigenen Scrollbereich benötigen; Seitenrahmen und übrige Inhalte müssen umbrechen. [W3C: Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow)

Details werden gezielt nachgeordnet, aber für häufige Vergleiche weiterhin gemeinsam sichtbar gemacht. [Nielsen Norman Group: Progressive Disclosure](https://www.nngroup.com/articles/progressive-disclosure/)

## 8. Umsetzung in überprüfbaren Etappen

| Phase | Arbeit und Ergebnis | Voraussetzung / Abschluss |
|---|---|---|
| 0 – Bestandsaufnahme | Laufende App für Mitarbeiter und Admin prüfen; alle Funktionen/Zustände inventarisieren; Screenshots, echte Aufgaben und Ausgangszeiten erfassen; Zielsemantik mit Backend abgleichen | Browserzugang und geeignete Testdaten; belegte Problemliste, offene Fachfragen dokumentiert |
| 1 – Struktur und Entwurf | Seitenhierarchie und grobe Entwürfe für alle Seiten; detaillierte Desktop-/Mobilentwürfe für Erfassung und Monitoring | Hauptaufgaben, Pflichtinformationen und Begriffe sind eindeutig |
| 2 – Referenz und System | App-Rahmen, Tokens, gemeinsame Komponenten; klickbarer Prototyp von Erfassung und Monitoring mit realistischen Beispieldaten | Kernaufgaben werden verstanden; Abstände, Dichte und Typografie visuell geprüft |
| 3 – Kernabläufe | Erfassung und Monitoring implementieren; Fehler-/Speicherzustände, Wochenwechsel und Live-Updates verifizieren | Keine verlorenen bestätigten Eingaben; Kennzahlen fachlich korrekt; Kernabnahme bestanden |
| 4 – Analyse und Verwaltung | Aufschlüsselung, Benutzer, Produkte, Ziele, Einstellungen auf gemeinsame Muster umstellen | Rollen, Bearbeiten, Exportumfang und globale Auswirkungen nachvollziehbar |
| 5 – Kommunikation und Referenz | Chat einschließlich Fehlerwiederherstellung, Provisionierung, Anmeldung und Konto optimieren | Senden/Fehler/Retry, Zoom, Upload und Anmeldepfade geprüft |
| 6 – Gesamtabnahme | Desktop, Touch, Themes, Zoom, Tastatur, Screenreader-Stichproben, langsames Netz, Produktionsbuild | Keine offenen kritischen/hohen Befunde; verbleibende Einschränkungen dokumentiert |
| 7 – Praxistest und Fallstudie | Vergleichbare Aufgaben mit Mitarbeitern wiederholen, Befunde verbessern, Vorher/Nachher dokumentieren | Verbesserungen durch Beobachtungen und Messwerte belegt |

Keine Zeitgarantie vor Phase 0. Aufwand hängt besonders von Speicher-/Konfliktverhalten, Chat-Bestätigung und einer barrierefreien Alternative zum Provisionsbild ab. Jede Phase liefert einen nutzbaren, überprüfbaren Stand; Backend-Erweiterungen separat schätzen.

## 9. Messbare Abnahme

Aufgabenzeiten sind vorläufige Produktziele für das Testskript, keine universellen UX-Normen. Messbeginn jeweils bei vollständig geladener Startansicht; Dauer einschließlich Wartezeit zusätzlich erfassen. Vorher/Nachher mit vergleichbaren Datensätzen, Geräten und Aufgaben messen, Reihenfolge variieren, Lerneffekte vermerken.

| Aufgabe / Qualität | Vorgeschlagenes Ziel | Nachweis |
|---|---|---|
| Einen heutigen Absatz erfassen | Typischer Fall innerhalb 10 Sekunden, richtige Person/Datum/Produkt | Beobachtung und bestätigter gespeicherter Wert |
| Fehlmenge eines benannten Produkts finden | Innerhalb 10 Sekunden ohne Erklärung | Aufgabe im Wochenmonitoring |
| Offene Produktziele finden | Innerhalb 15 Sekunden, „offen“ korrekt verstanden | Beobachtung und kurze Rückfrage |
| Kundenrate verstehen | Ist, Soll und bessere Richtung korrekt erklären | Verständnisaufgabe mit realistischen Zahlen |
| Vergangene Woche korrigieren | Keine Verwechslung von Datum, Person oder Teamwert | Aufgabe in Erfassung/Aufschlüsselung |
| Globale Ziele bearbeiten | Wirkung auf Vergangenheit/Zukunft vor Speichern korrekt benennen | Admin-Aufgabe nach Klärung der Fachlogik |
| Netzfehler beim Speichern/Senden | Kein stiller Verlust; Fehler sichtbar, Entwurf wiederverwendbar | Unterbrochene Verbindung und anschließende Wiederholung |
| Konsistenz | Alle Seiten benutzen definierte Bezugskanten und Komponentenvarianten | Screenshotvergleich und Messwerte |
| Bedienbarkeit | Alle Kernaufgaben per Tastatur; Fokus sichtbar und nicht verdeckt | Manuelles Protokoll |
| Responsive Verhalten | 360/390, 768, 1280, 1440 und 1920 px sowie Zoom geprüft | Screenshots und Aufgabenprüfung; reale Shop-Auflösung ergänzen |
| Themes | Kritische Farbkombinationen in Light/Dark gemessen | Kontrastprotokoll, nicht nur Tokenprüfung |
| Technische Qualität | Typecheck, Lint und Build erfolgreich; keine neuen Laufzeitfehler in Kernabläufen | Befehlsausgaben und Browserprüfung |

Zwei formative Runden mit etwa 5 repräsentativen Personen anstreben, darunter regelmäßige Nutzer und weniger erfahrene Mitarbeiter; Admin-Aufgaben zusätzlich mit berechtigten Personen. Kleine Stichproben liefern qualitative Befunde, keinen statistischen Perfektionsnachweis. Erfolge als Anzahl von Versuchen berichten; keine ungestützten Prozentversprechen.

Vorläufiges Erfolgskriterium: mindestens 4 von 5 Personen lösen jede zentrale Verständnisaufgabe ohne Hilfe, und es gibt in den geprüften Szenarien keine unbemerkten falschen oder verlorenen Eingaben. Ein einzelner schwerer Daten-/Bedienfehler wird behoben und erneut geprüft, unabhängig vom Durchschnitt.

Mit dem Umsetzungsauftrag wurden zusätzliche Bibliotheken autorisiert. Vitest, jsdom und Testing Library sichern jetzt kritische Eingaben und Speicherzustände ab; Backend-Integrationstests prüfen die ergänzten API-Verträge. Manuelle Szenarien bleiben verbindlich: DOM- und Tokenprüfungen ersetzen keine gerenderte Accessibility- oder visuelle Abnahme.

Jeder Nachweis trägt Status, Datum, Umgebung, Prüfmethode, Ergebnis und offene Befunde. Zulässige Status: geplant / im Code geprüft / im Browser geprüft / mit Nutzern geprüft. „Erfüllt“ erst nach der für das Kriterium geeigneten Prüfung.

## 10. Fallstudie und Abschluss

Für die Fallstudie sammeln wir: Nutzungskontext, Ausgangsprobleme mit Belegen, Aufgaben, Entwurfsentscheidungen mit Begründung, verworfene Varianten soweit relevant, Vorher/Nachher mit identischen Daten, Testergebnisse und verbleibende Grenzen. Personen- und Verkaufsdaten anonymisieren bzw. durch repräsentative Beispieldaten ersetzen.

Abgeschlossen ist die Optimierung, wenn alle bestehenden Funktionen abgedeckt sind, Kernabläufe die Abnahme bestehen, keine hohen/kritischen Befunde offen sind und die Darstellung auf den vereinbarten Geräten geprüft ist. Der Plan allein ist keine Qualitätszertifizierung.

## 11. Noch zu klären – ohne die Planung aufzuhalten

- Typische Shop-Auflösung, Browser, Nutzung mit Touch sowie Anzahl gleichzeitig sichtbarer Produkte: in Phase 0 erheben.
- Fachliche Zielgeltung geklärt: Ziele sind global; README und Zielverwaltung wurden entsprechend angeglichen.
- Zeitabhängige Zielbewertung: bis zu einer belastbaren Definition neutraler Fortschritt; keine Prognose erforderlich.
- Bedeutung und Zählweise des Quartals-Countdowns anhand der bestehenden Fachlogik bestätigen; seine Prominenz ist bereits als Vorgabe dokumentiert.
- Verfügbarkeit repräsentativer Mitarbeiter für die Praxistests und Textquelle für den Provisionsplan klären.

Nächster externer Prüfschritt: Browser-Verbindung bereitstellen, die implementierten Seiten gemäß Abnahmebericht visuell und interaktiv prüfen und anschließend die Mitarbeiteraufgaben durchführen. Die technische Umsetzung ist kein Ersatz für die bisher nicht mögliche visuelle Bestandsaufnahme oder einen getesteten Prototyp. Detailstatus und offene Nachweise: [Abnahmebericht](frontend-optimierung-abnahme.md).
