# Blackjack

Gegen den Dealer auf 21: setzen, ziehen, verdoppeln, teilen, versichern. 2–7 Spieler plus Zuschauer an einem Tisch oder allein, Computer
setzen mit. Wer nach der letzten Runde die meisten Chips hat, gewinnt; allein gewinnt, wer mehr hat als am Anfang. Warteraum, Zuschauer, Chat,
Avatare und Tisch-Designs kommen aus `../shared/`, siehe [`ARCHITECTURE.md`](../ARCHITECTURE.md).

- **Regeln:** sechs Decks, neu gemischt wird unter 80 Karten. Der Dealer bleibt bei jeder 17 (auch mit Ass) und prüft bei Ass oder Zehn zuerst, ob er
  einen Blackjack hat. Blackjack zahlt 3:2, Versicherung 2:1. Teilen geht mit gleich hohen Karten bis zu vier Händen, geteilte Asse bekommen je eine
  Karte, Verdoppeln nach dem Teilen ist erlaubt. 21 nach dem Teilen ist kein Blackjack.
- **Chips:** der kleinste ist 10, damit halbe Einsätze ganze Zahlen bleiben.
- **Geheim** ist nur die zweite Karte des Dealers: `view()` schickt `null`, bis sie umgedreht ist.
- **Bedenkzeit:** Wer beim Setzen nichts tut, setzt aus; wer am Zug nichts tut, bleibt. Allein läuft keine Uhr.
- **Computer:** spielen nach der Basisstrategie (`advise`), auf „Leicht“ und „Normal“ mit Fehlern. „Zufällig“ gibt jedem Computer eine eigene Stufe. Der Knopf „Tipp“ zeigt denselben Rat.

## Starten

    cd blackjack
    npm ci && npm start          # http://localhost:8080 (PORT ändert das)
    npm test

Auf dem Server, vom Repo-Ordner aus (der Build braucht `../shared`):

    cd blackjack
    docker compose -f docker-compose.yml -f docker-compose.tunnel.yml up -d --build

Läuft dann auf Port 8117 (`BLACKJACK_PORT` in `.env` ändert das). Die `.env` mit `TUNNEL_NETWORK` und `PARTY_SECRET` liegt nicht im Repo.
