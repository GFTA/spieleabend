# System: Startseite, Party, Proxy (`start/`)

## `start/server.js`
- `/g/<id>/…` → Proxy zum Spiel-Container (Ziel aus `status` in `games.json`), HTTP und WebSocket (`proxyHttp`, `proxyUpgrade`), `/party-*` nach außen gesperrt.
- `/party/{create,join,act,events,room}`, `/sync/*`, `/admin/*`, `/status.json`, `/games.json` (ohne interne Adressen), Impressum/Datenschutz aus `data/legal.json` (nicht im Repo), Vorschau-Tags `embed`.
- `shared/`-Dateien der Seite: Liste `SHARED_FILES`.

## `start/party.js`
- Party `{code (6 Buchstaben), members, host, game, bans}`, Aktionen in `act`: score, where, avatar, rename, launch, leave, takehost, kick, closeGame, ping. Updates per SSE (`attach`, `push`).
- `launch`: `POST /party-room` beim Spiel, danach hat jedes Mitglied ein signiertes Ticket (`ticket`, 12 h).
- `refresh` fragt alle 4 s `/party-status`; `followRoom` übernimmt Host-Wechsel und Banne aus dem Raum, `tellHost` umgekehrt. `whereIs` = Ort eines Mitglieds.
- Gespeichert in `PARTY_STORE`, leere Partys enden nach 1 h, Geister nach 1 h. Grenzen: 6 Partys je IP in 10 min, 20 falsche Codes.
- Admin: `adminList`, `adminAct`, Anschluss-Bann 30 Tage (`bans.json`).

## `start/sync.js`
Legt Profile nur ab (`data/sync/<id>.json`), zusammengeführt wird im Browser. Code 10 min gültig, höchstens 8 Geräte.

## `start/public/index.html` (alles in einer Datei)
Spielekacheln (`render`, `TINT` = Farbe je Spiel), Profil-Zwang beim ersten Besuch (`openWelcome`), „Zurück ins Spiel“ (`checkRooms`), Party (`connectParty`, `renderParty`, `api`), Spiel im Frame (`openGame` → `confirmGame` | `recover` 3× → `showFail`), `closeGame`, Chat-Spiegel (`onChat`, `onRoom`). `sidebar.js` = ein- und ausklappbare Leisten (Handy: normale Blöcke; ab 900 px überlagernd; ab 1350 px angedockt).

## Fallen
- `start/public`, `shared/` und `games.json` sind auf dem Server **live eingebunden**: nie halbfertig im Haupt-Checkout arbeiten, eigenen Git-Worktree nehmen. `games.json` braucht einen Neustart der Startseite.
- Neustart der Startseite oder Löschen des Party-Speichers wirft laufende Partys durcheinander: vorher prüfen, ob gespielt wird.
- Die Dauer (1 h) steht auch in `datenschutz.html`.
- In Browser-Tests kein `waitForFunction` (CSP verbietet eval).
- Tests: `start/test/*.test.js`, Browser: `scripts/e2e/run {hub,seats,lobby,start,sidebars,mobile,rounds}.js`.
