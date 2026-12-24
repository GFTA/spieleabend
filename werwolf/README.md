# Werwolf

Geheime Rollen für 5–16 Spieler, Computer zählen mit. Nachts wählen die Wölfe ein Opfer und die anderen Rollen nutzen ihre Fähigkeit, tagsüber
redet das Dorf und stimmt ab. Die App ist der Spielleiter, alle spielen mit. Vorbild für Aufbau und Rollen ist Wolvesville (früher „Werewolf
Online“). Warteraum, Zuschauer, Avatare und Tisch-Designs kommen aus `../shared/`, siehe [`ARCHITECTURE.md`](../ARCHITECTURE.md).

- **Ablauf:** `roles` → `night` → `dawn` → `day` → `vote` → `verdict` → `night` … Jede Phase hat eine Uhr; sind alle Lebenden bereit, geht es sofort weiter.
- **Rollen** (`ROLES`, `deck` in `public/game.js`): Einsteiger (Seher, Doktor, Hexe, Schütze, Medium), Klassisch (fast alle) oder Chaos (zufällig gemischt).
- **Geheimnisse:** Was jemand wissen darf, entscheidet nur die Engine. `view()` filtert Rollen, Stimmen der Wölfe und Nachrichten (jede Nachricht trägt in `to`, wer sie lesen
  darf), `redact()` die Events. Neue Rollen brauchen einen Test in „nothing secret leaves the engine“.
- **Chat:** Während der Partie ist der Raum-Chat gesperrt (`chatBlock` in `server.js`), sonst könnten Tote und Schlafende mitreden. Geredet wird mit `{t:"say"}` in den Kanälen Dorf, Wölfe, Gefängnis und Tote.
- **Computer** benutzen nur, was ihr Platz weiß, dazu Beschuldigungen aus dem Chat („Nr. 3 ist ein Wolf“, „Anna ist unschuldig“), auch von Menschen. Stufen: Leicht, Normal, Profi oder Zufällig (jeder bekommt eine eigene).

Vereinfachungen: Bei einer Abstimmung entscheidet die einfache Mehrheit ab zwei Stimmen. Wolfsseher und Jungwolf stimmen beim Opfer normal mit. Nach 20 Tagen endet die Partie ohne Sieger.

## Starten

    cd werwolf
    npm ci && npm start          # http://localhost:8080 (PORT ändert das)
    npm test

Auf dem Server, vom Repo-Ordner aus (der Build braucht `../shared`):

    cd werwolf
    docker compose -f docker-compose.yml -f docker-compose.tunnel.yml up -d --build

Läuft dann auf Port 8115 (`WERWOLF_PORT` in `.env` ändert das). Die `.env` mit `TUNNEL_NETWORK` und `PARTY_SECRET` liegt nicht im Repo.
