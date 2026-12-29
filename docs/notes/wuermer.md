# Würmer

Rundenweise Artillerie wie „Worms“ (Wunsch von Artur, 2026-12-29), 2 bis 6 Spieler, 2D auf einem Canvas. Einstellungen `land` (`mix` oder eine von sieben Welten), `each` Würmer je Spieler (höchstens 24 zusammen), `secs` je Zug, `arms` 0 normal, 1 viele, 2 alle ohne Ende, `level` Computer.

## Wer rechnet was
- **Eine Simulation für alle** (`sim.js`, 50 Schritte je Sekunde): nur + − · /, `Math.sqrt`, `floor`, `imul`, Sinus aus der Tabelle in `land.js`. Ein Test verbietet den Rest. Darum reist nur, was gedrückt wird: Läufe `[Schritte, Tasten, Winkel]` und Befehle `[0, Name, …]`.
- Ein Zug = Anfang `S.W` (Schnappschuss) + `S.runs`. `G.live(S)` = die Welt dazu (WeakMap, wird bei Bedarf aus beidem neu gerechnet, auch nach einem Neustart).
- Wer dran ist, rechnet sofort selbst und schickt neunmal je Sekunde `{t:"i", n, f, r}` (`n` Zug, `f` Schritte davor). `server.js` spielt es ein und reicht es unverändert weiter, ein voller Zustand geht nur zu Beginn und Ende eines Zuges hinaus. Passt `f` nicht, kommt `off` und die Seite lädt den Stand neu (`resync`).
- Sobald nichts mehr zu drücken ist (`W.m` ist nicht `go`, `back`, `drop`), rechnet die Engine den Rest in einem Rutsch (`Sim.finish`), `S.stage` wird `film`, `S.nextAt` = wenn alle ihn gesehen haben. Computer schicken ihren ganzen Zug in einem Stück (`Brain.think`).
- Winkel haben 4096 Schritte: 0 rechts, 1024 unten, 2048 links, 3072 oben.

## Welt (`land.js`, `sim.js`)
- `W.m`: `drop` (Kiste fällt), `go`, `back` (Zeit zum Weglaufen), `rest` (bis alles liegt), `count` (Schaden abziehen, Tote einzeln), `end`. `begin` macht den nächsten Zug.
- Land aus Startzahl und Welt, fünf Formen (Insel, zwei, Etagen, Höhlen, drei), dazu `STUFFS` (Bäume, Schneemänner …): Sie sind fest, `art.js` (`STUFF`) zeichnet dieselben Formen. Veränderungen stehen flach in `W.cuts` (`x, y, r`, `r` negativ = Stahlträger).
- **Neue Welt:** Eintrag in `WORLDS`, Dinge in `STUFFS` + `STUFF`, Farben in `LOOKS` (`scene.js`), drei Musikstücke und eine Umgebung (`tools/sounds.js`), Umrisse im Hintergrund (`backdrop`).
- **Neue Waffe:** Zeile in `WEAPONS`, Fall in `command` oder `moveThing`, Bild in `DRAW` (und `THING`), Ton in `SHOT`, Hinweis für den Computer in `HOLE`/`COST`. Der Test probiert jede Waffe durch.
- Rundes, das sich in einer Kerbe verklemmt, zitterte früher ewig: `wedged` legt es nach einer halben Sekunde ab (`on` = 2).
- Felder nur zeitweise am Wurm (`hitlist`) mit `delete` entfernen, nicht mit `undefined`: sonst ändert sich nach dem Speichern die Reihenfolge und der Vergleich der Stände schlägt an.
- Seil: `rope.p` = Aufhängung und Ecken, `rope.l` = Länge bis zur letzten Ecke. Durch den Boden ziehen geht nicht.
- Ab Runde `FLOOD` steigt das Wasser mit jedem Zug.

## Computer (`brain.js`)
- Läuft in einer Kopie nach links und rechts, probiert von mehreren Stellen Bögen durch (`look`, `flight`), bewertet mit `gain`, verzieht dann mit Absicht (`LV`: `aim`, `pow`). Danach testet er drei Arten, in Deckung zu gehen. Etwa 50 ms, höchstens 0,3 s.
- Gemessen: Treffer je Zug etwa 35, 55 und 64 Prozent. Seil, Düsenrucksack, Brenner, Superschaf benutzt er nicht.

## Client
- `app.js`: `T` = der Zug, der gerade zu sehen ist (eigene Welt, `T.q` noch abzuspielen), `next` = der nächste Stand, wartet, bis dieser zu Ende gesehen ist. Hängt einer weit hinterher, läuft es schneller.
- Maus zielt, gedrückt halten lädt. Am Handy vom Wurm nach hinten ziehen (`sling`), daneben schieben, dazu Knöpfe (`#pad`). Orte (`spot`): PC Klick, Handy tippen und Feuer.
- `scene.js` malt das Land einmal in Kacheln (Abstand zum Rand → Gras, Kante, Tiefe) und schneidet Löcher nur noch heraus (`carve`). Blätter, Schnee und Sand zeigen den Wind.
- `follow` = Kamera: Geschoss, dann wer sich bewegt, dann der Wurm am Zug. Selbst verschoben gilt 2,6 s.
- `?debug=1` gibt `window.__w` (T, V, L, S, scene, cmd); `__w.check` wird bei jedem Wechsel gerufen und eignet sich zum Vergleichen der Stände.
- Startbild und Symbol macht `tools/picture.js` aus denselben Zeichnungen.

## Ton (`sound.js`, `tools/sounds.js`)
- Technik in der Notiz `audio`. Je Welt drei Stücke, Rohaufnahmen nicht im Repo, Nummern in `public/sound/CREDITS.txt`.

## Fallen
- Prüfer mit künstlicher Verzögerung müssen die Reihenfolge der Nachrichten halten, sonst sieht man Abweichungen, die es echt nicht gibt.
- Playwright auf dem Server zeichnet mit Software: Schritte laufen trotzdem in echter Zeit, die Bildrate dort sagt nichts.
