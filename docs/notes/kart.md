# Kart (3D)

1 bis 8 Karts, alle fahren gleichzeitig (`cur` ist immer −1), bis zu 16 Leute (zu zweit im Kart). Einstellungen `crew` (1 allein, 2 zu zweit), `course` (`bau` = selbst gebaut, `cup`, `cup2` bis `cup8` = je vier Strecken aus `Tr.CUPS`, `mix` = vier zufällige, sonst eine Strecke), `cls` 1–3 und 4 = Spiegel, `laps`, `items` 0/1, `level` Computer (0 = zufällig).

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
- **Grundriss finden:** Entwurf mit gewünschten Kurven, dann zufällig Winkel, Radien und Längen variieren lassen (Kosten: freie Längen 28–75, Gesamtlänge, Abstand zwischen Bahnteilen, kleiner Rahmen). So entstanden alle Strecken. Ansehen mit `test/plan.js`. Freie Längen fallen je Entwurf anders aus: Alles, was an einem Stück hängt (`at: ["id", 40]`), muss danach noch auf dem Stück liegen.
- Kreuzungen brauchen gut 9 Einheiten Höhe Abstand. Kurven nicht enger als Radius 28 (Drift schafft 17, ohne Drift gut 24).
- Jede Strecke hat drei Abkürzungen (`ways`), ein Test verlangt sie. `tag: "cut"` mit `jump` (gerade weiter, wo die Straße einen Bogen macht, über eine Lücke von so vielen Einheiten) und mit `over` (an einem S, per Rampe über die eigene Straße; wer zu langsam ist, landet auf ihr). Dazu `arc` = parallel zur Hauptstraße, weiter innen; über Matsch (`dirt`, 60 % Tempo) nur mit Turbo gut. `side`/`hump` für die Schiene.
- Ein `cut` übernimmt am Anfang und Ende Höhe und Neigung der Straße und hat eine breite Mündung (6,5), sonst findet `T.other` die Abzweigung nicht. Turbofeld, Münzen, Pfeile und Tor kommen von selbst. Ziel: 1 bis 3 s Gewinn. Fällt man in die Lücke, geht es an der Abzweigung weiter (`rescue`).
- Die Bande öffnet sich von selbst, wo ein anderes Band liegt (`T.other`). `change` gibt dasselbe Objekt Q zurück: nie mit `!==` vergleichen, ob gewechselt wurde.
- Eine Runde soll in Klasse 2 etwa 46 bis 68 s dauern (Test).
- `fast` macht eine Strecke schneller (`Rc.speedOf`); Sprünge bleiben gleich weit, also `JUMP` immer etwa 27. Schnelle Strecken: `w` 10, Radien ab 50.
- Auf der Straße: `pads`, `jumps` (werfen hoch, etwa 36 weit), `belts` (`v` vor/zurück, `side` quer), `winds`, `rings` (Schub, meist über `jumps` bei +12 bis +16, h 5, oder im Gleitflug). Bewegliches: `go` (so weit zur Seite, auf Schienen), `bob` (Ringe auf und ab), `flap` (Schanze klappt hoch), `every`, `off` bei `ramps`, `pads`, `jumps`, `boxes`, `rings`; wo es gerade ist, sagen `T.sway`, `T.bob`, `T.flap` aus der Rennuhr. `T` ist für alle Rennen dasselbe Objekt, nie darin etwas verschieben. Vor einer Abzweigung oder engen Kurve 35 Einheiten keine Schanze. Gefahren (`hazardAt`): `spin` (Drehbalken, `arm`), `cross` mit `hop` (so viele Sprünge, darunter durchfahren geht), `n`/`gap`/`lag` = mehrere hintereinander, `cross`, `roll`, `stomp`, `swing`, `jet` (mit `lift` wirft er hoch), `gate` (Sperre über die halbe Straße, wechselt), `pass` (quert einmal), `slide` (Lawine von hinten, `h[5]` = ihre Seite). Wie weit ein Hindernis trifft, steht nur in `HULL` (`race.js`), etwas kleiner als das Bild. Wie es dasteht, macht `pose` in `models.js` (x im Modell zeigt nach links, `d` nach rechts; genau das war bei Hammer und Pendel vertauscht). `node test/shapes.js` misst die gezeichneten Formen, ein Test vergleicht sie mit `HULL`, ein anderer prüft, dass immer ein Weg frei bleibt.
- Kanone: `CANNON(len, …)` ist eine Lücke mit `R.gun`. `cannon` in `race.js` fährt das Kart auf `T.arc` hinüber (niemand lenkt), auch bei fremden Karts rechnet `set` die Höhe aus demselben Bogen. Münzen mit `gun: true` liegen auf der Flugbahn. Davor gut 18 gerade Einheiten, dort steht das Rohr.
- Drehscheiben `discs` (`rad`, `w` = Drehung nach rechts), Aussehen über `st.disc` (`plate`, `record`, `cookie`, `gear`). `grav` in der Strecke macht alles in der Luft langsamer (Riff).
- Spiegelklasse: Das Rennen bleibt gleich, nur der Browser dreht Bild und Karte (CSS), Lenken, Namensschilder, Lawinenpfeil und Links/Rechts im Ton um. Server und Physik wissen nichts davon.
- Neue Strecke: Entwurf in `tracks.js`, Winkel zusammen ±360, freie Längen 45–110; Farben für den Knopf `c`, ein Pokal in `CUPS`, ein Musikstück samt `-last` (`tools/sounds.js`), eine Umgebung (`LAND` in `sound.js`), eine Landschaft.
- Flug über Lücken: `R.air` erlaubt nur so viel Abstand zur Mitte, dass man die Landung trifft, dazu eine Mindesthöhe über der Fluglinie. Test: „whoever takes off also lands“.
- Sprung: `rise` 0,34, 24–28 breit, davor ein Turbofeld. In der Luft skaliert alles mit dem Tempo der Klasse, die Weite ist in jeder gleich.

