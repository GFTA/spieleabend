# Blackjack

Alle gegen die Bank, 1 bis 7 Spieler (auch allein, `HomeUI min 0`). Runden 5/10/15/20, Startchips 500/1000/2000.

## Regeln im Code
- Karten 0 bis 311 (6 Decks), `rankOf` 1..13, `suitOf`, `total(cards)` → `{sum, soft}`. Neu gemischt unter 80 Karten.
- Phasen: `bet` (alle gleichzeitig) → evtl. `insure` (Dealer zeigt Ass, 15 s) → `play` (reihum, `S.cur` + Hand `S.hi`) → `dealer` (ein sichtbarer Schritt pro `tick`) → `pay` → `bet` … → `roundEnd` nur am Spielende.
- Kleinster Chip 10, damit 3:2 und Versicherung ganze Zahlen bleiben. Dealer steht bei jeder 17. Teilen bis 4 Hände, geteilte Asse je eine Karte.
- Aktionen: `bet {amt}`, `undo`, `clear`, `rebet`, `ready`, `insure {on}`, `hit`, `stand`, `double`, `split`, `giveup` (steht auf, `out`), `skip {pi}`.
- `S.until` ist die eine Uhr für alles (`nextDeadline`/`tick`), `S.busy` = Karten fliegen noch. `S.seq` zählt jede Entscheidung am Zug.
- Ende: letzte Runde, alle Menschen pleite (`broke`) oder nur noch einer mit Chips. Allein gewinnt man nur mit mehr als den Startchips.

## Geheim
Nur die zweite Dealerkarte (`null` in `view().dealer`, bis `S.open`). Andere Karten sind offen.

## Computer
`advise()` = Basisstrategie (auch der Tipp-Knopf), Stufe 1 und 2 raten in 28 % bzw. 7 %. `botPlan` teilt beim Setzen die Pausen durch die Zahl der offenen Computer.
„Zufällig“ (`level` 0): jeder Platz würfelt bei `newGame` seine Stufe (`players[i].lvl`, `lvOf(S, pi)`), sie steht nicht in `view()`. `level` nie mit `||` ersetzen, sondern mit `== null` prüfen.

## Client
- Jede Karte auf dem Tisch hat einen Schlüssel „Platz:Hand:Nr“ (`cardEl`), `landed`/`send`/`fromShoe` für Flüge, `tokens` für Chips. Chips lassen sich per `Cards.dnd` auf das eigene Feld ziehen.
- `renderDock` wechselt je Phase zwischen Setzen, Versicherung und Zug.

## Fallen
- `worth(p, phase)` für Zwischenstände nehmen: Einsätze liegen schon auf dem Tisch und fehlen in `chips`.
- `arrange` im Tutorial legt Karten ans **Ende** von `S.shoe` (wird mit `pop` gezogen).
