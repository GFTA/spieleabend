# Sudoku

Wettrennen: alle lösen gleichzeitig dasselbe Rätsel, 1 bis 8 Spieler (allein erlaubt). Stufe = Schwierigkeit **und** Tempo der Computer. `cur` ist immer −1.

## Regeln im Code
- `generate(level)`: volles Gitter würfeln, dann graben, solange `countSolutions(…, 2) === 1`. Bitmasken-Löser `solve`, muss schnell bleiben (Zeit-Test).
- Vorgaben 42/32/26 (`CLUES`). `p.grid`, `p.notes` (Bitmaske je Zelle), `p.filled`, `p.mistakes`.
- Aktionen `set {i, n}`, `clear {i}`, `note {i, n}`, `submit`, `giveup`, `skip {pi}` (Host nimmt jemanden aus dem Rennen). Letzte richtige Zahl beendet von selbst.
- Weiterspielen: Lösung und fremde Gitter bleiben versteckt, solange `canPlayOn` gilt; die Zeit am Ergebnisblatt zählt nicht (`S.endedAt`).

## Geheim
Fremde nur mit Fortschritt; `redact` nimmt bei `set`/`clear`/`note` Zelle und Zahl weg. `last.solution` wird im View ausgeblendet, wenn noch weitergespielt werden kann.

## Computer
`botPlan`: Gesamtzeit je Stufe (8/12/18 min) geteilt durch leere Felder und Zahl der Computer. `botMove` kennt die Lösung und korrigiert zuerst falsche Zahlen (übernommener Platz).

## Client
- Optimistisch: `fillCell`, `playSet` zeigen sofort, der Server korrigiert. Keine `inflight`-Sperre beim Tippen.
- Effekte in `gridFx`: Pop (richtig), Schütteln (Konflikt), Welle (fertige Zeile/Spalte/Box). Konflikte `conflictSet`.
- Uhr von `view().elapsed` (`armTimer`). Lokales Fortsetzen verschiebt die Startzeit (`saveLocal`).
- Handy quer: Gitter über die volle Höhe (`--sz` aus `--landh`), rechts Ziffern 3×3, die Uhr (`.meta`) fest darunter.

## Fallen
- Auf dem PC skaliert das Gitter mit der Fensterhöhe (`vh`).
- „Überspringen“ braucht hier `pi`, anders als bei Spielen mit Reihenfolge.
