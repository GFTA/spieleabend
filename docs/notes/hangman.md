# Galgenmännchen (Ordner `hangman/`)

Reihum raten, 2 bis 8 Spieler, 3/5/8 Runden (`goal`). Wort zufällig oder von einem Mitspieler (`pick`: `random`/`player`).

## Regeln im Code
- `WORDS` (14 Kategorien, Großbuchstaben, ß bleibt ein eigener Buchstabe) → `LIST`. `normWord` statt `toUpperCase` verwenden (sonst wird ß zu SS).
- Phasen `choose` (Wortgeber `S.chooser` tippt `word {word, hint}`) → `play` → `roundEnd`.
- `letter {l}`: Treffer = 1 Punkt je Vorkommen, nochmal dran. `solve {word}`: 1 Punkt je verdecktem Buchstaben, +3; falsch zählt als Fehler. 10 Fehler (6 bei `hard`), gehängt → Wortgeber +5.
- Hausregeln `hint`, `hard`, `streak`, `clock` (20 s / 60 s beim Aussuchen).
- Wer aussteigt (`out`), rät in dieser Runde nicht mehr; `active(S)` = Ratende ohne Wortgeber.

## Geheim
`view().word` nur für den Wortgeber oder am Rundenende, sonst `mask`.

## Computer
Nutzt nur die Maske: häufige Buchstaben, ab einem Anteil aufgedeckter Buchstaben die Wortliste (`BOT`-Tabelle je Stufe). Ein Stellvertreter des Wortgebers bekommt einen eigenen Plan in `server.js` (Phase `choose`).

## Client
`gallowsHTML` (Galgen je Fehler, SVG), `wordHTML`, Tastatur im Dock, `guess()` auch über echte Tasten.
- Handy quer: Galgen und Wort links, Tastatur zu acht je Reihe rechts, beim Lösen (`#solve`) ist sie ausgeblendet.

## Fallen
- `cur` ist in `choose` der Wortgeber.
- Im Einzelspieler immer Zufallswörter.
- `level` 0 = Zufällig.
