# Exploding Kittens

Reihum mit Reaktionsfenster („Nö!“), 2 bis 5 Spieler, Ziel 1 bis 3 Siege. Karten sind Text-Schlüssel aus `CARDS` (kitten, defuse, nope, attack, skip, favor, shuffle, future, cat1..5).

## Ablauf (`S.phase`)
- `play`: beliebig viele Karten (`play {c, target}`, `combo {c, n: 2|3, target, name}`), Zugende durch `draw`.
- `stack`: gespielte Karte wartet auf „Nö!“ (`S.stack`, 3 s, nach jedem Nö 2 s). `nope` / `pass`. Ungerade Zahl Nös = abgewehrt. `settle()` kürzt auf 0,6 s, wenn niemand mehr reagieren kann oder will. Auflösen in `tick` → `resolveStack`.
- `give`: Gefallen, `S.give.from` sucht eine Karte aus. `place`: Katze entschärft, zurückstecken mit `pos` (0 = oben).
- `roundEnd`, sobald einer übrig ist.
- `S.owed` = geschuldete Züge (Angriffe addieren sich), `turnDone` zählt herunter. `S.tn` Zugnummer, `S.mv` zählt jede Aktion.
- Wer entscheiden muss, sagt `waitingFor(S)` (nicht immer `S.cur`), in `view()` als `actor`.

## Geheim
Nur über `view()`: `peek` (Blick in die Zukunft, verfällt bei jeder Änderung am Stapel), `txs` (weitergegebene Karten, Wert nur für Geber und Nehmer). Events enthalten nie die Karte, sondern den Schlüssel `k` in `txs`.

## Computer
Zufall über `roll()` (Hash aus Runde, `mv`, Sitz), damit `botPlan` und `botMove` dieselbe Entscheidung treffen. Ob ein Computer „Nö“ will, hängt an `stack.seed` und nicht an `mv`: sonst ändert ein `pass` die Meinung.
„Zufällig“ (`level` 0): jeder Platz würfelt bei `newGame` seine Stufe (`players[i].lvl`, `lvOf(S, pi)`), sie steht nicht in `view()`. `level` nie mit `||` ersetzen, sondern mit `== null` prüfen.
Zeitablauf (45 s, `turnClock` des Servers) und Überspringen laufen über `forced()`.

## Client
- Große Effekt-Abteilung in `app.js` (`sparks`, `shake`, `fuseFx`, `scatter`, `linkLine`), Bühne in der Mitte (`buildStage`/`paintStage`).
- Karten ziehen, antippen, Ziel wählen: `grabbable`, `seatOk`, `tableOk`, `activate`.
- Katze verstecken: Schieberegler in `renderPlace`.
- Lokal zwei Uhren: `scheduleBot` und `scheduleTick` (Fenster), beide über `schedule()`.

## Fallen
- `newGame(…, fast)` macht kurze Fenster, nur für Tests (`BOT_MS` gesetzt).
- Neue Karten brauchen Eintrag in `CARDS`, Zweig in `resolveStack`, Wert in `KEEP` und eine Anzeige.
- Das Rundenende nennt die Restkarten im Stapel (kann 0 sein, unschön, aber bekannt).
