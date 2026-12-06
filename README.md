# Gruppenwahl

Ein Browser-Spiel zur zufälligen Teamauslosung für Veranstaltungen. Eine Person leitet die Runde am Rechner. Der Vollbildmodus eignet sich für einen angeschlossenen Fernseher oder Beamer.

## Starten

Mit Node.js ab 22.18:

```sh
npm ci
npm run dev
```

Der Entwicklungsserver zeigt seine Adresse im Terminal an, normalerweise `http://localhost:5173`. Für eine Veranstaltung lässt sich der Produktionsbuild lokal starten:

```sh
npm run build
npm run preview
```

Alternativ mit Docker und Compose:

```sh
docker compose up --build -d
```

Docker stellt die Anwendung unter `http://localhost:8083` bereit. Bei Zugriff aus dem gleichen lokalen Netz ersetzt du `localhost` durch die IP-Adresse des Rechners. Teilnehmer, Konfiguration und Spielstand gehören zum Browser, in dem sie angelegt wurden. Für die Präsentation kann der Rechner seinen Bildschirm auf den Fernseher spiegeln.

Die Installation beziehungsweise der erstmalige Docker-Build benötigt Zugriff auf die Paket- und gegebenenfalls Container-Registry. Anschließend läuft die Anwendung mit dem lokalen Server auch ohne Internet. Alle Bilder, Schriften und Töne werden lokal geladen oder erzeugt.

## Eine Runde spielen

1. **Spiel vorbereiten** öffnet die Teilnehmerliste, die Teamverwaltung und die Regeln. Unter **Allgemein** kannst du den Spieltitel ändern. Die Beispieldaten enthalten 20 Teilnehmende mit offenen Alterskategorien und fünf Teams. Die Auslosung ergibt damit fünf Viererteams.
2. Personen lassen sich bearbeiten, hinzufügen oder entfernen. Mit **Neue Namensliste** kannst du die Teilnehmerliste auf einmal ersetzen. **Alle Teilnehmenden löschen** leert nach Bestätigung die Liste, entfernt individuelle Teilnehmerregeln und setzt die Auslosung zurück. Team-Einstellungen und Spieltitel bleiben erhalten. Wähle **Kind**, **Jugendlicher** oder **Erwachsener** direkt neben jedem Namen. Lade ein Foto hoch, stelle Ausschnitt und Zoom ein und übernimm das runde Profilbild. Alternativ steht eine Auswahl an Spielfiguren bereit.
3. Gib unter **Teams** die gewünschte Anzahl ein und bestätige mit **Übernehmen**. Teams haben einen Namen, eine Farbe, ein Symbol und optional ein Platzlimit. Solange die Limits leer sind, ergeben sich die Teamgrößen aus der Teilnehmerzahl und den Regeln. Bei älteren Spielständen mit festen Viererlimits kannst du **Alle Platzlimits entfernen** wählen.
4. **Spiel starten** prüft die Regeln und wählt die erste Person zufällig. **Würfeln** ermittelt das Team. Mit **Nächste Person** geht es weiter. Die **Automatik** übernimmt beide Schritte.
5. Die Spielleitung kann die Runde pausieren, den letzten Zug zurücknehmen, Animationen überspringen, Ton und Vollbild steuern oder die Runde zurücksetzen. Änderungen an der Konfiguration setzen eine laufende Auslosung zurück. Beim Neuladen wird eine laufende Runde pausiert wiederhergestellt.
6. Im Finale kannst du die Teams als PDF oder PNG speichern. Bei umfangreichen Ergebnissen entstehen mehrere PDF-Seiten beziehungsweise PNG-Dateien.

## Regeln und Zufall

Öffne in der Teilnehmerliste **Regeln** bei Thomas. Wähle **Stephan** als erste Person und **Getrennt bleiben**. Mit **Regel speichern** wird die Trennung für Thomas und Stephan verbindlich eingetragen. Die Regel erscheint bei beiden Personen. Das Feld **Zweite Person** ist optional und erlaubt einen anderen Bezug als die geöffnete Person.

In der allgemeinen Regelansicht kannst du beide Personen ausdrücklich wählen. Ohne zweite Person bleibt die Paarregel dort offen. Über **Ergänzen** kannst du sie vervollständigen. Noch nicht gespeicherte Eingaben werden beim Verlassen des Regeldialogs verworfen.

- **Zwingend** erzwingt die Regel. Die Prüfung meldet Konflikte vor dem Start. Zwingende Größen- und Altersbalance erlaubt für die jeweilige Anzahl pro Team den ab- oder aufgerundeten Durchschnitt.
- **Bevorzugt** beteiligt die Regel an der Bewertung. Diese verwendet die quadrierten Teamgrößen mit höherem Gewicht für Größenbalance, die quadrierten Alterskategorien, fehlende Erwachsene und verletzte freiwillige Paar-, Familien- oder Teamregeln. Familienzugehörigkeiten werden anhand des eingetragenen Namens verglichen.
- Die Erwachsenenregel verlangt bei ausreichend Erwachsenen mindestens einen pro Team, wenn sie zwingend ist. Bei weniger Erwachsenen werden sie als Präferenz auf möglichst viele Teams verteilt. Für zwingende Altersbalance sind alle Alterskategorien nötig.
- Der Solver verbindet zwingende Zusammen-Regeln und sucht im Web Worker per Backtracking. Bei jedem Wurf prüft er, welche Teams eine vollständige zulässige Verteilung mit gleicher, bestmöglicher Gesamtwertung erlauben. Das sichtbare Ergebnis ist eine Nummer von 1 bis zur Anzahl dieser Optionen. `crypto.getRandomValues` wählt gleichverteilt unter diesen Nummern und bei der Teilnehmerauswahl. Jede frühere Zuteilung bleibt bei der Prüfung fest.
- Die Suche hat ein Rechenlimit für umfangreiche Kombinationen von Regeln. Die App meldet eine unvollständige Prüfung gesondert und schreibt in diesem Fall keinen Zug fest.

## Daten und Export

Teilnehmerdaten, zugeschnittene Fotos, Einstellungen und der Spielstand liegen in IndexedDB des verwendeten Browsers. Die Anwendung lädt diese Daten zu keinem Dienst hoch. Konfigurationen lassen sich als JSON sichern und importieren. JSON-Dateien enthalten auch die darin verwendeten Teilnehmerfotos und Bemerkungen. PDFs und PNGs enthalten den konfigurierten Spieltitel, die Teamnamen und Mitglieder einschließlich Avataren.

## Entwicklung

```sh
npm test
npm run build
```

React, TypeScript und Vite bilden die Anwendung. Tailwind CSS und das App-Stylesheet gestalten die Oberfläche. Framer Motion animiert die Spielphasen; Three.js rendert den Würfel mit einer CSS-Alternative für Browser ohne WebGL. Die Melodien und Effekte entstehen im Browser per Web Audio.

Die Spielbrettgrafik in `src/assets/spielbrett.webp` wurde für dieses Projekt mit dem integrierten ImageGen erzeugt. Bildbriefing: nächtliches Spielbrett als 3D-Spielzeugdiorama mit bunten runden Feldern, goldenen Sternen, Münzen, einer Schatztruhe und Feuerwerk. Die Spielfiguren verwenden die Emoji-Schrift des Geräts.
