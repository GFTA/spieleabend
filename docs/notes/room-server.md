# System: Raum-Server (`shared/room-server.js`)

Ein Node-Prozess je Spiel (`http` + `ws`, kein Framework). Das `server.js` eines Spiels übergibt nur Engine und Haken (Liste mit Erklärung am Dateianfang). Änderung hier = alle Spiele neu bauen.

## Datenmodell
- `rooms: Map<Code, room>`; `room = {code, host, …Einstellungen, members, state, touched, chat, party, partyHost, bans, banned, leaveVote, cfg}`. `sockets: Map<Code, Set<ws>>`, `ws.pid` = Mitgliedsnummer, −1 = Zuschauer.
- **Invariante:** solange `room.state` existiert, ist Mitglied i = Sitz i. Wer dahinter steht oder `lobby` hat, sitzt im Warteraum. `seatPlayers` sortiert beim Start um, `holdsSeat` verhindert das Entfernen eines laufenden Sitzes.
- Mitglied: `name, secret, avatar, color, look, bot, standIn, lobby, ready, rematch, playon, waited, away, pid (Party-ID), connected`.

## Ablauf einer Aktion
`handle` (`case` je Nachricht) → `act` → `apply` (erst `Game.tick`, dann `Game.act`) → `broadcast` (View je Empfänger, `Game.redact` für Events) → `schedule` (Timer neu stellen) → `saveRooms` (0,5 s verzögert, atomar).
Vom Client gesperrt: `timeout`, `playon`, `next` nach Spielende, `skip` außer vom Host.

## Drei Uhren je Raum (`schedule`)
1. Computerzug: `g.botPlan` (Schlüssel gleich = Timer bleibt, `"default"` = Standardplan nach `BOT_MS`), 2. Engine-Frist `Game.nextDeadline`/`tick`, 3. 30-s-Zugzeit `g.turnClock` → `{t:"timeout"}`.
`asMachine`: Computerzüge zählen nicht als Aktivität (sonst schließt ein leerer Raum nie). `guard` fängt Fehler in Timern.

## Verlassen und Wiederkommen
Socket weg → `armDrop` (12 s `DROP_GRACE_MS`) → `startLeaveVote` (45 s, bot oder warten) → `installStandIn` behält Geheimnis und Platz, `attach`/`sit` gibt ihn zurück. Danach fragt `armGone` nach dem Nächsten. Beim Herunterfahren (`closing`) zählt nichts als Verlassen.

Sitzt niemand Verbundenes mehr am Tisch, aber jemand im Warteraum (`deserted`: einer ging zurück, der andere nahm die Revanche und verließ sie), kann keiner abstimmen: `freeTable` beendet das Spiel und gibt den Warteraum frei. Beim Verlassen sofort, bei Verbindungsabbruch erst nach Karenz + `LEAVE_VOTE_MS`. Wer einen `standIn` hat, zählt noch als beteiligt. Tests: `maedn/test/abandoned.test.js`, `kart/test/server.test.js`.
Host-Regeln in `broadcast`: Party-Host ist Host, sobald er da ist; ein Computer ist nie Host.

## Nach dem Spiel
`gameOver` = `roundEnd` + `last.over`. `lobby` (zurück), `rematch`/`rematchGo`, `playon`/`playonGo` (`Game.canPlayOn/playOn`), `settleOver` räumt auf, wenn niemand mehr zusieht. `end`/`close` schicken vorher `early` (`settleEarly`).

## Party und Admin
`/party-room`, `/party-status`, `/party-admin` (POST, Header `x-party-secret`). Einlass über `partyJoin` mit HMAC-Ticket (`verifyTicket`): gleiche Person → gleicher Sitz. `throwOut` für Kick/Bann, `skipTurn` für „Überspringen“ aus dem Admin-Panel.

## HTTP
`/info` (Healthcheck, Version = Hash aller Skripte; `rooms`/`active` nur intern), statische Dateien aus `public/` und `SHARED`, Skripte mit `?v=` ein Jahr cachebar. Neue gemeinsame Datei: in `SHARED`, `SCRIPTS` **und** die Ersetzungen von `INDEX` eintragen. CSP nur `self`.

## Grenzen
200 Räume, 5 min Leerlauf, 12 h auf Platte, 8 KB je Nachricht, 40 Burst / 15 je s, 30 Verbindungen je IP, Chat 5 in 10 s.
Umgebung: `PORT, HOST, DATA_DIR, BOT_MS, RATE_PER_S, DROP_GRACE_MS, OPEN_ROOMS, PARTY_SECRET, HUB_URL, HUB_ID, MAX_PER_IP, NO_SIGNAL_HANDLERS, PLAYTEST_AUTOPLAY`.

## Fallen
- Dateien werden beim Start gelesen und gehasht: nach Änderungen Server neu starten. Fehlt `public/tour.js`, startet er nicht.
- `look` fehlt bei Computern und leeren Karten ganz (Tests vergleichen streng).
- Haken, die `false` zurückgeben (`handlers`), lösen keinen Broadcast aus: so laufen Striche und Live-Queue am Zustand vorbei.
- Tests für dieses Verhalten: `maedn/test/` (lobby, leave-vote, chat, rematch, robust), `viergewinnt/test/{ticket,grace}.test.js`, `uno/test/partyhost.test.js`, `skipbo/test/playon.test.js`, dazu `scripts/fuzz-rooms.js`.
