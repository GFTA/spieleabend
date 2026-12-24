# Scribble

Zeichnen und raten wie skribbl.io. Ein Spieleabend-Spiel: Warteraum, Raum-Code mit QR, Zuschauer, Chat,
Computer-Gegner, Avatare und Tisch-Designs kommen aus `../shared/`, siehe
[`ARCHITECTURE.md`](../ARCHITECTURE.md).

Reihum sucht sich jemand eines von ein paar Wörtern aus und **zeichnet** es auf einer Live-Zeichenfläche (Farben, drei Stärken,
Radierer, Farbeimer, Zurück). Alle anderen tippen ihre Ideen. Groß-/Kleinschreibung, Umlaute, Artikel und kleine Tippfehler sind
egal; ein „nah dran“ sieht nur, wer es getippt hat. Oben steht die **Zahl der Buchstaben** als leere Kästchen, mit der Zeit werden
einzelne Buchstaben verraten. Je früher erraten, desto mehr Punkte; wer zeichnet, bekommt den Schnitt der Rater. Wer das Wort hat,
schreibt nur noch mit den anderen Ratern und dem Zeichner (verraten gilt nicht). Das Eingabefeld behält den Fokus, auch nach dem Senden.

Einstellbar (Host im Warteraum, allein auf der Startseite): **Runden** (jeder zeichnet einmal pro Runde), **Zeit zum Raten**
(30–180 s), **Wörter zur Auswahl** (1–5), **Hinweise** (0–5 Buchstaben, gleichmäßig über die Zeit verteilt, nie mehr als die Hälfte
des Wortes) und die Stärke der Computer-Gegner (Leicht, Normal, Profi oder Zufällig: jeder eine eigene Stufe). 2–10 Spieler plus Zuschauer. Computer-Gegner raten nur mit, sie zeichnen nie.

- `public/game.js`: Regeln, Wortlisten (drei Schwierigkeiten), Raten (`match`), Punkte, Hinweise, Zeichen-Ops (`draw`: Strich, Füllen, Zurück, Löschen), Computer-Tipps (`botPlan`/`botMove`), `view`
- `server.js`: Raum-Einstellungen und die Zeichen-Nachrichten: Striche gehen nicht durch den normalen Zustand, die Person am Zug schickt kleine Pakete (`draw`), der Server prüft sie und gibt sie an alle anderen weiter (`drawsync` holt die ganze Zeichnung nach)
- `public/app.js`: Tisch, Zeichenfläche (Pointer Events, logische Koordinaten 1000×750, Farbeimer füllt auf jedem Gerät selbst), Chat, Uhr und Computer im Einzelspielermodus
- `test/`: Regeln, Wortgeheimnis, privater Chat, Hinweise, Zeichen-Weitergabe, feindliche Eingaben, ein Durchlauf über WebSockets

## Starten

    cd scribble
    npm ci && npm start          # http://localhost:8080 (PORT ändert das)
    npm test

Auf dem Server, vom Repo-Ordner aus (der Build braucht `../shared`):

    cd scribble
    docker compose -f docker-compose.yml -f docker-compose.tunnel.yml up -d --build

Läuft dann auf Port 8112 (`SCRIBBLE_PORT` in `.env` ändert das) und im Tunnel als
`http://scribble:8080`. Die `.env` mit `TUNNEL_NETWORK` und `PARTY_SECRET` liegt nicht im Repo.
