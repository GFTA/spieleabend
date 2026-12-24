# Scrabble (deutsch)

2 bis 4 Spieler, 15×15, 102 Plättchen, 1 bis 3 Siege. Wörterbuch-Prüfung `check`: 2 mit Zusammensetzungen, 1 streng, 0 aus.

## Wortliste
`public/words.txt` ist **nicht im Repo** (GPL). Erzeugen mit `scrabble/scripts/make-words.sh`. Ohne Datei: keine Prüfung, Computer kann nur tauschen oder passen, Tests mit echter Liste werden übersprungen. Frische Klone und Worktrees haben sie nicht.
`setWords()` füllt das sortierte Feld `DICT` (Großbuchstaben, ß als SS); Server liest beim Start, Browser lädt bei Bedarf (`loadWords`).

## Regeln im Code
- `S.board[y * 15 + x] = {l, p, b}`, `p.rack` Buchstaben, `?` = Joker. `PREMIUM` DL/TL/DW/TW.
- `play {tiles: [{x, y, l, b}]}`: `evaluate(board, placed, mode)` prüft Lage und liefert Wörter, Punkte, `bad`. Abgelehntes Wort kostet keinen Zug. `exchange {letters}` ab 7 Plättchen im Beutel, `pass`.
- Sechs punktlose Züge in Folge (`S.scoreless`) beenden die Runde.
- `compound` erlaubt 2 bis 3 Listenwörter mit Fugenelement (`FUGEN`).

## Computer
`generate` (Appel/Jacobson: Anker, Kreuzprüfung, Eingrenzen im sortierten Feld), Auswahl je Stufe. Tests vergleichen mit Brute Force.
„Zufällig“ (`level` 0): jeder Platz würfelt bei `newGame` seine Stufe (`players[i].lvl`, `lvOf(S, pi)`), sie steht nicht in `view()`. `level` nie mit `||` ersetzen, sondern mit `== null` prüfen.

## Client
- Gelegt wird zuerst nur lokal (`placeTile`, `recall`), Vorschau mit Punkten und Wörterbuch-Haken (`preview`), dann `sendPlay`. `Cards.dnd` für Plättchen, Joker-Auswahl `askBlank`, Tauschen `paintSwap`, fremde Plättchen `startFlights`.
- Handy quer: `.arena` ist `display:contents`, Brett links über die volle Höhe, Ständer, Knöpfe, Beutel und letzter Zug rechts. Am niedrigen Handy hochkant fällt die Zeile „Du bist dran“ weg, damit das Brett die Breite nutzt.

## Fallen
- Browser-Test: `scripts/e2e/run scrabble.js`. Der Servertest war schon einmal wacklig (zufällige Züge).
- Server cached Dateien: nach neuer `words.txt` Container neu starten.