- Ohne Bande: `edge: "oo"`, dazu `bare: true` für auch offene Loopings (Sternenstraße; die Regenbogenbrücke im Wolkenschloss ist ein offenes Stück). Über Lücken hält auch dort eine unsichtbare Grenze über der Landung. `walls` wechselt am offenen Rand auf eine Abzweigung, sonst fiele man neben ihr herunter.

## Selbst gebaute Strecken (`builder.js`, Einstellung `course: "bau"`)
- Ablauf: In der Garage bekommt jeder Mensch drei Karten (`Bd.deal`, eine davon immer `gott`), legt zwei verdeckt (`act` `parts`, nur aus `p.hand`). `openRace` ruft `build`, daraus wird `S.plan`. Unter `Bd.MIN` Teilen wird aufgefüllt. Viele Teile machen eine lange Runde, dann sinkt `S.laps` (`S.wish` = eingestellt).
- `plan` sucht nur auf dem Server (oder im Einzelspieler): Start mit lauter gleichen Kurven zu einer Seite (immer geschlossen, nie gekreuzt), dann Kurven und Reihenfolge verändern, Kosten für zu enge Stellen. Etwa 40 ms. Heraus kommen wenige ganze Zahlen; `def` macht daraus in jedem Browser dieselbe Strecke. Den Plan schickt `view().plan`, `Bd.use(id, plan)` macht ihn bekannt (`Tr.add`, nur die letzten 12 bleiben).
- Die Kennung ist `bau-…`: Namen immer über `G.nameOf(id)`, Musik und Klang über `songOf(id)` (`def.like` = Strecke, deren Land es ist).
- Neues Teil: Eintrag in `PARTS` (gerade hinein, gerade hinaus, Kurven zusammen 0 oder 360, Höhe ab 0 und am Ende wieder 0), Symbol in `ICON` (`app.js`). `haz(art, …)` nimmt das Aussehen aus dem Land. Test: `test/builder.test.js` lässt jedes Teil von Computern fahren.
- `def` gibt jedem Stück seine Endhöhe. Fehlt sie, beginnt ein Anstieg schon Teile vorher und die Spirale stößt an sich selbst.
- Landschaften fragen nach Orten, die es auf gebauten Strecken nicht gibt (`sOf(["flug", 60])`): dann liefert `sOf` die Mitte eines ruhigen Verbindungsstücks. Geprüft wurde im Browser, ob Deko im Fahrraum liegt: jedes Dreieck der Modelle abtasten (nur Eckpunkte reichen nicht, große Möbel fallen durch), `T.other` für jeden Punkt.
- Ganze Drehungen (Schraube 360, Korkenzieher 1080) bleiben stehen (`turns` in `def`), sonst wickelt das nächste geneigte Teil sie auf wenigen Metern zurück.

