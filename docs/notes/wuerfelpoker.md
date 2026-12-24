# Würfelpoker

Würfelspiel reihum, beste Hand gewinnt die Runde, bis 3/5/7 Siege oder eine Runde (`goal` 0). Zwilling von `kniffel/`: Änderungen am Würfeltisch meist in beiden nötig.

## Regeln im Code
- `evaluate(dice, rules)` → `{cat 0..8, rank, label, key}`, `compare(a, b)` vergleicht `key`. Hausregel `straightsHigh` verschiebt nur `rank`.
- Aktionen `roll`, `hold {i|keep}`, `stop`. Der letzte Wurf beendet den Zug von selbst (`finishTurn`).
- Hausregeln: `firstSets` (Erster begrenzt `S.maxRolls` für alle), `playoff` (Stechen nur unter den Gleichen, bis zu dreimal, `S.contenders`), `turnTimer` (online).
- Bei Gleichstand ohne Stechen bekommen alle Gewinner einen Punkt.
- `S.order`/`S.done` = Reihenfolge der Runde, im Stechen nur die Beteiligten.

## Computer
`suggest(view, level)`, Texte easy/normal/hard/random, Tempo in `server.js` und `app.js`. Leicht darf Zufalls-Würfel nur halten, solange noch keiner gehalten ist (sonst endlose Halte-Schleife).

## Client
`renderTray`, `tumble`, `setHand`, `renderOdds` (`Game.odds`: besser werden / Führenden schlagen, `view().target` = Führender), `renderRanks` (Rangliste mit Wahrscheinlichkeiten nach Hausregeln).

## Fallen
- Eigene Nachrichten `rules`, `goal`, `botLevel`; `newGame(names, goal, rules)` nur mit Namen.
- Port im Repo 8083, auf dem Server per `.env` anders.
