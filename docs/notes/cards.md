# System: Karten bewegen (`shared/cards.js`, `shared/cards.css`)

`window.Cards`, nur Bewegung, keine Regeln. Genaue Optionen stehen als Kommentar direkt über jeder Funktion.

- `dnd({root, grab, target, drop, zones, canStart, release, onStart, onEnd, tap, slop, tilt, strip})`: Ziehen mit Maus und Finger. `drop` → `false` = zurückschnappen. Am Anfang von `render()` `dnd.defer()` bzw. `dnd.busy` prüfen, `onEnd(true)` holt das Neuzeichnen nach. `abort()` bricht ab.
- `fly({rect, to|frames, html, flip, hide})`: eine Karte in der Luft.
- `flights({resolve, off, onLand})`: `add()` beim Verarbeiten der Events, `run()` **nach** dem Neuzeichnen, `hide()` nach jedem Neuzeichnen. Ziel bleibt unsichtbar bis zur Landung.
- `autoFlip(box, sel)`: Hand gleitet beim Umsortieren (Abgleich über `data-id`). `cascade(n)`: überlappende Stapel. `shuffle(rect)`: Mischen.

**Nutzer:** Uno, Phase 10, Skip-Bo, Skyjo, Scrabble, Exploding Kittens, Rummikub (Plättchen), Wizard, Blackjack (Chips ziehen, Karten fliegen). Bestes Muster: `skipbo/public/app.js`.
**Eigene Zieh-Logik haben:** Schiffe, Carcassonne, Catan, Dame, Schach, Billard (keine Karten, Einrasten auf Feldern). Poker hat eigene Flüge.

## Fallen
- iOS schickt Zeiger-Events an das Element, auf dem der Finger aufsetzte, auch wenn es weg ist: darum hört das Modul doppelt.
- Vergessenes `run()` = nichts fliegt; vergessenes `hide()` = Karte doppelt zu sehen.
- Klassen mit `cd-` gehören dem Modul.
