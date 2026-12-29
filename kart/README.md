# Kart

3D-Kartrennen für den Spieleabend: bis zu 8 Karts online, zu zweit im Kart bis zu 16 Leute, allein gegen Computer oder gegen die Uhr.
Warteraum, Zuschauer, Chat, Avatare und Tisch-Designs kommen aus `../shared/`, siehe [`ARCHITECTURE.md`](../ARCHITECTURE.md).

- **32 Strecken in acht Pokalen**, einzeln, als Pokal oder bunt gemischt. Für jede Avatar-Gruppe gibt es eine:
  - **Wilder Pokal**: Dschungelpfad (Tierbande), Spukmoor (Monster), Roboterwerk (Mecha), Pixelland (Pixel).
  - **Sagen-Pokal**: Neonstadt (Neon), Wolkenschloss (Zauberwelt), Kirschtempel (Legenden), Drachenvulkan (Mythen).
  - **Turbo-Pokal**, alles schneller: Retrowelle, Lawinenpiste, Hyperring, Sturmkap.
  - **Abenteuer-Pokal**: Wüstenexpress (ein Zug quert die Straße), Korallenriff (unter Wasser fällt alles langsamer), Kanonenbucht (mit der Kanone über das Meer), Urzeittal (unter Riesenfüßen durch).
  - **Traum-Pokal**: Kinderzimmer (klein wie ein Spielzeug), Naschwerk, Uhrwerk, Nordlicht (leuchtendes Band ohne Bande).
  - **Katastrophen-Pokal**: Vulkanausbruch, Sturmflut, Erdbeben, Meteorregen. **Chaos-Pokal**: Katzenalarm, Rädersturz, Zuckerschmelze, Eisbruch. Hier verändert sich die Strecke im Rennen: Brücken brechen, Lava und Wasser laufen über die Straße, neue Abkürzungen gehen auf.
  - **Klassik-Pokal**:
  - **Sonnenbucht**: Strand, Sprung über eine Bucht, Dorf, Leuchtturm, mit dem Gleiter zurück über das Meer.
  - **Rummelplatz**: Abenddämmerung, zwei Loopings, eine Schraube, die Abfahrt der Achterbahn, schwingende Hämmer, Autoscooter.
  - **Frostgipfel**: Serpentinen, rollende Schneebälle, Sprungschanze, zugefrorener See, Eishöhle.
  - **Sternenstraße**: leuchtendes Band zwischen Planeten, Looping, Steilwand, Spirale, Schraube, ganz ohne Bande.
- **Zu zweit im Kart**: Einer fährt, der andere sitzt hinten, zielt frei rundum, wirft, wehrt ab und lehnt sich in die Kurve. Plätze wählt man in der Garage, tauschen geht auch im Rennen, leere Plätze übernimmt der Computer. Dazu elf eigene Items: Schneebälle, Enterhaken, Fangnetz, Feuerwerk, Farbbombe, Regenschirm, Magnet, Sprungfeder, Eisstrahl, Zwillingsbienen und das Doppelherz, das nur gemeinsam geht.
- **Selbst gebaute Strecken**: Jeder bekommt drei Karten und legt zwei davon verdeckt, vom Looping bis zum Turm des Wahnsinns. Daraus entsteht sofort eine Strecke in einem von 16 Ländern. Unterwegs steht dabei, wer welches Teil wollte.
- **Fahren**: Drift mit drei Turbostufen, Raketenstart, Tricks an Kanten, Windschatten, Münzen, Turbofelder, Schanzen. Drei Abkürzungen je Strecke: eine über eine Lücke, eine im Sprung über die eigene Straße, eine durch schweres Gelände oder ohne Bande. Im Gleitflug steigen oder in den Sturzflug gehen, durch Ringe fliegen.
- **Gefahren**: Lawinen, Geysire, Laser, Pressen, Wellen, Wirbelstürme, Blitze, Gegenverkehr; Drehbalken und hüpfende Gegner, unter denen man durchfährt; dazu gleitende und klappende Schanzen, wandernde Kisten und Ringe, Kanonen, Drehscheiben, Sprungfelder, Förderbänder und Windböen.
- **Lebendige Welten**: Bälle, Kegel und Kürbisse am Rand fliegen weg, Vögel und Fische stieben auf, Tiere spazieren neben der Strecke, Zuschauer springen, wenn jemand vorbeikommt, Feuerwerk in der letzten Runde.
- **Vibration** am Handy und am Gamepad, passend zu Drift, Untergrund, Turbo und Treffern.
- **15 Items**, zu zweit im Kart elf weitere: Chili, Drei Chilis, Banane, Flummi, Hummel, Seifenblase, Sahnetorte, Discokugel, Rakete, Schrumpfstrahl, Gewitterwolke, Honigtopf, Bumerang, Hupe, Gespenst. Wer hinten liegt, bekommt die stärkeren.
- **Dein Avatar fährt selbst**: alle 69 Avatare gibt es als 3D-Figur. Dazu sechs Karts (Flitzer, Brummer, Floh, Pfeil, Kugel, Stampfer), drei Geschwindigkeiten und die Spiegelklasse, Computer in drei Stufen.
- **Steuerung**: Tastatur, Gamepad oder Handy (Daumen links lenkt, rechts Drift und Item, Gas geht von selbst). Lenkhilfe und Musik im Menü.

