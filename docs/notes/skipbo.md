# Skip-Bo

Kartenspiel reihum, 2 bis 6 Spieler. Karten sind bloße Zahlen: 1 bis 12, `0` = Joker (`WILD`).

## Regeln im Code
- 162 Karten, 5 auf der Hand, 4 Bauhaufen (`S.build`, Länge = letzte Zahl), 4 eigene Ablagen (`p.disc`), Vorrat `p.stock` (letztes Element = oben, offen).
- Vorrat: 30 (bis 4 Spieler) bzw. 20, einstellbar 10/20 (`stockOpt`, 0 = Standard). Ziel 1 bis 3 Siege.
- `play {from: hand|stock|disc, c, i, to}`, `discard {c, to}` beendet den Zug, `pass` nur mit leerer Hand. Der Kartenwert `c` ist Teil jeder Aktion, damit eine verspätete Nachricht nie eine andere Karte spielt.
- Leere Hand wird sofort auf 5 aufgefüllt, der Zug geht weiter. Haufen bei 12 → `S.done`, wird später neu gemischt.
- Stillstand: `S.stall` ≥ 2 × Spieler → kleinster Vorrat gewinnt (`how: "stall"`). Aufgeben gibt die Runde ebenfalls dem kleinsten Vorrat.
- Weiterspielen: Plätze in `S.places`, Fertige haben `fin`; nur wenn mit `how: "stock"` gewonnen wurde.

## Computer
`botMove`: Stufe 1 und 2: Vorratskarte → Kette zum Vorrat (`findChain`, begrenzt auf 4000 Knoten) → sichere Karten → Joker nur als letzte Handkarte. Stufe 3 (`proMove`): passt die Vorratskarte, sofort legen; sonst alle Zugfolgen dieses Zugs durchgehen (höchstens 1000 Stellungen) und das beste Ende ansteuern. Gewichte in `W`, `threat` schätzt aus den offenen Ablagen, wie leicht ein Gegner seine Vorratskarte loswird. Stufe 0 = Zufällig (`lvOf`, `players[i].lvl`, nur bei Stufe 0 gewürfelt; `level` immer mit `== null` prüfen).
Nie `P.stock[length - 2]` ansehen: die zweite Vorratskarte ist verdeckt (Test tauscht alles Verdeckte aus). Tempo in `botPlan`, Schlüssel über `S.mv` (zählt jede Aktion).
Gemessen (Dezember 2026): Profi gegen Normal 82 % zu zweit, 37 % zu viert, 21 % zu sechst.

## Geheim
Nur `view().hand` (eigene). Events nennen beim Ziehen nur die Anzahl, kein `redact` nötig.

## Client
- Gutes Muster für Kartenspiele mit `Cards.dnd` + `Cards.flights` + `Cards.cascade` (Ablagen).
- `handleEvents` sammelt Flüge, `resolve(dst)` liefert das Ziel erst nach dem Neuzeichnen. Nach einem Zug `fl.run()`.
- Eigene Züge erscheinen sofort (`markSent`), `validateSel` räumt eine ungültig gewordene Auswahl auf. Zweites Antippen = `autoPlay` auf den ersten passenden Haufen.

## Fallen
- Handkarten haben keine IDs (gleiche Werte sind gleich): im Client über Wert + Position arbeiten (`remove1`).
- `skip` lehnt ab, wenn der Host selbst dran ist.
