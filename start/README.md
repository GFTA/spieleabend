# Spieleabend – Startseite

Eine Übersichtsseite mit allen Spielen (`games.cool-kidz.net`). Pro Spiel gibt es einen
Knopf zum Spielen und eine Live-Anzeige, ob der Spiel-Server läuft; dazu die Party (Code und Teilen-Sheet mit QR),
das Profil mit Shop und Statistik und das Admin-Panel.

Das Image baut aus dem Repo-Root (wie die Spiele): `avatars.js`, `progress.js`, `profile.js`, `skins.js`, `skins.css` und die Schriften kommen aus `../shared`
und werden von der Startseite direkt von dort ausgeliefert, es gibt keine Kopie in `public/`.

**Party**: Einer erstellt eine Party (6-Buchstaben-Code oder Link), die anderen treten bei. Nur der
Host wählt das Spiel, dann landen alle automatisch im selben Raum (Name und Avatar wandern mit).
Hat die Party mehr Leute als das Spiel Plätze, spielen der Host und die Ersten in der Liste, die anderen
schauen zu. „Bereit“ drückt man erst im Warteraum des Spiels. Im Spiel führt „Zurück zur Party“ wieder her. Dafür
braucht es `PARTY_SECRET` (derselbe Wert in der `.env` von Startseite und Spielen).

Die Spiele stehen in [`games.json`](games.json). Ein neues Spiel ist ein neuer Eintrag
(Name, Beschreibung, Pfad `/g/<id>/`, interne Status-Adresse im Docker-Netzwerk) plus
ein Icon `public/<id>.svg` (macht alles `scripts/new-game`).

`games.json` und `public/` sind per Volume aus dem Repo eingebunden, ein Rebuild ist dafür nicht nötig. Änderungen in
`public/` gelten nach einem `git pull` sofort; für ein neues Spiel in `games.json` braucht es `docker restart spiele-start`
(eine einzeln eingebundene Datei sieht der Container nach dem Ersetzen erst nach einem Neustart).

## Starten

Auf dem Server, im selben Docker-Netzwerk wie `cloudflared` und die Spiele (`container_name` in deren Compose-Datei):

```sh
cd spieleabend/start
echo "TUNNEL_NETWORK=<netzwerk-von-cloudflared>" > .env
docker compose -f docker-compose.yml -f docker-compose.tunnel.yml up -d --build
```

Im Tunnel zeigt `games.cool-kidz.net` auf `http://spiele-start:8080`. Im WLAN ist die Seite
unter Port 8090 erreichbar (`START_PORT` in `.env` ändert das). Keine Abhängigkeiten,
`npm test` prüft Seite, Status-Abfrage und Party-Logik.
