# Phase 10

Kartenspiel reihum, 2 bis 6 Spieler, alle 10 Phasen oder kurz bis Phase 5 (`goal` 10/5).

## Regeln im Code
- 108 Karten `{id, c: r|y|g|b|w (Joker)|s (Aussetzen), v: 1..12}`, 10 auf der Hand. `PHASES[1..10]` = Gruppen `{k: set|run|color, n}`.
- Zug: `step` „draw“ → „act“ → abwerfen. `lay` braucht alle Gruppen auf einmal (Reihenfolge egal) und eine Restkarte zum Abwerfen; danach `hit` (anlegen) und `swap` (Joker gegen echte Karte tauschen, bei allen).
- Aussetzen: `discard` mit `target`; bei mehr als 2 Spielern wählbar. Wer schon aussetzt (`skipped`), kann nicht noch einmal getroffen werden. Oben liegendes Aussetzen darf man nicht aufnehmen.
- Rundenende, sobald eine Hand leer ist (auch durch Anlegen). Strafpunkte 5/10/15/25. Wer ausgelegt hat, steigt auf. Spielende: jemand über `goal`; unter den Fertigen gewinnen die wenigsten Punkte.
- Hausregeln: `outBonus` (−10 für den Beender), `clock` (45 s, Engine-Uhr über `deadline`/`tick`, nicht `turnClock`).

## Wichtige Funktionen
`makeGroup` (gültige Gruppe? Joker füllen Lücken, dann nach oben), `fitOnto` (anlegen), `swapSpot` (Joker-Platz), `findPhase` (legbare Auslage), `missing` (wie viele Karten fehlen, Fortschrittsleiste und Computer), `planMove(S, pi, level)` (nächster Zug, Stufe 3 = Tipp-Knopf in `view().tip`), `autoTurn` (Zug bei Zeitablauf/Überspringen).

## Geheim
Nur die eigene Hand; `redact` entfernt die Karten-ID beim Ziehen vom Stapel. `last` (mit allen Händen) nur bei `roundEnd`.

## Computer
Stufen 1–3, 0 = Zufällig (jeder Sitz hat `lvl`, gelesen über `lvOf`). Standard-Tempo des Servers.

## Client
- `staged`: die eigenen Phasen-Felder, in die man Karten schon vor dem Ziehen legen kann; `suggest()` füllt sie, `layNow()` legt aus.
- Animation: `snap()` vor, `animate(ev, before, V)` nach dem Neuzeichnen, Karten fliegen von alter zu neuer Position; `dealIn()` beim Austeilen.
- Phasenleiter links ab 1100 px, sonst Fenster (`#ladderPick`); Platzfarben über `seatColor`.
- Ziele beim Ziehen: `dropTargets` (Felder, Ablage, Gruppen, Joker darin).
- Handy quer: eigenes Raster statt der Spalte rechts (Spieler oben, Stapel links, Felder und Gruppen daneben, Hand flach unten). „Phase 3“ wird am schmalen Schild zu „P3“ (`.xl`).

## Fallen
- Kartenbreite `--cw` nie an `.card` selbst setzen: Hand, Felder, Gruppen und Stapel geben sie vor (mal `--cs`, die Größe aus den Einstellungen). Handy quer hat feste Größen.
- `level` 0 ist gültig: nie `level || 2` für die Einstellung, sondern `== null` prüfen.
- Gelegte Karten liegen immer nebeneinander (Umbruch), nicht gestapelt: Wunsch aus dem Playtest.
- Zum Neustart der Runde im Menü wird `phaseAtStart` zurückgesetzt.