## Regeln

- Punkte je Rennen: 15, 12, 10, 9, 8, 7, 6, 5. Bei Gleichstand zählt das letzte Rennen.
- Ist die Hälfte im Ziel, haben die anderen noch 45 Sekunden. Sind alle Menschen da, ist das Rennen nach 4 Sekunden vorbei, die Zeiten der Computer werden hochgerechnet.
- Allein zählt eine Fahrt als gewonnen, wenn sie unter der Vorgabezeit bleibt.
- Wer aufgibt oder geht, dessen Kart fährt der Computer weiter.
- Zu zweit im Kart zählen die Punkte für beide. Plätze tauschen zwei Menschen nur, wenn beide es wollen. Ab neun Leuten fahren immer zwei zusammen.
- Selbst gebaut: drei Karten auf die Hand, eine davon immer gottlos, zwei werden verdeckt gelegt. Ergibt das eine sehr lange Runde, werden es weniger Runden.
- Katastrophen beginnen, wenn der Führende ein und zwei Drittel des Rennens gefahren ist, mit drei Sekunden Vorwarnung.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `public/track.js` | Eine Strecke ist ein Band im Raum: gelaufene Stücke (Gerade, Kurve, Looping, Sprung, Gleiter), daraus Stützpunkte mit Richtung, rechts und oben |
| `public/tracks.js` | die Strecken und Pokale als Daten |
| `public/builder.js` | selbst gebaute Strecken: Karten, Teile, Suche nach dem Grundriss |
| `public/tracks2.js`, `chaos.js` | die Katastrophen-Strecken als Daten, und wie man das Unglück sieht |
| `public/race.js` | ein Rennen: Fahrphysik (60 Schritte je Sekunde), Items, Hindernisse, Computerfahrer |
| `public/game.js` | der Pokal darum: Garage, Rennen, Punkte |
| `server.js` | dünner Adapter um `../shared/room-server.js` mit dem Live-Kanal des Rennens |
| `public/life.js` | was neben der Straße lebt: Zeug zum Umfahren, Schwärme, Tiere, Zuschauer, Feuerwerk (nur Bild) |
| `public/world.js`, `models.js`, `scenery.js` | das Bild: Straße, Karts, Landschaften, Funken, Kamera |
| `public/lands.js` bis `lands4.js` | die Landschaften der übrigen Pokale |
| `public/dangers.js`, `dangers2.js` | ihre Hindernisse und Sprungfelder |
| `public/figures.js` | jeder Avatar als 3D-Figur |
| `public/surface.js`, `post.js` | Flächen, Himmel und Gras aus der Grafikkarte; Leuchten, Schatten, Sonnenstrahlen und Farben des fertigen Bildes |
| `public/sound.js`, `public/sound/` | Geräusche (Aufnahmen) und Musik, alles gemeinfrei, Quellen in `sound/CREDITS.txt` |
| `tools/sounds.js` | schneidet und mischt die Klangdateien aus den Aufnahmen |
| `public/app.js` | Steuerung, Anzeige, Abgleich mit dem Server |

Online fährt jeder Browser sein eigenes Kart sofort, ohne auf den Server zu warten. Der Server rechnet Computer, Items und Treffer und schickt
etwa 20-mal in der Sekunde den Stand an alle.

Eine Strecke ansehen (Grundriss und Höhen): `node test/plan.js frost plan.html`, alle: `node test/plan.js all plan.html`.

## Starten

    cd kart
    npm ci && npm start          # http://localhost:8080 (PORT ändert das)
    npm test

Nach Änderungen an den Strecken- oder Fahrdateien `node test/stamp.js` ausführen, sonst schlägt ein Test an (offene Browser merken sonst nicht, dass es eine neue Version gibt).

Auf dem Server, vom Repo-Ordner aus (der Build braucht `../shared`):

    cd kart
    docker compose -f docker-compose.yml -f docker-compose.tunnel.yml up -d --build

Läuft dann auf Port 8121 (`KART_PORT` in `.env` ändert das) und im Tunnel als
`http://kart:8080`. Die `.env` mit `TUNNEL_NETWORK` und `PARTY_SECRET` liegt nicht im Repo.
