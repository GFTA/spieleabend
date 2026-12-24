# Imposter

Alle kennen dasselbe geheime Wort, nur der Imposter nicht. Reihum gibt jeder einen Hinweis, dann wird geredet und abgestimmt. 3–10 Spieler
plus Zuschauer, Computer spielen mit. Warteraum, Zuschauer, Chat, Avatare und Tisch-Designs kommen aus `../shared/`, siehe
[`ARCHITECTURE.md`](../ARCHITECTURE.md).

- **Ablauf:** Karte ansehen, Hinweise (1–3 pro Person, tippen oder „Laut gesagt“), reden, abstimmen, bei Gleichstand einmal Stichwahl. Ein erwischter
  Imposter darf das Wort noch raten, kleine Tippfehler zählen als richtig.
- **Der Imposter** ist ahnungslos, kennt das Thema oder spielt „Undercover“: Dann bekommt er ein ähnliches Wort und erfährt nicht, dass er es ist.
  Mehrere Imposter kennen sich (außer Undercover), einen zu erwischen reicht. Zwei gibt es ab 5 Spielern, drei ab 8.
- **Punkte:** unentdeckt 3 für jeden Imposter, erraten 2, erwischt 2 für alle anderen. Wer für einen Imposter gestimmt hat, bekommt 1 dazu.
- **Geheimes** verlässt die Engine nur über `view()`: das eigene Wort, wer abgestimmt hat (nicht für wen), Rollen erst nach der Auflösung. Verboten ist
  im Hinweis nur das eigene Wort; würde das Spiel dem Imposter das richtige Wort verbieten, hätte es ihn verraten.
- **Wörter:** `WORDS` in `public/game.js`, nach Themen, je Zeile ein Wort mit typischen Hinweisen. Daraus geben und verstehen die Computer Hinweise, und
  Undercover sucht sich das ähnlichste Wort desselben Themas. Neue Wörter einfach als Zeile dazuschreiben (mindestens fünf Hinweise).

## Starten

    cd imposter
    npm ci && npm start          # http://localhost:8080 (PORT ändert das)
    npm test

Auf dem Server, vom Repo-Ordner aus (der Build braucht `../shared`):

    cd imposter
    docker compose -f docker-compose.yml -f docker-compose.tunnel.yml up -d --build

Läuft dann auf Port 8119 (`IMPOSTER_PORT` in `.env` ändert das). Die `.env` mit `TUNNEL_NETWORK` und `PARTY_SECRET` liegt nicht im Repo.
