# Activity

2 bis 8 Spieler, reihum einen Begriff zeichnen, erklären oder mit Emojis darstellen; die anderen tippen. Zwilling von `scribble/` (Raten und Zeichnen fast gleich, Korrekturen in beiden prüfen).

## Regeln im Code
- Einstellungen: `goal` 1–3 Durchgänge, `modes` Bitmaske (1 zeichnen, 2 erklären, 4 Emojis), `time` 1–3 (50/75/100 s), `level`.
- Phasen `prep` (20 s, `go`, einmal `swap`) → `play` → `reveal` (5,5 s) → …; `roundEnd` nur am Ende.
- Punkte: Schwierigkeit + Tempo (1 bis 3) für Rater, 2 bzw. 3 für den Darsteller je Löser. Hinweise bei 50 % und 75 % der Zeit.
- Emojis nur aus `EMOJI_GROUPS` (`emoji {op: add|undo|clear, e}`), damit niemand das Wort buchstabiert.
- Allein mit Computern ist man dreimal pro Durchgang dran.

## Zeichnen
Wie Scribble, aber ohne Farbeimer: `handlers.draw`/`drawsync`, `S.dn` für Lücken.

## Geheim
Wort nur für Darsteller und Löser. „Nah dran“ (`close`) erfährt nur, wer getippt hat (`view().feed` und `redact`, wie in Scribble); der Tipp selbst ist für alle lesbar.

## Computer
Raten nur, Plan `S.bots` beim Start. Falsche Tipps kommen aus derselben Spielart, aber nicht mit gleicher Wortform.
„Zufällig“ (`level` 0): jeder Platz würfelt bei `newGame` seine Stufe (`players[i].lvl`, `lvOf(S, pi)`), sie steht nicht in `view()`. `level` nie mit `||` ersetzen, sondern mit `== null` prüfen.

## Client
`renderGame` je Spielart, `buildEmojiPad`/`renderEmojiStage`, `queue`/`flush` bündeln Striche alle 100 ms, `resume()` für die Uhr.
- Handy quer: `.arena` und `.stage` sind `display:contents`, alles außer Bild/Karte/Emojis steht rechts. Beim Emoji-Bauen auch das Dock, damit das Emoji-Feld links unter der Reihe steht.
- `.wd` heißt der Knopf für die Strichdicke **und** ein Wort im Begriff (`.wordline .wd` setzt die Knopf-Regeln zurück).

## Fallen
- `view().word` prüft `pi === S.cur`: Zuschauer haben −1.
- Test „time runs through“ ist gelegentlich wacklig (Zufall).
