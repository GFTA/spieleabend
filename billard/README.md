# Billard

8-Ball und 9-Ball von oben für den Spieleabend: allein gegen den Computer oder online, zu zweit, zu dritt oder in zwei Teams.
Warteraum, Zuschauer, Chat, Avatare und Tisch-Designs kommen aus `../shared/`, siehe [`ARCHITECTURE.md`](../ARCHITECTURE.md).

- **Zielen**: am Handy über den Tisch wischen (die Linie dreht sich mit dem Finger um die Weiße) oder aufs Ziel tippen, fein mit dem Rädchen. Am PC zeigt die Maus, Pfeiltasten und Mausrad stellen fein nach.
- **Stoßen**: Queue am Rand herunterziehen und loslassen. Mit der Maus auch auf dem Tisch: halten, zurückziehen, loslassen. Zurückschieben oder Esc bricht ab.
- **Effet**: Tipp auf die weiße Kugel in der Leiste, dann den Treffpunkt wählen (Nachläufer, Rückläufer, Seite).
- **Live**: Die anderen sehen beim Zielen den Queue mitlaufen, jeder Stoß läuft bei allen als derselbe Film.
- **Ziellinie**: Minimal (nur ein kleiner Strich an der Weißen), Kurz oder Lang. Computer: Leicht, Normal, Profi, Zufällig.

## Physik

`public/physics.js` rechnet mit festen Schritten von 1/240 s und sucht jede Berührung zum genauen Zeitpunkt. Eine Kugel hat Tempo, Rollen und
Seitendrall. Das Tuch bremst eine rutschende Kugel, bis sie rollt, daraus entstehen Nachläufer, Rückläufer und Stoppball von selbst.
Beim Rollen gibt es nur Grundrechenarten und Wurzeln: Die liefern in jedem Browser dasselbe Ergebnis bis aufs letzte Bit. Der Server
rechnet den Stoß sofort aus und schickt nur Startlage und Stoß, die Browser spielen ihn nach. **Dort kein `Math.sin`, `Math.pow` oder
`Math.hypot` einbauen**, sonst laufen die Geräte auseinander (ein Test passt auf).

## Bewusst anders als die Turnierregeln

- Nichts wird angesagt, auch die 8 nicht. Fällt auf dem Tisch mit offenen Farben etwas, zählt die Farbe der ersten Kugel.
- Beim Anstoß gibt es keine Mindestzahl an Banden. Fällt dabei die 8, kommt sie zurück auf den Tisch.
- Nach jedem Foul (auch nach einem beim Anstoß) liegt die Weiße frei auf dem ganzen Tisch.
- 9-Ball ohne Push-out und ohne Drei-Foul-Regel. Fällt die 9 regelgerecht beim Anstoß, ist die Runde gewonnen.
- Seitendrall lenkt die Weiße nicht schon auf dem Weg ab, und Kugeln nehmen beim Treffen keinen Drall mit: Die Ziellinie stimmt immer.
- 8-Ball zu dritt: einer gegen zwei, die Seiten stoßen abwechselnd.

## Entwicklung

    cd billard
    npm ci && npm start          # http://localhost:8080 (PORT ändert das)
    npm test

| Datei | Inhalt |
| --- | --- |
| `public/physics.js` | Tisch, Kugeln, Banden, Taschen, Ziellinie |
| `public/game.js` | Regeln, Teams, Computer, Ansicht (`view`) |
| `public/table.js` | Zeichnet Tisch, rollende Kugeln, Queue und Linie |
| `public/app.js` | Eingabe, Film eines Stoßes, Online |
| `server.js` | Adapter um `shared/room-server.js`, reicht das Live-Zielen weiter |
| `test/` | Physik, Regeln, Computer und ein Durchlauf über WebSockets |

## Auf dem Server

    cd billard
    docker compose -f docker-compose.yml -f docker-compose.tunnel.yml up -d --build

Läuft auf Port 8116 (`BILLARD_PORT` in `.env` ändert das). Die `.env` mit `TUNNEL_NETWORK` und `PARTY_SECRET` liegt nicht im Repo.
