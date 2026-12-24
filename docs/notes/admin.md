# System: Admin-Panel (`/admin`)

- `start/public/admin.html` (leere Hülle, baut nur mit `textContent`) und der Abschnitt „admin panel“ in `start/server.js`.
- Zugang nur per Passkey. Gerät einrichten: `node server.js admin-link` im Container der Startseite, Link gilt 10 min und einmal. Gespeichert sind nur öffentliche Schlüssel (`data/admin.json`). Sitzung 2 h, nur im Speicher der Seite, Header `x-admin`.
- Aktionen (`adminAct` in `party.js`): skip, kick, ban, endGame, closeRoom, closeParty, Bann aufheben. Sie gehen über `POST /party-admin` an das Spiel.
- „Überspringen“ nutzt `{t:"skip"}` des Spiels oder einen Computerzug (`skipTurn` in `room-server.js`); neue Spiele sollten `skip` mit `pi` verstehen, wenn alle gleichzeitig handeln.
- IP-Adressen gehen nie an die Seite; der eigene Anschluss wird nie gebannt.
- Tests: `start/test/admin.test.js`, `uno/test/partyhost.test.js`.
