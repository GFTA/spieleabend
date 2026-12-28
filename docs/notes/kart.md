# Kart (3D)

1 bis 8 Karts, alle fahren gleichzeitig (`cur` ist immer −1). Einstellungen `course` (`cup` = alle vier Strecken oder eine), `cls` 1–3, `laps`, `items` 0/1, `level` Computer (0 = zufällig).

## Wer rechnet was
- Jedes Kart mit `own` wird hier gefahren (`drive`), alle anderen nur gezeigt (`read`, `coast`). Allein: alles im Browser (`S.solo`). Online: mein Kart in meinem Browser, Computer auf dem Server.
- `auth` (Server oder Einzelspieler) entscheidet Items und Treffer. Ein Browser fragt nur: `R.ask("box" | "drop" | "pop")`, `x`/`use`; Bananen und Hindernisse spürt das eigene Kart sofort selbst.
- Nachrichten am normalen Zustand vorbei: `k` (mein Kart, 20/s), `x` (berührt, benutzt), `hi` → `full` (alles), `s` (Stand für alle, etwa 22/s, `n` = Ereignisse aus `Rc.NET`). `heard` prüft Form und Weg (`room` = was ein Kart seit der letzten Nachricht fahren kann), `asked` die Nähe (14 Einheiten).
- Der Server braucht keine eigene Schleife: Im Rennen liefert `nextDeadline` 12, `Game.tick` rechnet bis jetzt und `server.js` hängt `report` daran (`Object.create(Base, { tick })`, damit Prüfer `Game.act` weiter ersetzen können). `botPlan` ist nur der Haken, der den Raum zum Zustand verrät.
- `RATE_PER_S` setzt `server.js` auf 40, die gemeinsame Grenze ist für Kartenspiele.
- Das Rennen (`live`, WeakMap) steht nicht in `S`: Nach Neustart oder Fortsetzen beginnt es wieder an der Ampel. `W.hand` = der Browser macht die Schritte selbst (sonst rechnet `tick`).
- Nach dem Öffnen oder Neuladen fragt der Browser mit `hi`; erst wenn `full` da ist (`race.told`), meldet er sein Kart. Sonst meldet er die Startlinie und verliert den Fortschritt.
- Uhr: `heardClock` nimmt die schnellste Nachricht. Andere Karts werden bis jetzt weitergerollt (`read` mit Alter), Fehler schmelzen weg (`es, ed, eh, ea`). Der Servertest misst das mit 25/40 ms: unter 1,5 Einheiten.

## Strecke (`track.js`, `tracks.js`)
- Ein Band aus Stützpunkten im Abstand von etwa 1: Ort, `t`, `r`, `u`, `hw` (halbe Straße), `sh` (Rand), Bande links/rechts, Belag. Koordinaten s (entlang), d (quer, + = rechts), h (darüber). Dadurch gehen Looping, Steilwand und Schraube ohne Sonderfälle; `sticky` = Schwerkraft zur Straße.
- Bauteile: `S, C, LOOP, JUMP, GLIDE`. Winkel zusammen ±360, genau zwei Geraden `"free"`: Ihre Länge schließt die Strecke. `y` am Ende eines Stücks, `roll` kippt (360 = Schraube).
- **Grundriss finden:** Entwurf mit gewünschten Kurven, dann zufällig Winkel, Radien und Längen variieren lassen (Kosten: freie Längen 28–75, Gesamtlänge, Abstand zwischen Bahnteilen, kleiner Rahmen). So entstanden alle vier. Ansehen mit `test/plan.js`.
- Kreuzungen brauchen gut 9 Einheiten Höhe Abstand. Kurven nicht enger als Radius 28 (Drift schafft 17, ohne Drift gut 24).
- Abkürzungen `ways`: `arc` = parallel zur Hauptstraße, weiter innen (glatt); `side`/`hump` für die Schiene. Die Bande öffnet sich von selbst, wo ein anderes Band liegt (`T.other`). `change` gibt dasselbe Objekt Q zurück: nie mit `!==` vergleichen, ob gewechselt wurde.
- Sprung: `rise` 0,34, 24–28 breit, davor ein Turbofeld. In der Luft skaliert alles mit dem Tempo der Klasse, die Weite ist in jeder gleich.

