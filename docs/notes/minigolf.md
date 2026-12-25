# Minigolf (3D)

1 bis 8 Spieler, alle schlagen gleichzeitig (`cur` ist immer −1). Welt `course` (`mix` oder eine von zwölf), `holes` 3/6/9/18, `limit` Sekunden pro Bahn (0 = ohne), `kind` 0 gebaut / 1 gewürfelt, `level` Computer.

## Bahnen (`public/course.js`, `public/holes.js`)
- Eine Bahn ist eine Textzeile aus Bausteinen (`T S U L S:mill C`, Liste oben in `course.js`), eine Schildkröte läuft sie ab. `compile` → Zellen 2×2, Wände, Schienen, Hindernisse, Raster `grid` für die Physik (mit Cache). `ok`/`why`: kreuzt sich, Loch auf einer Fuge, unbekannter Baustein.
- `~` hinter einem Baustein = keine Bande (`~l`, `~r`, `~e` nur dort): farbiger Streifen, der Ball fällt herunter oder auf eine tiefere Nachbarbahn (`T S~r R~ P0.5 R S C`). `Q-` = gespiegelter Looping, zwei hintereinander gehen geradeaus.
- Höhe: `U1.4x2`/`D1.4x3` (lange Rampe, Rutsche), `Lb0.7`/`Rb` (Steilkurve), `K3^0.9` (Rinne), `J1^0.6-1.4` (Sprung nach unten), Schnecke `T U1 R S~r R D1~r R R C` (über die offene Innenkante direkt zum Loch).
- **Faire Welten (`FAIR` in `holes.js`, zuerst die Mühlenwiese, Artur 2026-12-25):** keine Mäuler (`in`), Katapulte, Trampoline, Keile, Röhren, Zielwände. Hole-in-one nur mit gekonntem Schlag. Aber auch **nicht gerade und nicht simpel**: „Schlagbahnen mit Bäumen dazwischen sind langweilig“, es soll dynamisch und wie echtes Minigolf sein. Jede Bahn braucht mindestens zwei davon: Ecken mit 45°, schräger Lauf, zwei Wege, bewegter Boden, bewegtes Hindernis, Falle, Höhe. Vorbilder: Bilder aller GWYF-Bahnen im Steam-Guide 1194175528, Text je Bahn in 2281792093 (bei 429 später noch einmal), dazu die klassischen Bahnen (Blitz, Labyrinth, Looping, Brücke, Vulkan).
- Bausteine dafür: `Rk`/`Lk` Ecke mit Gummibande (wirft mit 0,96 im rechten Winkel zurück, Feld `spring` an der Wand; `e` ist dort die Kantennummer!), `Zr2`/`Zl2` schräge Bahn, `A5x5k`/`A7x7kk`/`E5x5k` Achteck, Gabelung ` | @2r S Lk …` hinter dem Loch (läuft, bis sie auf eine Bahn trifft; `L.forks`, `piece.next`, `L.end`), `:belt@u,v,drehung,tempo,halbbreite,halblänge` (Breite quer zur Laufrichtung), `:disc@u,v,radius,tempo`, `:pit@u,v,nr,radius` mit `:out@…,nr` (Farbe = Nummer), `:fence@u,v,halbbreite,schlitz bei,schlitzbreite` (hohe Wand mit Schlitz), `:pegs`, `:skull@u,v,links,rechts,mund,halbbreite` (Kopf quer über die Bahn, davor `J0^0.6w3` als Rampe; Aussehen je Welt in `HEAD`, bisher nur `wiese`).
- Messziele in `test/ace.js`: `hand` 5 bis 90 % (ruhige Hand, die den Schlag kennt), `good` möglichst unter 50 %, `casual` (einfach drauf) unter 4 %. Ist die beste Lösung ein Schlag nach hinten mit vielen Banden, stimmt etwas mit der Physik nicht.
- `BUILT` ist je Welt nach gemessener Schwierigkeit sortiert (linear schwerer, Arturs Wunsch), neue Bahnen messen und einsortieren. Röhren nur als Ausnahme.
- Abkürzungen: `:pipe@u,v` (goldene Röhre bis vors Loch, in Kurven `±0.3,0.1`), `:hop@u,v,drehung` (Schanze über die Bande). Der Computer nimmt sie nur manchmal (`trick`).
- Springen: `J2^0.8+0.5` (Lücke, Steilheit, Höhe), `:hop…:wall…` (Konstante `OVER` in `holes.js`; vor dem Hindernis schiebt der Boden zurück, `back`), `:pad@0,0.3,4.6,0.88,0.6 P-0.7` (Trampolin direkt vor die Stufe, sonst bleibt der Ball dahinter gefangen), `:tnt`. Aussehen der Hindernisse je Welt: `overs`, Dinge in der Lücke: `lanes`.
- Strömung: `:wind@u,v,richtung,stärke,halbbreite,halblänge,takt` (Richtung 0 vor, 1 rechts, 2 zurück, 3 links; wirkt auch in der Luft; Takt 0 = immer, sonst Böen pro Sekunde, der Ball wartet dann auf die nächste). Strudel: `:whirl@u,v,radius,sog`. Um das Loch ist er ein Trichter und macht die Bahn leicht (Radius höchstens 1,2), mit `:pond` in der Mitte ist er eine Falle.
- Hüpfburg: `L.wall` 0,96 statt 0,78, Banden schlucken kaum Tempo.
- Neue Welt: `WORLDS`, `BUILT`, `SPECIAL`, `WORDS` in `holes.js`, dazu `LOOKS`, `DECOR` und `overs` in `world.js`. Eigene Formen für Pfosten, Schieber, Fallgitter und Pendel hängen an `L.theme` (`post`, `mover`), was in der Lücke steht an `lanes`. Dreiecke und Aufrufe mitzählen (Budget unter „Tempo auf dem Handy“).
- Hinter einer Kanone braucht der Raum Sand an der Landestelle (`sand@0,-1.7,1.6,1.1`), Sand schluckt den Aufprall.
- (Gilt noch für die elf alten Welten.) Gebaute Bahnen: `BUILT` = 18 Zeilen je Welt `[Name, Code, Par]`, nach Messung leicht → schwer. Artur (2026-12-25): lang (im Mittel 34 Einheiten, die früheren um 14 waren öde), keine Grundform zweimal in einer Welt, fast jede mit Weg zum Hole-in-one über Deko. `node test/ace.js [welt]` sucht den Weg und misst, wie oft eine Hand trifft. Das Par zählt ohne Geheimwege. `node test/par.js [welt|roll]` misst mit dem Computer. `plan` nimmt bei 18 Bahnen einer Welt alle der Reihe nach, sonst zufällig eine von drei, die zur Schwierigkeit passen. `roll` würfelt neue (wenige ms), meist mit Maul in einer Seitenbande.
- Breit: `S4w3`, `U1.6x3w3`, `J2^0.8w3` (drei Zellen), Raum mit breitem Ausgang `A3x3>L`. Etagen: Eine Bahn darf eine andere kreuzen, wenn sie mindestens `CLEAR` (1,25) höher läuft; solche Zellen haben `over`. `cellAt(x, z, y)` immer mit Höhe fragen, sonst kommt die oberste. In `physics.js` überspringt `below` alles, was zu einer Etage über dem Ball gehört.
- Hole-in-one-Teile: `:in@u,v,richtung,halbe Breite` (Maul, ohne `:out` direkt vors Loch; fünfte Zahl = Gitter im Takt), `:spring@u,v,drehung,hoch,vor` (Katapult, wirft immer gleich, die Zahlen sind vorausgerechnet: Bahn dahinter ändern = neu rechnen), `:board@…` (Zielwand, auch neben der Bahn), `:x_name@u,v,größe,radius,höhe` (feste Deko aus `PROPS`), `:log` (rollt), `:grav` (schwarzes Loch). Aussehen in `sights.js`, je Welt zwei Mäuler (`MOUTH`, `OTHER`).
- `wayLeft(L, x, z)`: Restweg zum Loch, das Ziel des Computers und der Kamera.

