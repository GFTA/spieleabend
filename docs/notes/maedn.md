# Mensch ärgere dich nicht

2 bis 8 Spieler, Ziel „Erster gewinnt“ (`goal` 1) oder „Alle Plätze“ (`goal` 2). Referenzspiel für die Server-Tests (Chat, Lobby, Abstimmungen, Revanche liegen in `maedn/test/`).

## Regeln im Code
- Brett: Stern mit 4 Armen (bis 4 Spieler), 6 (5–6), 8 (7–8): `armsFor`. Rundenlänge `S.track` = 40 / 48 / 30 (`lapFor`; 8 Arme bewusst gekürzt). Felder je Platz 10, beim 6-Arm-Brett 8 (`perArm`).
- Figur-Wert `pieces[k]`: −1 Haus, 0..track−1 Schritte ab eigenem Startfeld, track..track+3 Ziel, −2 aufgegeben. Absolutes Feld über `abs(S, o, rel)`. Immer `trk(S)` statt 40 verwenden.
- `S.need`: `roll` oder `move`. `legalMoves(S, pi, d)` enthält alle Pflichten (Rauskommen, Startfeld räumen, Schlagpflicht).
- 12 Hausregeln in `RULES`, Standard nur `three` (dreimal würfeln). `teams` nur bei genau 4 Spielern (Gegenüber), Fertige würfeln für den Partner (`owner`).
- `clock`: 20 s, Engine-Uhr (`deadline`/`tick`).
- `S.rig` = vorgegebene Würfe (nur Tutorial).
- Weiterspielen: nur bei `goal` 1 ohne Teams; `S.playedOn`.

## Computer
`score()` bewertet jeden Zug (Schlagen, Ziel, Gefahr über `danger`), Stufe 1 zu 40 % Zufall. Stufe 3 und der Tipp nehmen `proScore`: Wert des ganzen Bretts nach dem Zug (`wealth` in Schritten, `risk` = Chance, bis zum nächsten eigenen Zug geschlagen zu werden, der Führende zählt am meisten). Gemessen: Profi gegen Normal 59 % zu zweit, 30 % zu viert (viel Glück im Spiel). 0 = Zufällig (`lvOf`). `view().tip` und `moves[].risk/flee` für die Anzeige.

## Client
- Geometrie nur in `public/board.js` (`MaednBoard.geometry(arms)`, ohne DOM, eigener Test). Die Engine kennt nur Feldnummern.
- `animateMove` läuft Feld für Feld (Web Animations, keine CSS-Klassen), Rauswurf fliegt ins Haus. `spinDie`/`renderDie` für den Würfel.
- Namensschilder: am PC neben dem Brett (`alignBadges`, `placeBadges`), am Handy darunter. Eigene Skin-Regel für `.badge[data-seat]`.
- Tipp auf den Würfel führt den einzigen möglichen Zug aus (`tapDie`).
- Handy quer: Brett über die volle Höhe; `#pstrip` und `#lastMove` stehen `position:fixed` rechts unten und zählen in `layoutBoard` nicht mit (`offsetParent` ist `null`).

## Fallen
- Alte Spielstände ohne `arms`/`track` zählen als 40er-Brett.
- `level` 0 ist gültig (Zufällig), mit `== null` prüfen.