## Fahren (`race.js`)
- Lenken ist eine Krümmung, kein Winkeltempo. Drift: `DK ± DS`, Stufen `STAGE` (0,85 / 1,9 / 3,1 s), Turbo `TURBO`. Im Looping lenkt die Bahn mit.
- Sturz: `fall` → `rescue` 2,5 s; vor einem Sprung wird man dahinter abgesetzt, im Gleitflug wieder in die Luft.
- Computer: `think` zielt auf einen Punkt der Ideallinie (`line`), hält den Drift bis zum Kurvenende, weicht aus, nimmt manchmal die Abkürzung (über Sand nur mit Chili). `SKILL.v` = Anteil der Spitze, `band` = Gummiband um den besten Menschen (`R.pace`).
- Gemessen (Klasse 2, Runde): Leicht 40–50 s, Normal 36–45 s, Profi 35–43 s; ein simulierter Mensch mit Tastatur ohne Drift 38–50 s.

## Bild (`world.js`, `scenery.js`, `models.js`)
- Eigene Entwürfe statt Nintendo-Figuren und -Items, das Repo ist öffentlich. So lassen.
- `scenery.js` je Thema: Farben, Himmel, `base` (Land), `tint`, `wall`, `build`. Gelände ist nur Bild, gefahren wird nur auf den Bändern.
- Stehendes in `L.solid` / `L.light` (`Pile`, Kacheln von 90), fertige Streifen mit `.net(x, z, geo)`. Handy: `detail` 0,6, keine Schattenkarte, kürzere Sicht. `watch` stellt gröber und nimmt es zurück, wenn es nichts bringt (Stromsparmodus zeigt nur 30 Bilder).
- Gemessen: Handy im Mittel 70 Aufrufe und 80–115 Tausend Dreiecke, PC mit Schatten 100 und 200–280 Tausend; eine Strecke lädt mit vierfach gebremster CPU in unter 1 s.
- Texturen je Thema brauchen `st.id` im Schlüssel (`paint`), sonst erbt die nächste Strecke die Farben.
- `warm()` übersetzt auch Unsichtbares (Gleiter, Blase, Stern), sonst ruckelt die erste Benutzung.
- Kamera `chase`, `orbit` (nach dem Ziel), `tour` (vor dem Start); Karts direkt vor der Kamera werden ausgeblendet. `studio()` = Garage, Podest, kleine Bilder für Knöpfe.

## Oberfläche (`app.js`)
- `V.stage`: `garage`, `race`, `pause`, `end`. `onRace` zeigt jedes Ereignis aus `race.out`.
- Merker am `#game` (`data-go, data-m, data-turbo, data-item, data-used`) nur fürs Tutorial.
- Handy: Gas von selbst, Lenkhilfe an. Beides im Menü abschaltbar.

## three.js neu bauen
`three@0.170.0` und `esbuild` in einem leeren Ordner, eine Datei `export { … } from "three"` mit den Namen, die die drei Bild-Dateien über `T.` benutzen, dann esbuild mit bundle, minify, format iife, global-name THREE, target es2020.

## Testen
- Playwright mit Software-Grafik (use-gl=angle, use-angle=swiftshader) schafft nur wenige Bilder je Sekunde: Zeiten dort sagen nichts über echte Geräte, nach vielen Bildern staut sich die Grafik (Laden wirkt dann 15 s lang).
- Für Bilder vom Ende: Karts mit `race.put(k, 0, s, d, 0)` kurz vor die Linie setzen **und** `k.prog` passend, sonst hält `prog` das für einen Sprung und holt sie zurück.
