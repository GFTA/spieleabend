# Vier gewinnt

2 Spieler, Felder 7×6, 8×7, 10×8 (`size` 7/8/10), Ziel 1 bis 3 Siege. Hier liegen auch die Tests für Party-Tickets und die Karenzzeit (`test/ticket.test.js`, `test/grace.test.js`).

## Regeln im Code
- `S.grid[c + r * cols]`, Reihe 0 ist **unten**, −1 leer, sonst Spieler. `lines()` findet Reihen, `need(S)` = 4 oder 5.
- Aktionen `drop {col}`, `pop {col}` (Hausregel popout), `swap` (Tauschregel `pie`, nur direkt nach dem ersten Zug), `giveup`. `undo` und `suggest` gibt es nur noch in der Engine: Tipp und „Zug zurück“ sind aus der Oberfläche entfernt (Wunsch).
- `S.hist` ist die Zugliste, `rebuild(S)` stellt das Brett daraus wieder her.
- Pop Out: entstehen zwei Reihen, gewinnt der Ziehende. Uhr 15 s → Zufallszug.

## Computer
Minimax mit Alpha-Beta, Tiefe 2/4/6 (großes Feld 5), höchstens 60000 Knoten je Zweig. Stufe 1 zu 35 % Zufall, Stufe 2 nimmt manchmal einen leicht schlechteren Zug.

## Client
Brett als HTML-Raster (`boardHTML`, `layoutBoard`), Zielen mit Ziehen/Antippen (`applyAim`, `colAt`, `inZone`), fallende Scheibe animiert.
- Handy quer: Brett über die volle Höhe; `#lastMove` steht `position:fixed` rechts unten und zählt in `layoutBoard` nicht mit (`offsetParent` ist `null`).

## Fallen
- Die Dock-Leiste hat konstante Höhe, das Brett darf nie springen.
- `level` 0 = Zufällig, nicht mit `||` ersetzen.
- `early` liefert `score: null` (kein Zwischenstand).