## Katastrophen (`tracks2.js`, `chaos.js`)
- Zwei Akte je Rennen: `R.actT[1]`, `[2]` = Rennuhr, ab wann. `auth` setzt sie, wenn der Führende ein und zwei Drittel gefahren ist (3 s Vorwarnung), Ereignis `act` in `NET`, für Nachzügler in `full.a`. `boom` meldet jeder Browser sich selbst.
- Was zu einem Akt gehört, trägt `act: 1|2`: `brk` an einem Stück (Straße bricht weg), `jumps` (Platte davor), `hazards`, `zones` (`lava` trifft, `goo`/`milk`/`water` bremsen, `ice` rutscht; immer nur eine Straßenseite), `ways` (Felsen davor bis dahin).
- `T` ändert sich nie: Boden immer über `frame(…)` und `solid(i)` in `race.js` fragen, nicht über `T.frame` und `M.ground`.
- Tests und Hilfen, die alles in Aktion sehen wollen, setzen `R.actT = [0, 0, 0]`.
- Neue Strecke: Eintrag in `LIST` (Land, Teile aus `Bd.EXTRA`/`PARTS`, Texte der Akte), dann `node test/find.js <id>` sucht den Grundriss und schreibt ihn hinein.

## Zu zweit im Kart (`crew: 2`, `S.crews`, `R.duo`)
- Die Engine zählt Personen (`S.players`, das braucht der Raum-Server), Rennen und Punkte zählen Karts: `units(S)` = `S.crews` oder die Spieler. `crews[c]` = `{ d, g }` (Nummer der Person oder −1 = Computer). Mehr als acht Leute fahren immer zu zweit.
- Aktionen: `sit` (freier Platz oder einer mit Computer), `swap` (mit einem Menschen erst, wenn beide wollen, 8 s).
- In `app.js` macht `karts(view)` daraus Karts: `V.players` = Karts, `V.me` = mein Kart, `V.seat`, `V.pi` = ich, `V.raw` = Antwort der Engine. `RoomUI` und `data-seat` wollen immer Personen (`V.raw`, `seatAttr`).
- Wer rechnet: Der Fahrer fährt in seinem Browser. Werfen, Abwehr, Lehnen gehen als `x` (`use`, `swat`, `gun`, `turn`) an `auth`. Zustand des Hecks hängt an der Kart-Zeile (`packGun`, ab Stelle 12).
- Dauerwirkungen auf andere immer über `R.fx(k, name, von, böse)`: wirkt dort, wo das Kart gefahren wird. `guard` = Abwehr und Schirm, sitzt in `hurt` und `fx`.
- Neues Item: `ITEMS` (Gewichte 0), `DUO` (Gewichte), `fire`/`struck` in `race.js`, Modell in `models.js`, `thinkGun` für den Computer. `duo.test.js` verlangt, dass jedes benutzt wird.
- Tutorial (`tour.js`): zwei Rundgänge, `duo()` wählt nach der Besatzung. Der hintere legt Schneebälle, Angreifer und Doppelherz selbst bereit (`hand`, `snowballs`), Fortschritt über `data-aim`, `-shot`, `-parry`, `-heart` am `#game`.
- Nach einem Tausch übernimmt `reseat` das Kart im Browser des neuen Fahrers.

## Marke der Streckendateien
- Nach Änderungen an `track.js`, `tracks.js`, `tracks2.js`, `builder.js`, `race.js`: `node test/stamp.js`. Ändert `TRACKS` in `game.js` und damit die Version, sonst merkt ein offener Tab nichts und baut eine andere Strecke als der Server.

