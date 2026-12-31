# Codenames

Zwei Teams suchen auf 25 Wortkarten ihre Agenten. Nur die Chefs sehen, welches Wort zu wem gehört, und geben Hinweise aus einem Wort
und einer Zahl. Wer den Attentäter aufdeckt, verliert sofort. 4–10 Spieler, Computer zählen mit. Warteraum, Zuschauer, Chat, Avatare und
Tisch-Designs kommen aus `../shared/`, siehe [`ARCHITECTURE.md`](../ARCHITECTURE.md).

- **Look „Nachtpost“:** Füchse gegen Raben, die Wörter sind Briefe, aufgedeckt werden sie mit einem Wachssiegel. Alle Bilder sind eigene Zeichnungen.
- **Teams:** werden nach dem Start am Tisch gewählt (`phase: "setup"`). Ein Computer macht seinen Platz als Chef für einen Menschen frei. Im Einzelspieler wählt man die Rolle vorher.
- **Computer:** Die Tabelle `LINKS` in `public/game.js` ist Wortliste und Assoziationswissen in einem („Tier: Hund, Katze …“). Ein Computer-Chef sucht einen Hinweis, der
  auf möglichst viele eigene Wörter passt und nie auf den Attentäter. Eigene Hinweise verstehen Computer nur, wenn sie in der Tabelle stehen oder dort ein Wort sind; ein
  menschlicher Chef mit Computer-Ermittlern sieht deshalb passende Vorschläge.
- **Stärke:** Leicht, Normal, Profi oder Zufällig (jeder Computer bekommt eine eigene Stufe).
- **Gemischte Teams:** Raten Menschen mit, schlagen Computer nur Karten vor. Aufdecken müssen Menschen.
- **Neue Wörter:** in eine oder besser mehrere Zeilen von `LINKS` eintragen, möglichst höchstens 12 Buchstaben.

Abweichungen vom Original: Ob ein Hinweis „erlaubt“ ist, prüft das Spiel nur gegen die Wörter auf dem Tisch. Nach einer richtigen Karte beginnt die Uhr (falls an) neu.

## Starten

    cd codenames
    npm ci && npm start          # http://localhost:8080 (PORT ändert das)
    npm test

Auf dem Server, vom Repo-Ordner aus (der Build braucht `../shared`):

    cd codenames
    docker compose -f docker-compose.yml -f docker-compose.tunnel.yml up -d --build

Läuft dann auf Port 8114 (`CODENAMES_PORT` in `.env` ändert das). Die `.env` mit `TUNNEL_NETWORK` und `PARTY_SECRET` liegt nicht im Repo.
