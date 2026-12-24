# Kniffel

Würfelspiel reihum, 13 Runden, 1 Spiel = 1 Runde des Schemas (`last.over` ist immer wahr). Teilt Aufbau und Würfel-Oberfläche mit `wuerfelpoker/`.

## Regeln im Code
- `CATS`: 13 Felder in Druckreihenfolge (`k`, `up`, `n`, `avg` = Durchschnittswert für die Computer). `points(k, dice, joker)` rechnet ein Feld.
- `S.dice`, `S.hold` (behalten), `S.rolls`, `S.maxRolls` (3, Hausregel `fourRolls` 4). Aktionen `roll`, `hold {i}` oder `{keep: [5]}`, `score {c}`.
- `options(S)` = Punkte je erlaubtem Feld, inklusive Joker-Zwang (Hausregel `joker`: zuerst das obere Feld der Zahl, dann unten, dann Rest). Nur diese Felder nimmt `act` an.
- Bonus ab 63 → 35 (`totals`, `bonusState` mit Vorsprung/„Bonus weg“). Weiterer Kniffel +100 nur, wenn im Kniffel-Feld 50 steht.
- `S.t` zählt eingetragene Felder, daraus Runde und Reihenfolge (`S.order`). `S.seq` zählt jeden Schritt (Schlüssel für die Computer).
- `odds()` zählt die Chancen des nächsten Wurfs exakt aus.
- Zeitablauf/Überspringen: würfelt einmal und nimmt `bestBox(S, "normal")`.

## Computer
`suggest(view, level)` (auch Tipp): easy zufällig, normal `wantKeep`, hard `bestKeep` (alle 32 Möglichkeiten, Mittelwert). Tempo in `server.js` **und** `app.js` (`scheduleLocalBot`), kein `Game.botPlan`. Stufen als Text, „random“ über `botLevel`.

## Client
`renderTray` (Würfel, geworfene und behaltene), `tumble` (Wurf-Animation), `renderSheet` (Block mit Vorschau, erster Tipp wählt, zweiter trägt ein), `renderOdds`.
- Handy quer: Block links über die volle Höhe (Zeilenhöhe `--rh` wie am niedrigen Handy), rechts Würfel und Dock.

## Fallen
- `newGame(names, rules)`: `bot`/`avatar` setzt `server.js` nachträglich. Einstellungen über `rules`/`botLevel`-Nachrichten, nicht `settings`.
- Der Würfel-Skin gehört dem, der gerade würfelt (`players[i].look`), nicht dem Betrachter.
- Ein ganzes Spiel dauert lang: der Playtest zeigt oft nur WARN statt Ergebnis.
