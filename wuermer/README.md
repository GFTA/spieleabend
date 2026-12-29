# Würmer

Rundenweise Artillerie für 2 bis 6 Spieler: laufen, springen, zielen, die Landschaft in Stücke sprengen. Online mit eigenen Handys oder allein gegen
Computer. Warteraum, Zuschauer, Chat, Avatare und Tisch-Designs kommen aus `../shared/`, siehe [`ARCHITECTURE.md`](../ARCHITECTURE.md).

- **Sieben Welten**, jede Landschaft neu gewürfelt: Wiesental, Wüste, Eisland (rutschig), Pilzwald, Zuckerland, Friedhof, Mond (wenig Schwerkraft).
- **21 Waffen und Werkzeuge**: Bazooka, Granaten, Schrotflinte, Feuerfaust, Schläger, Minen, Dynamit, Brandflasche, Schaf, Superschaf, Luftangriff,
  Bananenbombe, Gottlose Granate, Omas Klavier, dazu Seil, Düsenrucksack, Teleporter, Stahlträger, Schweißbrenner und Bohrer.
- **Alles sehen alle live**: Laufen, Schwingen, Zielen. Verschickt wird nur, was gedrückt wird, gerechnet wird überall dasselbe.
- **PC**: A und D laufen, W springt, die Maus zielt, gedrückt halten lädt auf. Geht auch ganz mit der Tastatur. **Handy**: vom Wurm nach hinten ziehen
  und loslassen, Knöpfe zum Laufen und Springen.

## Regeln

- Jeder Wurm hat 100 Leben. Der letzte Spieler mit Würmern gewinnt.
- Ein Zug: bewegen und einmal schießen (Schrotflinte zweimal), danach 3 bis 5 Sekunden zum Weglaufen. Seil, Düsenrucksack und Stahlträger zählen nicht als Schuss.
- Wer sich selbst verletzt, dessen Zug ist sofort vorbei. Wasser ist tödlich, tiefe Stürze tun weh.
- Zu Beginn eines Zuges fällt manchmal eine Kiste: 25 Leben oder eine seltene Waffe. Ab Runde 8 steigt das Wasser mit jedem Zug.
- Vor der ersten Bewegung darf man einen anderen eigenen Wurm wählen.

## Technik

`public/sim.js` rechnet die Welt in festen Schritten von 1/50 s, `public/land.js` baut die Landschaft. Beide nutzen nur Grundrechenarten und Wurzeln, damit
jeder Browser und der Server bis aufs letzte Bit dasselbe herausbekommen. **Dort kein `Math.sin`, `Math.pow` oder `Math.hypot` einbauen** (ein Test passt auf).
Mehr in [`docs/notes/wuermer.md`](../docs/notes/wuermer.md). Musik und Geräusche sind CC0, siehe `public/sound/CREDITS.txt`.

## Starten

    cd wuermer
    npm ci && npm start          # http://localhost:8080 (PORT ändert das)
    npm test

Auf dem Server, vom Repo-Ordner aus (der Build braucht `../shared`):

    cd wuermer
    docker compose -f docker-compose.yml -f docker-compose.tunnel.yml up -d --build

Läuft dann auf Port 8122 (`WUERMER_PORT` in `.env` ändert das) und im Tunnel als
`http://wuermer:8080`. Die `.env` mit `TUNNEL_NETWORK` und `PARTY_SECRET` liegt nicht im Repo.
