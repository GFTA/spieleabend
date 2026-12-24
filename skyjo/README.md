# Skyjo

Skyjo für den Spieleabend: allein gegen den Computer oder online mit Raum-Code, 2 bis 8 Spieler plus
Zuschauer. Warteraum, Reaktionen, Avatare und Tisch-Designs kommen aus `../shared/`, siehe
[`ARCHITECTURE.md`](../ARCHITECTURE.md).

- **Raster**: jeder hat 12 Karten in **4 Spalten mit je 3 Karten** (drei untereinander). Die Karten liegen verdeckt, am Anfang deckt jeder zwei auf.
- **Karten**: 150 Stück, von −2 bis 12 (5× −2, 10× −1, 15× 0, je 10× 1 bis 12).
- **Zug**: die oberste Karte vom Ziehstapel oder vom Ablagestapel nehmen. Eine Karte vom Ziehstapel tauscht man gegen eine Rasterkarte (auch verdeckte) **oder** legt sie ab und deckt dafür eine verdeckte Karte auf. Die Karte vom Ablagestapel muss man tauschen.
- **Spalten**: drei gleiche offene Karten in einer Spalte werden abgeräumt (auf die Ablage).
- **Rundenende**: hat jemand alle Karten offen, ist jeder andere noch einmal dran. Dann zählt jeder seine Karten. Wer die Runde beendet hat, aber nicht die wenigsten Punkte hat (auch bei Gleichstand), bekommt seine Punkte doppelt, nur wenn sie positiv sind.
- **Spielende**: erreicht jemand die Grenze (50, 100 oder 150 Punkte), endet das Spiel, die wenigsten Gesamtpunkte gewinnen.
- **Bedienung**: Stapel antippen oder die Karte ziehen (Maus und Finger), dann eine Rasterkarte antippen oder die Karte aus der Hand darauf ziehen. Tasten: `D` ziehen, `A` Ablage nehmen oder die Handkarte ablegen.
- **Computer**: Leicht, Normal, Profi und Zufällig (jeder Gegner bekommt seine eigene Stärke). Alle rechnen mit dem Durchschnitt der noch unbekannten Karten; Normal und Profi bauen gezielt Spalten und zerstören keine Paare ohne Grund. Profi rechnet jede Möglichkeit bis zum Ende der Runde hoch und beendet sie erst, wenn er wahrscheinlich vorne liegt.

## Abweichungen von den Originalregeln

- Die zwei ersten Karten deckt jeder nacheinander auf (reihum), nicht gleichzeitig. In Runde 1 beginnt, wer die höchste Summe offen hat, danach der, der die letzte Runde beendet hat.
- Beim Aufdecken am Rundenende werden keine Spalten mehr abgeräumt.
- Wer aufgibt, übergibt das Spiel an den Spieler mit den wenigsten Punkten.

## Entwicklung

    cd skyjo
    npm ci && npm start          # http://localhost:8080 (PORT ändert das)
    npm test

| Datei | Inhalt |
| --- | --- |
| `public/game.js` | Regeln, Computer (`botMove`, `botPlan`), Ansicht (`view`): verdeckte Karten verlassen den Server nie |
| `public/app.js` | Tisch mit Ziehen und Tippen, Flug-Animationen jedes Zugs, Online |
| `public/tour.js` | Interaktives Tutorial |

Auf dem Server, vom Repo-Ordner aus (der Build braucht `../shared`):

    cd skyjo
    docker compose -f docker-compose.yml -f docker-compose.tunnel.yml up -d --build

Läuft dann auf Port 8111 (`SKYJO_PORT` in `.env` ändert das) und im Tunnel als
`http://skyjo:8080`. Die `.env` mit `TUNNEL_NETWORK` und `PARTY_SECRET` liegt nicht im Repo.
