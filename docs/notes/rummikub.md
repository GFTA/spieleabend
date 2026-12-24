# Rummikub

Plättchenspiel reihum, 2 bis 4 Spieler, Ziel 1 bis 3 Siege. Einstieg `meld` 30/20/0 Punkte.

## Regeln im Code
- Plättchen = Zahl 0 bis 105: Farbe `id / 26`, Zahl `((id % 26) >> 1) + 1`, Joker 104/105. Helfer `colorOf`, `numOf`, `isJoker`, `pointsOf` (Joker 30).
- `S.table` = Liste von Sätzen (Listen von IDs), `S.pool` Vorrat, `p.rack` Ständer, `p.melded` Einstieg geschafft.
- `analyze(ids)` prüft einen Satz und liefert Art, richtige Reihenfolge und Punktwert (Joker geht im Zweifel nach oben).
- **Ein Zug ist eine Aktion:** `commit {table}` schickt den ganzen neuen Tisch, `checkCommit` prüft alles (nichts verschwindet, nur eigene Plättchen, vor dem Einstieg kein Umbau). Oder `draw`.
- Leerer Vorrat: `draw` zählt als Passen (`S.passes`); alle gepasst → `how: "blocked"`, kleinster Rest gewinnt.
- Wertung: Sieger bekommt die Restpunkte der anderen, die anderen minus den eigenen Rest.
- Weiterspielen nur nach `how: "out"`. Solange das möglich ist, bleiben die Ständer im Ergebnis verdeckt (`last.racks: null`).

## Computer
`solve()` = Suche über 52 Plättchentypen mit Knotenbudget (20000 bzw. 8000). Stufe 1 nur aus dem Ständer, 2 ergänzt Sätze, 3 baut den ganzen Tisch um. `botMove` prüft das Ergebnis immer mit `checkCommit`.
„Zufällig“ (`level` 0): jeder Platz würfelt bei `newGame` seine Stufe (`players[i].lvl`, `lvOf(S, pi)`), sie steht nicht in `view()`. `level` nie mit `||` ersetzen, sondern mit `== null` prüfen.

## Client
- Während des eigenen Zugs gibt es eine **Arbeitskopie** des Tisches (`newW`, `norm`, `check`, `dirtyW`); erst „Fertig“ schickt sie ab, „Zurück“ verwirft.
- „Vorbereiten“-Feld (`prep`, `toPrep`, `layPrep`) auch außerhalb des eigenen Zugs.
- Ziehen über `Cards.dnd` mit eigenem Einrasten (`nearest`, `snapAt`), Flüge `queueFlights` → `Cards.flights`, Ständer mit `Cards.autoFlip`.
- Vor dem Einstieg sind die Sätze der anderen gesperrt: `lockedSet`.
- Handy quer: eigenes Raster (Spieler oben, Tisch volle Breite, darunter Vorbereiten in einer Zeile und der Ständer in zwei Reihen; `.rackrow` und `.phead` sind dort `display:contents`).

## Fallen
- Das alte Layout eines Satzes kommt aus `analyze().order`: Reihenfolge im Client nie als gegeben annehmen.
- WebSocket-Nachrichten sind auf 8 KB begrenzt: der Tisch passt, aber keine Zusatzdaten mitschicken.
- Echter Touch-Drag und das 4-Spieler-Layout wurden nie von einem Menschen geprüft.
