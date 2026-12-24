# Uno

Kartenspiel reihum, 2 bis 10 Spieler. Ältestes Spiel im Repo, darum weicht einiges vom Schema ab (siehe Fallen).

## Regeln im Code
- Deck 108 Karten (`buildDeck`), Chaos-Modus 140. Karte = `{id, c: r|y|g|b|w, v: "0".."9"|skip|rev|d2|wild|d4}`. Startkarte ist immer eine Zahl.
- Hausregeln `RULES`: stack, skipAfterDraw, drawUntil, sevenZero, jumpIn, challenge, chaos, turnTimer (nur online). `rulesOf(S)` lesen, nie `S.rules` direkt (alte Spielstände).
- Ziel `goal`: 500, 250 oder 0 (= eine Runde). Jeder bekommt die Punkte seiner **eigenen** Restkarten (`last.add`), wer `goal` erreicht, beendet das Spiel, die wenigsten Punkte gewinnen (ausdrücklicher Wunsch, Mattels zweite Zählweise). `last.winner` = Sieger des Spiels, sonst der Runde; `last.first` = wer zuerst fertig war. `S.low` fehlt bei Spielständen mit der alten Zählung, die fangen bei 0 an.
- Strafkarten bleiben als `S.pending` liegen, bis der Nächste selbst zieht (`takePending`) oder stapelt. Zu zweit wirkt „rev“ wie Aussetzen.
- +4 anzweifeln: `S.d4` merkt sich Spieler, alte Farbe und ob er sie hatte, gültig nur für genau diesen Zug (`d.turn === S.turn`) und nicht gestapelt.
- UNO: bei 1 Karte öffnet `S.unoWaits` ein Fenster (`UNO_MS` 3 s + `UNO_GRACE` 0,7 s). Abgelaufen → `tick()` gibt 2 Strafkarten. Rufen geht auch außerhalb des eigenen Zugs.
- Weiterspielen (`canPlayOn`/`playOn`), nur bei `goal` 0: Fertige bekommen `out` **und** `fin` (Platz); wer aufgibt, hat nur `out` und steht in `S.quits`. Rest-Rangfolge in `endPlaces`.

## Ablauf
`S.phase`: `play` → (gezogene Karte passt) `drawn` → `play` … → `roundEnd`. `S.turn` zählt jeden Zug, auch Reinwerfen (`jump`).
Nächster Sitz immer über `nextIdx(S, from, steps)` (Richtung `S.dir`, überspringt `out`).

## Geheim
Hände nur über `view().hand`; `redact` nimmt bei `drew` die Karten-ID für andere weg. `took` und `penalty` nennen nur die Anzahl.

## Computer
`suggest(view, level)` spielt nur nach der Sicht des Spielers, Stufen easy/normal/hard/random als **Text** (nicht 1–3 wie sonst), angezeigt als Leicht/Normal/Profi/Zufällig. „random“ würfelt pro Sitz einmal (`S.botLvls`).
Profi (`proSuggest`): verteilt die ungesehenen Karten zufällig, spielt jeden Zug im Kopf bis zum Rundenende (`playOut` mit den Hausregeln, feste Arbeitsmenge `MAX_STEPS`) und nimmt den besten; die Faustregel `proPick` muss dabei klar geschlagen werden. `players[i].lack` (auch in der Sicht) merkt sich, wer auf welche Farbe ziehen musste. Gemessen gegen Normal: 57 % je Runde zu zweit, 27 % je Runde und 29 % je Spiel bis 500 zu viert (viel Glück im Spiel).
Ob ein Computer UNO vergisst, entscheidet `BOT_UNO` einmal pro Fenster: online in `server.js` (`forgotUno`), lokal in `app.js` (`localForgot`). Tempo ebenfalls an beiden Stellen, es gibt kein `Game.botPlan`.

## Client
- `playFrom`, `snapshot`/`trackIncoming`, `seatFlights`, `flyHands`: was seit dem letzten Bild neu auf der Hand ist, fliegt ein. Online kommen die neuen Karten aus dem Vergleich der Views (`onRoom`).
- `Cards.dnd`: Handkarte nach oben auf die Ablage, Stapel nach unten in die Dock-Leiste (`dropZone` rechnet nur mit y). Seitwärts wischen scrollt die Hand.
- Antippen hebt an (`sel`), zweites Antippen legt. Farbwahl `#picker` (Farbkreis zeigt die eigene Hand nach Farben), Tauschpartner `#swapPicker`.
- Sitzplan `SEATS` nach Gegnerzahl; Hochkant-Handy: Reihen oben (`.rows`).
- `render()` macht nichts, solange gezogen wird (`renderPending`, danach `flushRender`).
- Der lokale Mensch ist `localViewer()`, nicht fest Sitz 0. `doAct(a, actor)` hat einen zweiten Parameter.

## Fallen
- Eigene Nachrichten `rules`, `goal`, `botLevel` statt `settings`; `newGame(names, goal, rules)` nimmt nur Namen, `bot`/`avatar` setzt `server.js` danach.
- Container heißt `pass-uno`, `/info` hat zusätzlich `/pass-uno-server`, Speicher-Schlüssel beginnen mit `passuno.`.
- Aufgeben heißt hier `surrender`, nicht `giveup`.
- Ein abgelehntes Reinwerfen darf nichts ändern: Tauschziel der 7 wird vor dem Zugwechsel geprüft.
- Mini-Kartenrücken `.sfan i` müssen `var(--back-bg, …)` lesen, sonst fehlt der Skin der Gegner.