## Fahren (`race.js`)
- Gleiten: `up` 1 steigt (langsamer), −1 Sturzflug (schneller), zwischen 0,7 und einer Decke, die zur Landung hin sinkt (`R.rest`). Tasten: ↑ zählt in der Luft erst, wenn sie neu gedrückt wird (`climb`), sonst stiege jeder, der Gas hält.
- Lenken ist eine Krümmung, kein Winkeltempo. Drift: `bend(k)` = `DK` (von selbst, Radius 48, etwa wie die Straßen, Mitte 43), Einlenken bis `+DI` (Radius 17), Gegenlenken bis `−DO` (Radius 110). Beim Start zählt die noch gehaltene Lenktaste nicht (`steer` = 0) und wächst dann mit `TIGHT`; vorher sprang der Drift sofort auf Radius 17 und man musste gegenlenken (2026-12-29). Stufen `STAGE` (0,85 / 1,9 / 3,1 s), Turbo `TURBO`. Im Looping lenkt die Bahn mit.
- Sturz: `fall` → `rescue` 2,5 s; vor einem Sprung wird man dahinter abgesetzt, im Gleitflug wieder in die Luft.
- Computer: `think` zielt auf einen Punkt der Ideallinie (`line`), hält den Drift bis zum Kurvenende, weicht aus, nimmt manchmal die Abkürzung (über Sand nur mit Chili). `SKILL.v` = Anteil der Spitze, `band` = Gummiband um den besten Menschen (`R.pace`).

## Items, die anders sind
- Honig bleibt liegen (18 s) und wird nicht aufgebraucht; wer durchfährt, merkt es selbst (`honey`), der Server räumt nur auf. Bumerang: ab `life` 7,95 kommt er zurück, trifft den Werfer nie. Hupe räumt Geschosse, Fallen und Karts in der Nähe weg, entschieden wird bei `auth`. Gespenst (`ghost`, Bit 19 in `pack`) ist unangreifbar und stiehlt (`steal`).

## Fahrer
- Am Steuer sitzt immer der Avatar aus dem Profil: `view.players[i].fig` (ein Zeichen aus `shared/avatars.js`). Computer leihen sich jede Runde einen anderen, keiner doppelt. Übernimmt ein Computer, bleibt die Figur. Gewählt wird nur das Kart.
- `figures.js`: ein Kopf je Avatar, Schlüssel `"Gruppe/Name"`. Neue Pixel- und Neon-Avatare entstehen von selbst aus ihrem SVG, alle anderen brauchen hier einen Eintrag, sonst fährt ein Schild.

