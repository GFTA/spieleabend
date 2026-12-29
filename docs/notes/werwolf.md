# Werwolf (Vorbild Wolvesville)

5 bis 16 Spieler (`minPlayers` 5), App ist Spielleiter. Einstellungen `mode` 1 Einsteiger / 2 Klassisch / 3 Chaos, `tempo` 1–3, `level`.

## Ablauf
`roles` → `night` → `dawn` → `day` → `vote` → `verdict` → `night` …, jede Phase mit Uhr (`phase()`, `SECS`); sind alle Lebenden `ready`, geht es sofort weiter (`advance`). `cur` ist immer −1. Nach 20 Tagen endet es ohne Sieger.

## Regeln im Code
- `ROLES` (19 Rollen, Team v/w/s, Aura), `SKILLS` (Phase, Text, `once`), `deck(n, mode)` verteilt.
- `skills(S, pi)` = was der Spieler jetzt darf, mit Zielen; `use {k, i}` löst aus. Änderbare Wahlen liegen in `S.sel[k][pi]` und werden erst in `dawn`/`verdict` ausgewertet (Reihenfolge dort: Hinrichtung, Biss/Messer mit Schutz, Gift, Rückholen).
- `kill` (samt Folgen: Jungwolf, Kopfgeldjäger), `checkWin`, `finish(side)` mit v/w/fool/hunter/killer/x.
- Abstimmung: einfache Mehrheit ab zwei Stimmen, Bürgermeister doppelt, `abstain`; haben alle gewählt, bleiben 3 s (`lastCall`).

## Geheim (das Wichtigste)
- Rollenwissen je Spieler in `p.know`, Nachrichten tragen `to` (Leser), Events mit `to` filtert `redact`.
- Neue Rolle oder Nachricht: immer Test in „nothing secret leaves the engine“ ergänzen.
- Medium und Wärter schreiben ohne Namen (`as`).
- Raum-Chat ist im Spiel gesperrt (`chatBlock`); geredet wird mit `say {text, ch}` in den Kanälen day, wolf, jail, dead (`channels`, `audience`).

## Computer
Nur Wissen des Platzes plus `S.claims` (aus dem Chat gelesen: `listen`, `mentions`, Wörter wie „verdächtig“, „sauber“). `steps` legt je Phase fest, wann sie was tun; `S.bc` zählt Schritte. `pass` ist nur für Computer.
„Zufällig“ (`level` 0): jeder Platz würfelt bei `newGame` seine Stufe (`players[i].lvl`, `lvOf(S, pi)`), sie steht nicht in `view()`. `level` nie mit `||` ersetzen, sondern mit `== null` prüfen.

- Tutorial: `S.spare` (Platz, nur `arrange` in `tour.js` setzt es) schützt den Übenden in Nacht 1 und bei der ersten Abstimmung vor den Computern. Der feste Startwert allein reicht nicht, jeder zusätzliche Tipp verschiebt den Zufall.

## Client
Kacheln je Spieler (`tileHTML`), Neuigkeiten `renderNews`, Gespräch `renderTalk`, Dock mit Fähigkeiten `renderDock`. `resume()` für die Uhr.

## Fallen
- Spielerzahl 16 von Hand gesetzt (Generator erlaubt nur 10).
- `early` hat keinen Zwischenstand (`score: null`): sonst würde er Rollen verraten.
- Menschlicher Playtest offen.
