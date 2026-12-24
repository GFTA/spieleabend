# Catan (Grundspiel)

2 bis 4 Spieler, Ziel 8/10/12 Punkte (`target`), 1 bis 3 Siege. Aufgeteilt in viele Client-Dateien.

## Regeln im Code
- `GEO`: Hexfelder, Ecken (`verts`), Kanten (`edges`), Häfen, einmal berechnet und auf Server und Browser gleich nummeriert. Zustand: `S.vert[v] = {o, c}` (c = Stadt), `S.edge[e] = Spieler|-1`, `S.hexes`, `S.robber`.
- Schritte `S.step`: `settle`/`sroad` (Aufbau, `setupK`) → `roll` → evtl. `discard` (alle gleichzeitig, `S.disc`) → `robber` → `main` → `end`.
- Aktionen im Objekt `ACTIONS`: build, roll, discard, robber, bank, buyDev, play, offer, accept, decline, confirm, cancel, end. Rückgabe = Fehlertext oder `null`.
- Helfer arbeiten auf Zustand **und** View: `spots`, `roadOk`, `settleOk`, `cityOk`, `portRate`, `roadLength`, `victimsAt`.
- Handel: ein offenes Angebot (`S.trade`, 25 s über `tick`), Zusagen sammeln, Anbieter wählt mit `confirm`.
- Sieg nur im eigenen Zug (`checkWin`). Weiterspielen: Fertige sammeln nicht mehr; 20 Runden ohne neuen Punkt beenden es (`idle`).
- Wer handeln muss: `actors(S)` (mehrere) bzw. `view().actor`, nicht `cur`.

## Geheim
Fremde Hände nur als Anzahl, Siegpunktkarten erst am Ende (`vpCards`). `steal` nennt den Rohstoff nicht.

## Computer
`botMove` je Schritt, `botGoal` wählt das nächste Bauziel (Leicht, Normal). Stufe je Sitz über `lvOf`; 0 = Zufällig, `player.lvl` wird nur dann in `newGame` gewürfelt.
- Profi (`pro…`): `options` listet Stadt, Siedlung samt Straßen (`reach`), längste Straße (`roadPlan`) und Entwicklungskarte; `wins` = Runden bis zum Ziel (`roundsFor` mit Bankkursen, `pace` = Runden pro Punkt). Startplätze paarweise (`proSettle`), Handel nie mit Führenden (`leads`), Räuber nach `threat`.
- Alle Stufen kennen von fremden Händen nur die Kartenzahl (`guess` schätzt fürs Monopol), ein Test tauscht die verdeckten Karten aus.
- Gemessen: Profi gegen Normal 67 % zu zweit, 50 % zu viert; Normal gegen Leicht 80 % / 52 %.
- Pausen nach der Länge der Animationen (`S.pace`, `paceOf`), Schlüssel `S.seq`.

## Client
- `board.js` SVG-Brett und Zielpunkte (`spots`, `nearest`, `hot`), `fx.js` Warteschlange für Animationen (der Zustand ist schon endgültig), `sheets.js` Handeln/Karten/Abgeben/Opfer, `app.js` Tisch und Dock.
- Teile per Ziehen (`startDrag`) und Antippen (`pieceClick`, `aim`).

## Fallen
- SVG-Trefferflächen brauchen `rgba(0,0,0,.01)`; `transparent` ist nicht klickbar.
- `cleanHand` für alles, was Rohstoffe vom Client enthält.
- Die Frist für Angebote läuft über `tick`/`nextDeadline`, nicht über die Zug-Uhr des Servers.
- Neue Ereignisse brauchen einen Handler in `fx.js` und eine Dauer in `paceOf`.