## Bild (`world.js`, `scenery.js`, `surface.js`, `post.js`, `models.js`)
- **Stil: schlicht in der Fläche, reich in der Form.** Fotoartige Oberflächen (Risse, Körnung, Blattkarten, schwarze Schatten) wirkten neben den Spielzeugfiguren unheimlich und sind raus. Neues also mit glatten Farben und großen weichen Formen bauen, Details als Geometrie oder Aufdruck.
- Eigene Entwürfe statt Nintendo-Figuren und -Items, das Repo ist öffentlich. So lassen.
- Ablauf: Szene in ein HDR-Bild (`post.js`) → Schatten in Ecken, Leuchten, Sonnenstrahlen, Tempo-Unschärfe, Farben. Eigene Shader schreiben Licht und enden mit `OUT`; Farben vom Bildschirm mit `lin()` umrechnen.
- Stufen `Q[0..3]`: 0 PC, 1 Handy, 3 ohne Nachbearbeitung. `watch` geht stufenweise runter und erst ganz zurück, wenn auch Stufe 3 nichts bringt (Stromsparmodus zeigt nur 30 Bilder). Gemerkt unter `kart.gfx2`.
- `surface.js`: ruhige gemalte Flächen (`TEX`), einmal von der Grafikkarte gerechnet, `NORM` 0 = ganz glatt. Daraus Straße, Gelände (3 Schichten, `cover`), Gras. Der Himmel wird je Strecke einmal gemalt (`sky`, in 24 Stücken; `clouds` = Haufen aus Kugeln), daraus kommen Umgebungslicht und Spiegelungen. Sterne stehen in `live`, sonst werden sie am Handy klobig.
- Alles aus `Net` trägt `surf` (Metall, Rauheit, Leuchten): vor dem Hinzufügen `.as("metal")` usw. Leuchten über etwa 1 strahlt, über 2 blendet.
- Landschaften: Klassik in `scenery.js`, die übrigen in `lands.js` bis `lands4.js` als `KartLands[thema](kit)`; der Baukasten (`kit`) steht am Ende von `scenery.js`. Haken: `mats` (eigener Belag), `land` (eigener Boden, Gitter der Retrowelle), `blocks` (Klötzchen-Gelände), `spring` (Aussehen der Sprungfelder), `water(L, höhe, farben)`. Hindernisse der neuen Strecken: `dangers.js`, Bewegung in `userData.act`, Gesicht zum Fahrer heißt `rotation.y = PI`.
- `L.keep` gilt auch für Häuser: Kamerafahrt vor dem Start nicht zubauen.
- Was die Straße überspannt (Bögen, Hallen, Tore), lässt Stellen mit `L.side[i]` aus, sonst steht ein Bein auf der Abkürzung. Großes sucht sich mit `L.spot(x, z, r)` Platz, der Vulkan mit `L.away`.
- `scenery.js` je Thema: Farben, `sky` (GLSL-Text), `layers`, `base` (Land; `d` zur Straße am Boden, `da` zur nächsten Straße überhaupt, bis 190), `cover`, `shoulder`, `wall`, `grass`, `build`. Gelände ist nur Bild, gefahren wird nur auf den Bändern.
- Pflanzen sind volle Formen: `tufts` (Kronen, Büsche), `frond` (Palme, schwingt über `L.leaf`), `tier` (Tanne). Hell und dunkel der Form steht in `g.userData.tone`. Weit weg gröbere Fassungen (`FAR`, `TIER[1]`).
- An der Strecke: `tyreWalls`, `boards`, `garlands`, `flower`. `L.keep` hält den Kameraflug vor dem Start frei.
- Karts: Streifen, Punkte und Stern-Emblem malt der Lack-Shader (`paint`), das Muster ist die dritte Zahl von `surf` am Rumpf (−1 Flitzer, −2 Brummer, −3 Floh, −4 Pfeil, −5 Kugel, −6 Stampfer). Felgenfarbe `rim`.
- `soft` legt weiches Licht und eine helle Kante auf alles aus `surfed`; Schattenstärke `sun.shadow.intensity`.
- Was unter oder auf einer Straße liegt (Balken in `posts`, Lichtkreise in `pools`), gehört in ihre Ebene, sonst sticht es in geneigten Kurven durch.
- `life.js` = Leben neben der Straße, für jedes Thema eine Zeile in `WORLD` (`put`, `fly`, `walk`, `fans`). Nur Bild, jeder Browser für sich, kostet 0,1 bis 0,2 ms je Bild. Neues Thema braucht dort einen Eintrag (Test).
- Stehendes in `L.solid` / `L.light` (`Pile`, Kacheln von 90), fertige Streifen mit `.net(x, z, geo)`.
- Gemessen: PC 1,1–2,4 Mio. Dreiecke mit Schatten und 100–270 Aufrufe, Handy 0,5–1 Mio. Rechenzeit fürs Laden 0,3–0,5 s, dazu das Übersetzen der Shader (`world.busy`, so lange steht allein die Uhr).
- `warm()` übersetzt auch Unsichtbares und fürs richtige Ziel (Nachbearbeitung oder Bildschirm), sonst ruckelt die erste Benutzung. Shaderfehler meldet three nur mit der Option `tex` (kostet Zeit).
- Texturen je Thema brauchen `st.id` im Schlüssel (`paint`), sonst erbt die nächste Strecke die Farben.
- Kamera `chase`, `orbit` (nach dem Ziel), `tour` (vor dem Start); Karts direkt vor der Kamera werden ausgeblendet. `studio()` = Garage, Podest, kleine Bilder für Knöpfe.

