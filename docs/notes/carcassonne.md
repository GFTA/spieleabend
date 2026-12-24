# Carcassonne (Grundspiel mit Wiesen)

2 bis 5 Spieler, 72 Plättchen, 7 Figuren, Ziel 1 bis 3 Siege. Kommentare in der Engine sind deutsch.

## Regeln im Code
- `TYPES` A bis X: `sides` (N, O, S, W, je drei Zeichen F/R/C), `feats` = Merkmale `{k: K|R|C|F, e: Kantenfelder 0..11, s: Wappen, cities: angrenzende Städte (Wiese)}`. Neue Reihenfolge der `feats` bricht alte Spielstände und `tiles.js`.
- Brett `S.board["x,y"]`, Start bei (72,72), Drehung `r` 0..3. Zug: Phase `place {x, y, r}` → Phase `meeple {feature|null}`; wird übersprungen, wenn nichts frei ist.
- Verbundene Merkmale: Union-Find über Kantenfelder (`S.uf`, `S.comp` mit `tiles`, `shields`, `open`, `meeples`, `cities`). `open <= 0` = fertig. `linkTile` verbindet, `scoreComponent` wertet, `scoreMeadows` am Ende (3 je fertiger Stadt).
- Unlegbare Plättchen: Event `discard`, neu ziehen. Aufgeben beendet die Runde für alle, `quit` kann nicht gewinnen.
- Phase heißt hier `place`/`meeple`, **nicht** `play`.

## Computer
`think` (auch für Übersprungene). Leicht zufällig, Normal bewertet Platz und Figur zusammen (`botScoreMove`) und merkt die Figur in `S._botFeat`. `botPlan` 2 bis 4 s, liest `BOT_MS` direkt aus der Umgebung.
- Profi (`proPlace`): legt das Plättchen an jeder Stelle samt jeder möglichen Figur (`bestSpot`) probeweise in eine Kopie (`copyBoard`: liest durch, kopiert nur die Merkmale nebenan) und bewertet die Lage mit `lookout` (erwartete Punkte aller besetzten Merkmale plus Wert der freien Figuren, gegen den besten Gegner gerechnet). Kennt nur die Zahl der restlichen Plättchen, nicht ihre Reihenfolge.
- Gemessen gegen Normal: 84 % Siege zu zweit, 64 % zu viert (gleich stark wären 50 % und 25 %). Eine ganze Partie mit Profis rechnet etwa eine halbe Sekunde, deshalb in Tests nur wenige.
- „Zufällig“ (`level` 0): jeder Platz würfelt bei `newGame` seine Stufe (`players[i].lvl`, `lvOf(S, pi)`), sie steht nicht in `view()`. `level` nie mit `||` ersetzen, sondern mit `== null` prüfen.

## Client
- `public/tiles.js` (`CarcTiles`) zeichnet jedes Plättchen aus seinen Merkmalen als SVG.
- Kamera `cam`: passt sich an, bis der Spieler schiebt oder zoomt (`camTarget`, `userCam`, `camReset`). Ebenen `#lyT` (Plättchen), `#lyM` (Figuren), `#lyH` (Hinweise).
- Plättchen ziehen: eigene Logik (`dragPlace`, `dragLoop`, `dragEnd`) mit Einrasten und Mitscrollen am Rand; Tippen geht auch.
- Figuren fliegen heim (`flyMeepleHome`, Ziele aus Event `score.from`), Punkte `scorePop`.

## Fallen
- `.tdock .who > div:not(.dice){flex:1}` hat hohe Spezifität.
- Bei großem Brett steht die Kamera auf dem letzten Plättchen: Tests dürfen nicht blind in die Mitte klicken.
- Rundenende schnell testen: Spielstand über `store` setzen und fortsetzen statt ganze Partie.
