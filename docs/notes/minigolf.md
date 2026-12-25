# Minigolf (3D)

1 bis 8 Spieler, alle schlagen gleichzeitig (`cur` ist immer −1). Welt `course` (`mix` oder eine von sechs), `holes` 3/6/9/18, `limit` Sekunden pro Bahn (0 = ohne), `kind` 0 gebaut / 1 gewürfelt, `level` Computer.

## Bahnen (`public/course.js`, `public/holes.js`)
- Eine Bahn ist eine Textzeile aus Bausteinen (`T S U L S:mill C`, Liste oben in `course.js`), eine Schildkröte läuft sie ab. `compile` → Zellen 2×2, Wände, Schienen, Hindernisse, Raster `grid` für die Physik (mit Cache). `ok`/`why`: kreuzt sich, Loch auf einer Fuge, unbekannter Baustein.
- Gebaute Bahnen: `BUILT` = 9 Zeilen je Welt `[Name, Code, Par]`, leicht → schwer. `roll` würfelt neue (0,2 ms). `parOf` schätzt das Par, `node test/par.js [welt|roll]` misst es mit dem Computer.
- `wayLeft(L, x, z)`: Restweg zum Loch, das Ziel des Computers und der Kamera.

## Physik (`public/physics.js`)
- Feste Schritte 1/240 s, Ballradius 0,1. **Nur + − · /, `Math.sqrt`, `floor`, `min`, `max`**, Sinus über `C.sinT` (in Umdrehungen). Ein Test wacht darüber.
- Boden = Höhenformel je Zelle (`shape`, Steigung in `SL`), Wände = Stäbe mit runder Oberkante, Loch = fehlender Boden mit Kante (zu schnell → hüpft drüber).
- Looping, Röhre, Kanone, Portal sind Schienen (`rails`, `ride`): dort zählt nur noch die Strecke. Zu langsam im Looping → fällt.
- Hindernisse (`moverAt`) hängen nur am Schritt `k` der Bahnuhr. Liegt der Ball in ihrer Reichweite, wartet der Schlag auf sie (höchstens 7 s).

## Regeln (`public/game.js`)
- `S.stage`: `hole` (läuft) oder `pause` (Schlagtabelle, 9 s oder alle `ready`). Fristen über `nextDeadline`/`tick`.
- `shot {dx, dz, p, k}`: Der Server rechnet sofort alles aus, Event `shot` trägt Start, Schlag, `k`, Dauer, Ergebnis. `p.free` = wann der Ball liegt. `k` darf 0,9 s von der Serveruhr abweichen, sonst nimmt der Server seine eigene.
- `shift(S, ms)` verschiebt alle Zeiten (Pause im Einzelspieler, gespeichertes Spiel).

## Client (`public/app.js`, `public/world.js`)
- `V` gilt sofort, der Ball läuft als Film hinterher (`B[i].film`, `advance` rechnet bis zur Bahnuhr). „Fertig“ und Summen zeigt die Leiste erst nach dem Film (`doneOf`, `seen`). Eigene Schläge starten sofort, die Server-Antwort hängt sich an (`gotShot`).
- Uhr: `clockMs()`, online aus der schnellsten Nachricht (`syncClock`), lokal aus `L.t0`, steht bei Menü und Tutorial (`still`, `pausedAt`).
- `world.js`: `LOOKS` (Farben je Welt), `PROPS`/`DECOR` (Deko), `Pile` sammelt alles Stehende in wenige Netze (15 bis 30 Zeichenaufrufe). Zu langsam → weniger Pixel, dann kein Schatten (`watch`).
- `three.min.js` wird erst nach dem Start der Seite geladen.

## Three.js neu bauen
`three@0.170.0` und `esbuild` in einem leeren Ordner, eine Datei `export { … } from "three"` mit den Namen, die `world.js` über `T.` benutzt, dann
esbuild mit bundle, minify, format iife, global-name THREE und target es2020 laufen lassen. Neuer Name in `world.js` = Paket neu bauen.

## Fallen
- `#include <…>` in Shadern braucht eine eigene Zeile.
- Drehsinn in `world.js` muss zu `moverAt` passen (Mühle, Drehbalken), sonst prallt der Ball an Luft ab.
- Mitten auf einer Zellgrenze darf kein Loch liegen (`cup@u,v` in großen Flächen: gerade Zahlen).
- Keine Verlaufs-IDs im Startbild: Es steht zweimal in der Seite (Start und Warteraum), das versteckte gewinnt.
- Playwright: WebGL mit Software-Grafik (use-gl=angle, use-angle=swiftshader), sehr langsam. `waitForFunction` scheitert an der CSP.
