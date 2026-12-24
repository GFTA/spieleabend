# Roulette (europäisch)

Alle setzen gleichzeitig, 1 bis 8 Spieler (auch allein gegen die Bank), 5/10/15/20 Runden, keine Zugreihenfolge (`cur` ist immer −1).

## Regeln im Code
- `BETS`: Map Feld → Zahlen (`n17`, `s1-2`, `c1`, `t1`, `l1`, `z12`, `z23`, `z4`, `d1`, `col1`, `red` …). Auszahlung 36 durch Anzahl der Zahlen, minus 1 (`paysOf`).
- Phasen `bet` → `spin` (9 s) → `pay` (4,5 s) → …, eine Uhr `S.until` für alles (`tick`). Alle `ready` → dreht sofort.
- Die Zahl steht beim Start des Drehens fest (`S.result`, Event `spin`); der Kessel spielt nur den Film dazu.
- Aktionen `bet {key, amt}`, `undo`, `clear`, `rebet`, `double`, `ready`, `skip {pi}`, `giveup`.
- Ende nach allen Runden oder wenn alle Menschen pleite sind (Computer zählen dafür nicht).

## Computer
`plan(p)`: drei Setzstile, ein Chip nach dem anderen; Pausen geteilt durch die Zahl der offenen Computer. Keine Stufen.

## Client
- Tisch ist ein SVG in logischen Einheiten, je Ausrichtung einmal gebaut (`buildTable`, `P`/`back`), `keyAt` rechnet Zeigerposition → Feld (Kanten und Ecken = Cheval, Carré …).
- Kessel: `buildWheel`, `startSpin`, `putBall`. PC: Kessel bleibt links an seinem Platz, Handy: groß in der Mitte.
- Größen über `--tw` (Tisch) und `--ww` (Kessel) in `index.html`.

## Fallen
- **Keine Liste der letzten Zahlen anzeigen** (ausdrücklicher Wunsch), obwohl `view().history` existiert.
- `BETS` ist eine Map, daher ungefährlich für fremde Schlüssel; `p.bets` ist ein Objekt und bekommt nur geprüfte Schlüssel.