## Physik (`public/physics.js`)
- Feste Schritte 1/240 s, Ballradius 0,07, Loch 0,17 (Verhältnis wie echt). **Nur + − · /, `Math.sqrt`, `floor`, `min`, `max`**, Sinus über `C.sinT` (in Umdrehungen). Ein Test wacht darüber.
- Boden = Höhenformel je Zelle (`shape`, Steigung in `SL`), Wände = Stäbe mit runder Oberkante, Loch = fehlender Boden mit Kante. Über dem Loch gilt `CUP_G` (34): Es fängt mittig bis Tempo 8 (vorher 4,7, „zu flach, man fliegt drüber“), danach fällt der Ball sichtbar bis auf den Boden (`S.sunk`).
- Ballgefühl je Welt in `course.js` (`L.g`, `L.roll`, `L.drag`, `L.kick`, `L.bounce`, `L.wall`). Mühlenwiese (`glide`): der Ball verliert pro Sekunde immer etwa denselben **Anteil** seines Tempos (`drag` 0,5) und trudelt sanft aus, `roll` (0,45) bringt ihn nur am Ende zum Liegen, `kick` 1,12 schlägt etwas fester. Verworfen, nicht wiederholen: leichter Ball (Schwerkraft 6,8, Prall 0,55) = „schrecklich, zu bouncy, verzögert“; feste Reibung ohne Widerstand (`roll` 2,1, `drag` 0,07) = „behält lange sein Tempo, dann ist es exponentiell total schnell weg“ (gleichmäßige Bremsung wirkt am Ende wie ein plötzlicher Stopp). Beleg für die Dämpfung: Patchnotes von Golf With Your Friends 0.0.82 bis 0.0.92 („slow roll of death“, „infinite ball roll“), Unity-Minigolf mit Angular Drag 4 und Abschaltschwelle, Launch-Trailer Sekunde 2,9 bis 4,5. Die alten Welten behalten den alten Ball, weil ihre Katapulte darauf vorausgerechnet sind.
- Gefühl: Schwerkraft 8,2 (Weltraum 5,2), `PULL` wie stark Schrägen ziehen, bergab bremst der Boden nur mit einem Teil davon (sonst wird der Ball bergab langsamer), `L.roll` Reibung und `L.drag` (mehr bei Tempo), auf Schrägen lässt sie nur bei fast stehendem Ball nach (sonst läuft er in Mulden endlos), `HOLD` ab welcher Steigung nichts mehr liegen bleibt, `speedOf` Zugkurve. Über dem Loch gilt stärkere Schwerkraft, sonst hüpft der leichte Ball darüber.
- Kriecht ein eingeklemmter Ball länger als 1 s, gilt er als liegend. In Röhre und unterer Hälfte des Loopings schiebt es ihn weiter, wenn er fast steht (sonst hing er bis zu 24 s).
- Looping, Röhre, Kanone, Portal sind Schienen (`rails`, `ride`): dort zählt nur noch die Strecke. Zu langsam im Looping → fällt.
- Hindernisse (`moverAt`) hängen nur am Schritt `k` der Bahnuhr. Liegt der Ball in ihrer Reichweite, wartet der Schlag auf sie (höchstens 7 s).

