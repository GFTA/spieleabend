# Wizard

Stichspiel mit Ansage, 3 bis 6 Spieler (`minPlayers` 3). Runde r = r Karten. `rounds` 5/7/10/20 (20 = bis das Deck ausgeteilt ist, `lastRound`).

## Regeln im Code
- Karten 0 bis 51 = Farbe·13 + Wert − 1, 52–55 Narren, 56–59 Zauberer. `SUITS` Rot, Gelb, Grün, Blau.
- Phasen: (`trump`, nur wenn ein Zauberer aufgedeckt wurde, Geber wählt) → `bid` → `play` → `trick` (voller Stich 1,7 s sichtbar) → … → `score` → nächste Runde; `roundEnd` **nur am Spielende**.
- `legal(hand, trick)` (Bedienpflicht, Zauberer/Narr immer), `takes(trick, trump)` (wer bekommt den Stich), `points(bid, tricks)`: 20 + 10 je Stich, sonst −10 je Abweichung.
- Hausregel `rule: 1`: der Geber darf die Summe nicht aufgehen lassen (`forbidden(S)`, in `view().no`).
- `score`: jeder tippt „weiter“ (`ready`), mit mehreren Menschen spätestens nach 20 s.
- Bedenkzeit `time` (0 = ohne): `tick` spielt für einen (`standIn`, Stufe 2). `S.busy` = Austeilen läuft noch, solange zieht niemand.

## Geheim
Nur die Anzahl fremder Handkarten in `view()`. Events zeigen nur gespielte Karten.

## Computer
`policy` (Regelspiel), `worth` (Erwartungswert der Hand für die Ansage), Stufe 3 mit `rollout` (Zufallsverteilungen der ungesehenen Karten, unter 50 ms). Kennt nur Hand + `S.seen`.
„Zufällig“ (`level` 0): jeder Platz würfelt bei `newGame` seine Stufe (`players[i].lvl`, `lvOf(S, pi)`), sie steht nicht in `view()`. `level` nie mit `||` ersetzen, sondern mit `== null` prüfen.

## Client
- Notizblock `renderPad` (Spalte je Spieler, Zeile je Runde), Ansage `renderSay`.
- Gleicher Aufbau wie Blackjack und Imposter (gleiche Bauzeit): `put` schreibt nur bei Änderung, `dealing`, `tidy` nach Animationen, `held` = Computer wartet (Menü oder Tutorial-Karte offen). Karten über `Cards.dnd`/`Cards.flights`.

## Fallen
- Kein `giveup`; Ausstieg läuft über Computer als Stellvertreter oder `early`.
- `view().rounds` ist die echte Rundenzahl für diese Spielerzahl, nicht die Einstellung.
- Klassen `.seats`/`.seat` gehören dem gemeinsamen Startbildschirm.
