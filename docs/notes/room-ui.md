# System: Startbildschirm, Warteraum, Menü, Verbindung (`shared/room-ui.js`, `shared/home-ui.js`, `shared/room-ui.css`)

## Aufbau
- Beim Laden baut `room-ui.js` das Markup von `#lobby` und `#menu` aus den `<template data-slot>` in `index.html`, dazu alle Blätter (Chat, Einstellungen, Einladen, Person, Abstimmung).
- `StartView`: die gemeinsame Ansicht für Start (`home-ui.js`) und Warteraum: Bild, Titel, Plätze (`face`, `crowd`), großer Knopf, Zusammenfassungszeile (`settings`). `data-as="slider|stepper"` zeichnet ein Bedienelement neben die versteckte `.seg`, die bleibt die Wahrheit.
- `HomeUI({key, max, botNames, min, start, onChange})`: Gegnerzahl, `roster()`, `resume(text)`, „Mit Freunden“. „Zurücksetzen“ löscht genau die Schlüssel, die ein Tipp in den Einstellungen geschrieben hat.
- `RoomUI(app)`: gibt `look, send, resume, update, renderLobby, roundEndFooter, armed, endGame, detectServer, roomCode` zurück. Optionen stehen am Kommentar über der Funktion.

## Verbindung
Ein Socket, `connect` mit wachsender Pause, `resume` mit Geheimnis oder Ticket aus `store[onlineKey]`, `probe` (Ping, wenn 25 s still, nach Standby, Netzwechsel). `onMsg` verteilt; Unbekanntes geht an `app.on.msg`. `?pr=&pt=` von der Party wird in `partyBoot` übernommen.

## Brücke zur Startseite (im Frame)
`tellHub({ev: hi|in|fail|room|chat|look|result|early|party|openchat|settings})`, zurück kommt `{sa:"hub", cmd: mode|sync|size|say|keys|chat}`. Mit `.in-sidebars` stecken Chat und Einstellungen in den Seitenleisten der Startseite.

## Rundenende
`roundEndFooter({over, next, playOn})` steuert alle Knöpfe (`#reBtn, #reRematch, #rePlayOn, #reBack …`), `dressResult` vergibt Medaillen und eigene Bilanz. `endEarly` rechnet „Jetzt beenden und werten“ über `app.early(V)`.

## Weiteres
Anstupsen nach 20 s, Abwesend nach 5 min (`setAway`), gemerkte Host-Einstellungen (`rememberCfg`/`replayCfg`, nur in frischen Räumen), Tastenkürzel Alt+M/O/C/K/V/H, Tutorial-Start, Hinweis auf neue Version (`updateWatch`).

## Fallen
- Wer dran ist, liest `turnOf(v)`: `view.actor` hat Vorrang vor `cur` (Catan, Monopoly, Exploding Kittens).
- In Beobachtern Werte nur bei Änderung schreiben (`set`), sonst weckt sich der MutationObserver endlos.
- Klassen `.seats`, `.seat`, `.members` gehören dieser Ansicht.
- `memberInfo` ist noch da, aber ungenutzt.
- Kein Hot-Seat, keine Avatar-Auswahl im Spiel.