## Ton (`sound.js`, `tools/sounds.js`, `public/sound/`)
- Nur Aufnahmen und fertige Musik, alles CC0, Quellen in `public/sound/CREDITS.txt`. Artur will keine errechneten Töne („KI Sounds“); ein Test verbietet Oszillatoren.
- `tools/sounds.js <Ordner mit den Aufnahmen> <ffmpeg> [fx|amb|mus|len]` schneidet und mischt alles und schreibt die Version `FILES` in `sound.js`. Die Rohaufnahmen liegen nicht im Repo (Nummern und Namen in den Credits).
- `fx.mp3` + `fx.json`: alle kurzen Töne und Schleifen hintereinander. Der Klick bei 0,1 s misst, wie weit ein Decoder verschoben ist (`shift`); Schleifen stehen länger in der Datei, als sie sind.
- Musik und Umgebung: Die Datei hängt ihren Anfang noch einmal an, wiederholt wird ab 0,15 s (`HEAD`), Längen auf die Probe genau in `music.json`. Darum ist die Verzögerung am Dateianfang egal.
- Der Browser behält die Dateien selbst (Cache `kart-sound`), der Server verbietet es für unbekannte Endungen. Ist der Ton aus, wird nichts geladen. Im Speicher bleibt nur, was als Nächstes kommt (`keep`), entpackt mit 32 kHz.
- Motor: drei Aufnahmen eines Quads (25, 36, 63 Zündungen/s) überblendet (`mixE`), dazu die zwei nächsten Gegner mit Richtung und Tonhöhe beim Vorbeifahren. `hold` = Dauerton je Stimme, `around` hört Hindernisse ab (`LOOK`, `ROLL`, `HUM`, `GO`), `FAR` = ab und zu etwas in der Ferne.
- Strecken ohne eigenes Stück für die letzte Runde (`SONG` in `tools/sounds.js`) spielen dasselbe schneller.
- Ablauf: `music.intro` (Fanfare endet genau an der Ampel) → `race` → `soon` lädt vor → `last` (Fanfare, schnellere Fassung) → `finish` nach Platz → `garage`.
- Der Lautstärkeregler (`out`) sitzt hinter dem Begrenzer. Davor holte der wieder auf, was man leiser stellte.
- Pegel `LEVEL`, gemessen im laufenden Rennen: Musik −23, Motor −25, Effekte −22, Umgebung −30 LUFS, zusammen etwa −18.

## Oberfläche (`app.js`)
- `V.stage`: `garage`, `race`, `pause`, `end`. `onRace` zeigt jedes Ereignis aus `race.out`.
- Vibration: `knock` für Ereignisse, `hum` alle 120 ms für Dauerndes (`tremble` 0..1 als Puls-Pause-Muster), dasselbe an Gamepads mit Motor. iPhone-Browser können nicht vibrieren.
- Merker am `#game` (`data-go, data-m, data-turbo, data-item, data-used`) nur fürs Tutorial.
- Handy: Gas von selbst, Lenkhilfe an. Beides im Menü abschaltbar.

## three.js neu bauen
`three@0.170.0` und `esbuild` in einem leeren Ordner, eine Datei `export { … } from "three"` mit den Namen, die die Bild-Dateien über `T.` benutzen (fehlt einer, heißt es „T.X is not a constructor“), dann esbuild mit bundle, minify, format iife, global-name THREE, target es2020.

## Testen
- Playwright mit Software-Grafik (use-gl=angle, use-angle=swiftshader) schafft nur wenige Bilder je Sekunde: Zeiten dort sagen nichts über echte Geräte, nach vielen Bildern staut sich die Grafik (Laden wirkt dann 15 s lang).
- `KartWorld(canvas, { tex: 512, sky: 1024 })` macht Bilder zum Ansehen schneller und zeigt Shaderfehler. Nicht mehrere Browser zugleich, sonst bricht einer ab.
- Für Bilder vom Ende: Karts mit `race.put(k, 0, s, d, 0)` kurz vor die Linie setzen **und** `k.prog` passend, sonst hält `prog` das für einen Sprung und holt sie zurück.
