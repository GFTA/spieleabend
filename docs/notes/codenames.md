# Codenames

Zwei Teams, 4 bis 10 Spieler (`minPlayers` 4, Computer zählen mit). Wer den Attentäter aufdeckt, verliert.

## Regeln im Code
- `LINKS` (Text „Hinweis: Wort,Wort,…“) ist Wortliste **und** Wissen der Computer. Daraus `TAGS`, `OF`, `WORDS`. Neue Wörter in mehrere Zeilen eintragen, höchstens etwa 12 Buchstaben.
- Phasen `setup` (Teams und Chef: `side {team, chief}`, `shuffle`, `go`) → `clue {text, n}` (n −1 = beliebig viele) → `guess` (`mark {i}` = Vorschlag, `pick {i}` = aufdecken, `stop`) → …
- `S.key`: 0/1 Team, 2 neutral, 3 Attentäter; 9 zu 8 Wörter. Nach `n + 1` richtigen ist Schluss.
- `clueError`: ein Wort, nicht (Teil von) einem Wort auf dem Tisch.
- Einzelspieler `quick: true` mit `role` guess/chief, ohne `setup`. Revanche: Chef wandert (`rotate`).
- `time` 0 = ohne Uhr; nach richtigem Wort beginnt sie neu.

## Geheim
`view().key` nur für Chefs und am Ende; `open` zeigt nur aufgedeckte Farben. Das Protokoll wird erst im View zu Text.

## Computer
`botClue` (`clueIdeas`, nie auf den Attentäter), `ranking`/`fit` zum Raten (je Platz, mit dessen Stufe). Mit Menschen im Team schlagen Computer nur vor (`mark`). Menschlicher Chef mit Computern sieht passende Vorschläge.
„Zufällig“ (`level` 0): jeder Platz würfelt bei `newGame` seine Stufe (`players[i].lvl`, `lvOf(S, pi)`), sie steht nicht in `view()`. `level` nie mit `||` ersetzen, sondern mit `== null` prüfen.

## Client
Handy und PC haben eigene Aufteilung; `buildBoard` baut einmal, `renderBoard` ändert nur Zustände. `banner` für Teamwechsel. `resume()` für die Uhr.
- Handy (hoch und quer): Spieler im Team als Bild über dem Namen, Chef mit Brille am Bild. Quer stehen Uhr, Teams und Dock rechts.

## Look „Nachtpost“
Eigener Look („Nachtpost“ ist nur der interne Name, überall sichtbar heißt das Spiel Codenames): Team Fuchs (Bernstein, `--t0`) gegen Team Rabe (Violett, `--t1`), Wörter sind Briefumschläge (`.cw::before` = Lasche), aufgedeckt kommt ein Wachssiegel (`.sg`) mit Bild aus `EMBLEM` (Fuchs, Rabe, Mond, Totenkopf). Schrift auf Teamfarben über `--on0/--on1` und `--tcOn`.
- `teamHTML`: je Team zwei Felder (Chef, Ermittler), `.role.on` ist gerade gefragt, „Beitreten“ steht im Feld.
- Der Hinweis liegt unter dem Brett (`#clueLine`, `order:2`), die Zahl kommt aus der aufklappenden Reihe `#nums`.

## Tutorial
`tour.js` hat je Rolle eigene Schritte. Vom Startbildschirm fragt `setup` nach der Rolle, aus dem laufenden Spiel entscheidet der Platz (`#game.spy`). Chef: Seed 41 mit Fackel, Blitz, Kerze → „Licht 3“. Ändert sich `LINKS` oder das Austeilen, Seed neu suchen.

## Fallen
- Dock und Hinweiszettel haben je Rolle eine feste Mindesthöhe, sonst springt das Brett beim Zugwechsel.
- `S.cur` ist beim Raten nur der erste Ermittler, raten darf das ganze Team. Wer wartet, sagt `waitingFor(S)`.
- `P.team`/`P.chief` überleben die Revanche.
- Menschlicher Playtest offen.