## Regeln (`public/game.js`)
- `S.stage`: `hole` (läuft) oder `pause` (Schlagtabelle, 9 s oder alle `ready`). Fristen über `nextDeadline`/`tick`.
- `shot {dx, dz, p, k}`: Der Server rechnet sofort alles aus, Event `shot` trägt Start, Schlag, `k`, Dauer, Ergebnis. `p.free` = wann der Ball liegt. `k` darf 0,9 s von der Serveruhr abweichen, sonst nimmt der Server seine eigene.
- `shift(S, ms)` verschiebt alle Zeiten (Pause im Einzelspieler, gespeichertes Spiel).

## Client (`public/app.js`, `public/world.js`, `public/sights.js`, `public/think.js`)
- `V` gilt sofort, der Ball läuft als Film hinterher (`B[i].film`, `advance` rechnet bis zur Bahnuhr). „Fertig“ und Summen zeigt die Leiste erst nach dem Film (`doneOf`, `seen`). Eigene Schläge starten sofort, die Server-Antwort hängt sich an (`gotShot`).
- Uhr: `clockMs()`, online aus der schnellsten Nachricht (`syncClock`), lokal aus `L.t0`, steht bei Menü und Tutorial (`still`, `pausedAt`).
- Bilder: `picT` = eine Zeit pro Bild für alles, der Ball wird zwischen zwei Physikschritten interpoliert (sonst zittert er auf 90/120 Hz). Die Kamera klebt am Ball, nur bei Sprüngen (Portal, anderer Spieler) gleitet sie (`cam.glide`).
- **Maus = Third Person** (Artur, 2026-12-25; am Handy bleibt das Zurückziehen vom Ball): Klick ins Bild fängt die Maus (Pointer Lock), Bewegung dreht die Kamera ohne jedes Gleiten um den Ball, linke Taste halten und nach **vorne** schieben gibt Kraft (`push`, `FULL` Punkte), seitlich dreht es dabei weiter (`movePush`, das Mitwackeln beim Schieben wird abgezogen), loslassen schlägt genau in Blickrichtung. Zurückziehen oder rechte Taste bricht ab, Esc gibt die Maus frei. `busy()`: liegt etwas Anklickbares über dem Bild, lässt `frame` die Maus los und fängt sie danach wieder (`wantLock`). Kann der Browser das nicht (`noLock`), dreht Ziehen neben dem Ball. Nah dran: `homeDist`, `homePitch`.
- Pfeil: mit der Maus klein (`near` in `arrow`), die Punkte verschwinden hinter dem Ball. Am Handy groß wie bisher.
- Der Ball sieht aus wie ein Golfball (Artur, 2026-12-25): weiß mit Dellen (`dimples`, `ballTex`, `ballBump`), Streifen und Punkte in der Farbe des Spielers.
- `roomBehind` in `world.js` zieht die Kamera näher heran, wenn etwas Hohes (Kopf, Bretterwand) zwischen ihr und dem Ball steht.
- `tooLow` in `world.js` hebt die Kamera, damit sie nicht in Schrägen taucht und keine Bande den Ball verdeckt.
- Playwright meldet bei gefangener Maus unsinnige `movementX/Y` (+300, −300): zum Testen `mousemove` mit eigenen Werten auslösen.
- Kamera: gehört dem Spieler. Nach rechts wischen schaut nach rechts (Arturs Wunsch, nicht umdrehen). Nach einem Schlag dreht sie höchstens einmal (`swing`), und nur, wenn der Weg um eine Ecke geht und er sie nicht selbst gedreht hat (`turned`). Beim Ziehen steht sie still (`holdStill`). Zuschauen bleibt bei einem Spieler (`follow`).
- `world.js`: `LOOKS` (Farben je Welt), `PROPS`/`DECOR` (Deko), `Pile` sammelt alles Stehende in wenige Netze. Zu langsam → weniger Pixel, dann kein Schatten (`watch`), siehe „Tempo auf dem Handy“.
- `three.min.js` wird erst nach dem Start der Seite geladen.

