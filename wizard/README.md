# Wizard

Stiche ansagen und genau treffen. 60 Karten: vier Farben von 1 bis 13, vier Zauberer, vier Narren. 3–6 Spieler plus Zuschauer, Computer
zählen mit. Warteraum, Zuschauer, Chat, Avatare und Tisch-Designs kommen aus `../shared/`, siehe [`ARCHITECTURE.md`](../ARCHITECTURE.md).

- **Runden:** in Runde r bekommt jeder r Karten. „Alle Karten“ spielt, bis das Deck ausgeteilt ist (3 Spieler 20 Runden, 4: 15, 5: 12, 6: 10),
  die kürzeren Einstellungen hören früher auf. Zwischen den Runden stehen die Punkte in der Mitte (`phase: "score"`), `roundEnd` gibt es nur am Ende.
- **Trumpf:** die oberste Karte des Rests. Narr: kein Trumpf. Zauberer: der Geber wählt. Letzte Runde ohne Rest: kein Trumpf.
- **Hausregel „Darf nicht aufgehen“:** der Geber sagt zuletzt an und darf die Summe nicht genau auf die Zahl der Stiche bringen.
- **Geheim** sind die Handkarten der anderen: `view()` schickt nur ihre Anzahl.
- **Bedenkzeit** (online, normal aus): Wer nichts tut, für den spielt der Computer diesen einen Zug.
- **Computer:** kennen nur ihre Hand und die gespielten Karten. „Normal“ schätzt und spielt nach Regeln, „Leicht“ macht Fehler, „Profi“ spielt die Runde
  für jede mögliche Karte viele Male mit zufällig verteilten Händen durch (unter 50 ms pro Zug). „Zufällig“ gibt jedem Computer eine eigene Stufe.

## Starten

    cd wizard
    npm ci && npm start          # http://localhost:8080 (PORT ändert das)
    npm test

Auf dem Server, vom Repo-Ordner aus (der Build braucht `../shared`):

    cd wizard
    docker compose -f docker-compose.yml -f docker-compose.tunnel.yml up -d --build

Läuft dann auf Port 8118 (`WIZARD_PORT` in `.env` ändert das). Die `.env` mit `TUNNEL_NETWORK` und `PARTY_SECRET` liegt nicht im Repo.
