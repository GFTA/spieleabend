# Scribble (wie skribbl)

2 bis 10 Spieler, reihum zeichnen (nur Menschen), alle anderen raten im Chat. Zwilling von `activity/`: Raten (`norm`, `lev`, `match`), Zeichnen und Computer sind dort fast gleich.

## Regeln im Code
- Einstellungen: `rounds` 1–10, `time` 30–180 s, `words` 1–5 zur Auswahl, `hints` 0–5, `level`. `newGame(players, opts)`.
- Phasen `choose` (15 s, `pick {i}`; bei 1 Wort übersprungen) → `play` → `reveal` (6 s) → nächster; `roundEnd` nur am Spielende (`last.over` immer wahr).
- `guess {text}`: „ok“ mit Tippfehlern/Plural/Artikel, „close“, „no“. Punkte 100 bis 500 nach Tempo, −25 je Vorgänger, mindestens 40; Zeichner bekommt den Schnitt.
- `WORDS` in drei Schwierigkeiten, `A|B` = gleichwertige Antworten. `S.order` nur aus Menschen; übernommene Plätze werden übersprungen.

## Zeichnen
Läuft **am Zustand vorbei**: `handlers.draw`/`drawsync` in `server.js`, Client `on.msg`. Ops: `b` Strich, `m` weiter, `f` Farbeimer, `u` zurück, `x` löschen; logisch 1000×750. `S.dn` zählt Pakete, fehlt eins, holt `requestSync` alles neu. Gefüllt wird auf jedem Gerät selbst (`floodFill`). Grenzen `MAX_OPS`, `MAX_STROKES`, `MAX_POINTS` in der Engine.

## Geheim
Wort nur für Zeichner und Löser, sonst `pattern`. „Nah dran“ nur für den Tippenden (`view().feed` und `redact`). Zeichner und Löser schreiben privat (`priv`), Verraten wird abgelehnt.

## Computer
Zeichnen nie. Beim Wortstart wird ein Plan `S.bots` gewürfelt (Zeitpunkt + Text), falsche Tipps haben dieselbe Form wie das Wort.
„Zufällig“ (`level` 0): jeder Platz würfelt bei `newGame` seine Stufe (`players[i].lvl`, `lvOf(S, pi)`), sie steht nicht in `view()`. `level` nie mit `||` ersetzen, sondern mit `== null` prüfen.

## Client
Links Spieler, Mitte Zeichenfläche mit Werkzeugen, rechts Chat; am Handy untereinander. Eingabefeld behält nach dem Senden den Fokus (Wunsch). `resume()` verschiebt Uhren beim Fortsetzen (`savedAt`).
- Handy quer: `.arena` und `.stage` sind `display:contents`, links das Bild, alles andere als Zeilen rechts.

## Fallen
- Klasse `.on` gehört `kit.css` (grüner Online-Punkt): eigene Zustände `.active` nennen.
- Letzte Striche nach Zugende werden in `server.js` still verworfen.
- Zeichnen mit echtem Finger wurde nie von einem Menschen geprüft.