## Tempo auf dem Handy
- **Budget je Bild** (`W.tris()`, `W.calls()`, zählen bewegte Schatten mit, Blick vom Abschlag): um 50 000 Dreiecke und 40 Aufrufe, höchstens 90 000 und 90, in der Übersicht höchstens 135 000 und 115 (so viel braucht zurzeit die schwerste Bahn). Nur was im Bild ist, zählt, eine lange Bahn darf also insgesamt mehr haben. Messen mit fester Stufe: `W.quality(0)`.
- **Stehendes** über `Pile.add`, dann passiert alles von selbst: kleine Kugeln, Zylinder und Ringe bekommen weniger Ecken (`LESS`, `form`, nach Größe und mit `far` nach Abstand zur Bahn), `Pile.tiles` zerlegt das Netz in Kacheln, die außerhalb des Bildes wegfallen. Fertige Formen über `put(geos.x, …)` umgehen die Auswahl.
- **Bewegtes** (`part` in Gruppen) kostet pro Teil einen Aufruf und einen zweiten für den Schatten: wenige Teile je Hindernis, Stehendes davon in `solid`.
- **Schatten** (`shadows`): Die Karte des Stehenden (`still`) wird einmal je Bahn gezeichnet, jedes Bild kopiert nur das Stück um die bewegten Dinge herüber und zeichnet diese darüber. Als bewegt gilt jedes Mesh der Welt, das beim Laden `castShadow` hat und keine Kachel ist (`castShadow` darf danach wechseln). Wer Stehendes nach `load` verändert, muss es als eigenes Mesh bauen. `gl.shadowMap.autoUpdate` bleibt aus.
- Große Flächen mit Lambert oder Phong durch `soft(…)` schicken (5 statt 17 Schattenproben, wo keine Kante ist). Was hinter allem liegt (Boden, Wasser, Himmel), hat `renderOrder` 1 und 2 und wird zuletzt gezeichnet. Kein `sin` pro Pixel in Schleifen.
- Shader bleiben über die Bahnen hinweg übersetzt (`keep`), neue Materialien werden beim Laden mit übersetzt (`warm`), sonst ruckelt der erste Schlag.
- `watch`: mittlerer Wert aus je gut 0,6 s. Unter etwa 48 Bildern je Sekunde eine Stufe gröber (`FINENESS`); hilft keine Stufe, liegt es nicht am Zeichnen (Stromsparmodus zeigt nur 30): zurück auf die feinste gleich schnelle. Schafft es den Takt des Bildschirms (`world.screen`) nicht, probiert es eine Stufe gröber, aber nur mit Schatten und nur, wenn es etwas bringt. Fehlversuche wiederholt es immer seltener. Gemerkt in `minigolf.gfx`.
- Im Einzelspieler denkt der Computer in einem Worker (`think.js`, `ponder` in `app.js`). Im Tutorial, in der Einzeldatei und ohne Worker weiter im Hauptthread. Neue Dateien, die `game.js` braucht, dort in `importScripts` eintragen.
- Kein `backdrop-filter` über der Bahn auf dem Handy, in `frame` nichts am DOM messen (`clientHeight` …).

