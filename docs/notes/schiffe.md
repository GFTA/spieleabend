# Schiffe versenken

2 bis 4 Spieler, jeder gegen jeden oder 2 gegen 2. Feldgröße 5/8/10/12/14/16, Ziel 1 bis 3 Siege. Größter Client im Repo (Aufstellen, mehrere Bretter).

## Regeln im Code
- Schiffsformen `SHAPES` (Linie L2–L5, breit W2–W4, schräg D3/D4), Flotten je Feldgröße in `FLEETS`. Ein Schiff kommt als Liste von Zellen; `matchKey`/`canon` erkennen Form und Teilnummern, `placeError`/`fleetError` prüfen.
- Phasen `place` (alle gleichzeitig: `place {ships}`, `unready`) → `play` → `roundEnd`.
- `p.marks`: ein Text mit einem Zeichen je Zelle: `.` unbekannt, `o` Wasser, `~` sicher Wasser, `x` Treffer, `#` versenkt. Für alle sichtbar.
- Aktionen `shoot`/`sonar`/`bomb`/`torpedo` mit `{target, cell}`, `giveup`, `skip`.
- 9 Hausregeln (`RULES`, mit `def` = Standard an: `again`, `rotate`). `rotate`: `targetsFor` erlaubt nicht zweimal hintereinander denselben Gegner. `clock` 15 s, bei 5×5 immer 8 s. `teams` nur zu viert (Platz 1+3 gegen 2+4).
- `flagship`: sinkt das größte Schiff, ist die Flotte raus. `S.shotLog` für die Wiederholung am Ende.

## Geheim
`view().players[].ships` nur für sich, den Teampartner oder am Rundenende. Sonar-Ergebnis nur in `view().sonars` des Lauschers; das Event nennt keine Zahl.

## Computer
`aim` mit `heatmap` (wie viele Lagen der Restflotte decken eine Zelle), nur aus öffentlichen Marken. Stufe 2 zielt oft absichtlich ungenau. `server.js` lässt einen Stellvertreter in der Aufstellphase selbst aufstellen (sonst warten alle ewig).

## Client
- Aufstellen: Entwurf (`ensureDraft`, `placeTap`, `turnInPlace`) mit eigener Zieh-Logik (`dragStart`, `dragMove`, `dragEnd`, `dragTurn`), Drehen während des Ziehens.
- Bretter teilen sich den Platz: `layoutFoes`/`layoutBoard` wählen die Spaltenzahl mit den größten Brettern, `duo()` für zwei Bretter nebeneinander.
- Zielhilfe `possible`/`impossible`, Tipp `hint`, Waffen `weapons`/`weaponArea`, Wiederholung `renderRoundEnd` → `tick`.
- Eigene Skin-Regel für `.opp[data-seat]`.
- Handy quer: `.weapons`, `.harbor` und `.placebar` stehen `position:fixed` rechts unter dem Dock. `offsetParent` ist dann `null`, darum rechnet `layoutBoard` sie nicht mit; Schiffe lassen sich dort auch seitwärts aus dem Hafen ziehen.
- Namen und Flotten über mehreren Brettern schrumpfen mit dem Brett (`.foe` ist ein Container, `cqw`).

## Fallen
- `cur` ist in `place` −1. Prüfungen auf „wer ist dran“ dürfen dort nicht greifen.
- `level` 0 = Zufällig.
- Breite über `--appw`/`--dockw` in `index.html` (wächst ab 1100 px mit dem Fenster).
