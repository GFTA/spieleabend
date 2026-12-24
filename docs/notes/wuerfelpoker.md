# Würfelpoker

Würfelspiel reihum, beste Hand gewinnt die Runde, bis 3/5/7 Siege oder eine Runde (`goal` 0). Zwilling von `kniffel/`: Änderungen am Würfeltisch meist in beiden nötig.

## Regeln im Code
- `evaluate(dice, rules)` → `{cat 0..8, rank, label, key}`, `compare(a, b)` vergleicht `key`. Hausregel `straightsHigh` verschiebt nur `rank`.
- Aktionen `roll`, `hold {i|keep}`, `stop`. Der letzte Wurf beendet den Zug von selbst (`finishTurn`).
- Hausregeln: `firstSets` (Erster begrenzt `S.maxRolls` für alle), `playoff` (Stechen nur unter den Gleichen, bis zu dreimal, `S.contenders`), `turnTimer` (online).
- Bei Gleichstand ohne Stechen bekommen alle Gewinner einen Punkt.
- `S.order`/`S.done` = Reihenfolge der Runde, im Stechen nur die Beteiligten.

## Computer
`suggest(view, level)`, Schlüssel easy/normal/hard/random (Anzeige Leicht/Normal/Profi/Zufällig). Der Profi (`proMove`) rechnet exakt: `net()` baut einmal alle 252 Würfe und was aus jedem Behalten werden kann, `chances` die beste Siegchance rückwärts, `field` die Stärke der Spieler, die noch kommen. Mehr als etwa 54 % je Runde gegen Normal gibt das Spiel nicht her (bis 5 Siege 59 %, zu viert 30 % je Runde).
 Tempo in `server.js` und `app.js`. Leicht darf Zufalls-Würfel nur halten, solange noch keiner gehalten ist (sonst endlose Halte-Schleife).

## Client
`renderTray`, `tumble`, `setHand`, `renderOdds` (`Game.odds`: besser werden / Führenden schlagen, `view().target` = Führender), `renderRanks` (Rangliste mit Wahrscheinlichkeiten nach Hausregeln).
- Handy quer: Würfel links, rechts Spieler in zwei Spalten (ab sieben kompakter) und das Dock unten.

## Fallen
- Eigene Nachrichten `rules`, `goal`, `botLevel`; `newGame(names, goal, rules)` nur mit Namen.
- Port im Repo 8083, auf dem Server per `.env` anders.