## Three.js neu bauen
`three@0.170.0` und `esbuild` in einem leeren Ordner, eine Datei `export { … } from "three"` mit den Namen, die `world.js` über `T.` benutzt, dann
esbuild mit bundle, minify, format iife, global-name THREE und target es2020 laufen lassen. Neuer Name in `world.js` = Paket neu bauen.

## Langsame Geräte finden
- Fünfmal auf „Bahn 1/9“ tippen: Anzeige mit Bildern/s, Skriptzeit, Stufe, Schatten, Grafikchip und dem, was die Automatik (`watch`) getan hat. Bei Klagen über Ruckeln zuerst ein Bildschirmfoto davon holen.
- Artur will 120 Bilder/s am Handy und bis 240 am PC (2026-12-25): `gap` in `frame` lässt am Handy bis 144, am PC bis 240 zu, hinter Schlagtabelle und Menü etwa 10. Lief es auf einer Stufe schon gut und bricht dann ein (heiß), gilt für einige Minuten der Schonmodus (`world.calm`, 60 bis 80).
- `watch` darf sich nie festlegen: Die erste Fassung kappte Zeiten bei 60 ms, sah darum bei sehr langsamen Geräten keine Verbesserung und blieb für immer auf fein (Android-Handy ab dem 2. Loch, 2026-12-25). Jetzt: Stufen hinunter, Schatten vor Schärfe opfern, sonst zurück und später neu schauen.
- Antwortet der Denk-Thread nicht (Handy war gesperrt), kommt ein neuer, erst nach vier Fehlschlägen denkt der Hauptthread.

## Fallen
- `#include <…>` in Shadern braucht eine eigene Zeile.
- Drehsinn in `world.js` muss zu `moverAt` passen (Mühle, Drehbalken), sonst prallt der Ball an Luft ab.
- Mitten auf einer Zellgrenze darf kein Loch liegen (`cup@u,v` in großen Flächen: gerade Zahlen).
- Keine Verlaufs-IDs im Startbild: Es steht zweimal in der Seite (Start und Warteraum), das versteckte gewinnt.
- Playwright: WebGL mit Software-Grafik (use-gl=angle, use-angle=swiftshader), sehr langsam. `waitForFunction` scheitert an der CSP.
