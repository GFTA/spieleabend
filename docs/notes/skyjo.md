# Skyjo

Kartenspiel reihum, 2 bis 8 Spieler, wenigste Punkte gewinnen. Ziel 50/100/150 (`target`).

## Regeln im Code
- Raster 4 Spalten × 3 Karten, Slot `i = Spalte * 3 + Reihe` (`colOf`). `p.cards[i]` Wert oder `null` (abgeräumt), `p.up[i]` offen.
- 150 Karten −2 bis 12 (`COUNTS`). Schritte `S.step`: `setup` (jeder reihum 2 aufdecken) → `pick` → `place` → evtl. `flip`.
- `draw` (Stapel) oder `take` (Ablage) → `S.held {v, from}` → `swap {i}`; vom Stapel auch `discard` und danach zwingend `flip {i}`. Nach `take` muss getauscht werden.
- Drei gleiche offene in einer Spalte: `clearColumns` (Karten auf die Ablage).
- Alle Karten offen → `S.ender`, jeder andere noch ein Zug (`last`-Event), dann `scoreRound`: Beender doppelt, wenn jemand gleich viel oder weniger hat und seine Summe positiv ist. Beim Schlussaufdecken wird nichts mehr abgeräumt.
- Runde 1 beginnt die höchste offene Summe, danach der letzte Beender.

## Geheim
Verdeckte Werte verlassen den Server nie: `view().players[].st` ist ein Text aus `u|d|x` pro Slot, `cards` nur bei offenen Karten. Die gehaltene Karte `held` sehen alle.

## Computer
`gainOf`/`bestSlot` rechnen mit dem Mittel der ungesehenen Karten (`unseenMean`), Paare zählen ab Stufe 2. Pausen pro Schritt in `BOT_PAUSE` (`botPlan`).

## Client
- `gridHTML`, `slotRect`, `handleEvents` mit `Cards.flights`; `fl.run()` am Ende von `renderGame` nicht vergessen, sonst fliegt nichts.
- Abgeräumte Spalten rücken zusammen, der Rest bleibt mittig.
- `closing()` = letzte Runde läuft (Anzeige).

## Fallen
- Kein Weiterspielen (Rangfolge steht durch Punkte fest). „Aufgeben“ beendet das ganze Spiel, nicht nur die Runde.
- `total` ist erst am Rundenende aktuell; während der Runde zählt `open` dazu (so macht es auch `early`).
