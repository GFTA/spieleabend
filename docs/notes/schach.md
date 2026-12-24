# Schach

2 Spieler, alle Regeln, Ziel 1 bis 3 Siege. Schwester von `dame/`.

## Regeln im Code
- `S.grid[64]`: 0 leer, sonst Typ 1..6 (Bauer, Springer, Läufer, Turm, Dame, König) + 8 für Schwarz. `S.col[pi]` wechselt jede Runde.
- Ein Zug intern als Zahl: `from | to << 6 | promo << 12 | flags << 16` (1 en passant, 2/4 Rochade kurz/lang, 8 Doppelschritt, 16 Schlag). Von außen `move {from, to, promo?}`.
- Stellung zum Rechnen: `posOf(S)` → `gen`/`legal`/`make`/`unmake`. `san()` schreibt Notation mit deutschen Buchstaben (S, L, T, D, K).
- Ende: `mate`, `stalemate`, `repetition`, `fifty`, `material`, `timeout`, `giveup` (Texte in `REASON`).
- Hausregel `clock`: 5 Minuten + 3 s je Zug, `S.times`, `S.stamp`; der Computer verbraucht keine Zeit. Zeit abgelaufen ohne Mattmaterial beim Gegner = Remis.

## Computer
Alpha-Beta mit Ruhesuche, Budget nach Knoten **und** Zeit (300/700/1500 ms). Stufe 1 zu 15 % Zufall. Vermeidet Stellungswiederholung, wenn er besser steht.

## Client
Wie Dame (`resolve`, `runAnim`, `syncPieces`), dazu Umwandlungs-Dialog (`openPromo`), Zugliste (`moveStripHTML`), geschlagene Figuren (`miniSVG`), Materialvorsprung (`gain`). Figuren sind SVG in `index.html`.
- Handy quer: Brett über die volle Höhe; Zugliste und `#lastMove` stehen `position:fixed` rechts unten und zählen in `layoutBoard` nicht mit (`offsetParent` ist `null`).

## Tests
`test/perft.test.js` zählt Zugbäume: nach jeder Änderung am Zuggenerator laufen lassen.

## Fallen
- `view()` rechnet jedes Mal alle Züge aus (günstig genug, aber nicht in Schleifen aufrufen).
- Profi-Zug braucht bis zu 1,5 s Rechenzeit auf dem Server-Thread. Nicht weiter erhöhen.
