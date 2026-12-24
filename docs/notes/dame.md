# Dame (deutsche Regeln)

2 Spieler, 8×8, Ziel 1 bis 3 Siege. Aufbau fast gleich wie `schach/`: Fehler im Brett-Client meist in beiden beheben.

## Regeln im Code
- `S.grid[64]`: −1 leer, 0 weißer Stein, 1 weiße Dame, 2 schwarzer Stein, 3 schwarze Dame. `S.col[pi]` = Farbe des Spielers, wechselt jede Runde, Weiß beginnt.
- Ein Zug ist `move {path: [Felder]}` mit der ganzen Sprungfolge; `legalMoves(grid, p, free)` liefert `{path, caps}`.
- Schlagzwang inklusive Weiterspringen, Männer schlagen auch rückwärts, Damen fliegen. Gesprungene Steine bleiben bis Zugende liegen. Ein Mann, der die letzte Reihe erreicht, hört dort auf.
- Remis: dreimal dieselbe Stellung (`S.keys`) oder 50 Halbzüge ohne Schlag/Steinzug (`S.quiet`).
- Hausregeln `free` (ohne Schlagzwang), `clock` (30 s, dann Zufallszug). `undo` nur gegen den Computer, `rebuild` aus `S.hist`.

## Computer
Iterative Tiefensuche mit Knotenbudget 2500/20000/100000, Zufall unter fast gleich guten Zügen (`margin`). Stufe 1 patzt absichtlich.

## Client
- `resolve`/`candsFor`: Teilwege beim Antippen oder Ziehen, Mehrfachsprung Feld für Feld oder direkt aufs Endfeld.
- `runAnim` spielt den Weg ab (`hop`), geschlagene Steine fliegen per `Spieleabend.toss`. `syncPieces` gleicht danach ab.
- Handy quer: Brett über die volle Höhe; `#lastMove` steht `position:fixed` rechts unten und zählt in `layoutBoard` nicht mit (`offsetParent` ist `null`).

## Fallen
- `view().legal` enthält die Züge dessen, der dran ist, auch für den Zuschauer (alles ist öffentlich).
- Tests dürfen bei Stufe 1 keinen besten Zug erwarten.
