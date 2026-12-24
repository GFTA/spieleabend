# Billard (8-Ball und 9-Ball)

2 bis 4 Spieler, `kind` 8/9, Ziel 1/2/3/5, Ziellinie `aid` 0 minimal / 1 kurz / 2 lang. 8-Ball ab 3 Spielern in Teams (Platz 0+2 gegen 1+3), 9-Ball jeder für sich.

## Physik (`public/physics.js`)
- Feste Schritte 1/240 s, Meter und Sekunden, Tisch 2×1, Kugelradius 0,03. Tempo, Rollen (`rx`, `ry`) und Seitendrall (`s`).
- **Beim Rollen nur + − · / und `Math.sqrt`.** Kein sin, pow, hypot: Server und Browser rechnen denselben Film, ein Test wacht darüber.
- `run(balls, shot)` = ganzer Stoß sofort, `create`/`step` = Film, `aim` = Ziellinie, `free`/`nearest` = Platz für die Weiße. Stellschrauben oben (`MU_ROLL` 0.024 …).

## Regeln (`public/game.js`)
- `S.balls[n] = [x, y] | null`, 0 = Weiße. Einzige Zug-Aktion: `shot {dx, dy, p, sx, sy, x?, y?}`.
- `judge()` bewertet ohne zu ändern: Foul, Sieg, Niederlage, Kugel zurück, Farbe, nochmal. `targets()` = erlaubte erste Kugeln.
- `S.hand`: null, `break` (hinter der Kopflinie) oder `any` (nach Foul). `S.rot` = Reihenfolge im Team. `S.busy` = Film läuft noch.

## Client (`public/app.js`, `public/table.js`)
- Jede Nachricht geht durch `receive()` in die Schlange `news`. Der neue Stand `V` gilt **erst nach dem Film** (`startFilm` → `stepFilm` → `finish`). Eigene Stöße starten sofort, die Server-Antwort hängt sich an.
- `table.js` zeichnet auf Canvas (Kugeln mit echter Drehung).
- Queue der anderen live: Nachricht `aim` (`handlers.aim`, geprüft mit `checkAim`), nichts wird gespeichert.

## Computer
`SKILL` je Stufe: `sims` durchgerechnete Stöße, `err` Zielfehler, `pow` Kraftfehler. Stärke an „Kugeln pro Aufnahme“ und „6+ am Stück“ messen, nicht an der Trefferquote.

## Fallen
- Kein `Spieleabend.mine()` (Rand blitzte nach jedem Stoß).
- Spielerleiste zeigt nur die übrigen Kugeln (`.mbs`), groß auf dunkler Leiste.
- Ziellinie „Minimal“ = nur ein kleiner Strich vor der Weißen, er verrät nicht, was getroffen wird. „Kurz“ = Linie bis zum Ball und nur ein winziger Stummel für dessen Richtung.
