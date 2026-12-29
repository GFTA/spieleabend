# Minigolf

3D-Minigolf für den Spieleabend: bis zu 8 Leute schlagen gleichzeitig, online oder allein gegen Computer (oder nur gegen Par).
Warteraum, Zuschauer, Chat, Avatare und Tisch-Designs kommen aus `../shared/`, siehe [`ARCHITECTURE.md`](../ARCHITECTURE.md).

- **Vier Welten** mit je 18 gezeichneten Bahnen. „Bunt gemischt“ wechselt die Welt mit jeder Bahn.
- **Mühltal** (leicht): Rundweg durch eine Landschaft um eine Wassermühle. Böschung, Wasserrutsche, Scheunentor, Trichter, Mahlgang, Schleuse, Windmühle, Kornspeicher.
- **Piratenbucht**: Inseln, Stege und Schiffe. Schwenkende Kanone, schwankendes Deck, Brandung, Floß, Strudel, Krake, Totenkopf, Sprungrampen und Klippen.
- **Zauberwald** (lang): Nachtwald mit Riesenbäumen, Lampen und Leuchtpilzen. Portale, Mondbrücken, Bach mit Strömung, Looping, Besen, Baumhaus und Zauberturm.
- **Vergessener Tempel** (lang, am schwersten): Dschungel und Lava. Halbröhre, rollende Kugeln, Lore, Dampfspalten, Geysire, Riesenschlange, Pendeläxte, Lavapegel, Drehbrücke, Druckplatte, Pfeilfalle, reißender Fluss, Knochenbrücke, ein Steingott mit offenem Mund und das Herz des Vulkans.
- **Abkürzungen**: Rampen, Klippen, schmale Simse und mutige Schläge über die Bande. Wer trifft, spart Schläge, wer verfehlt, zahlt.
- **Ton**: aufgenommene Golfgeräusche, ruhige Musik mit Pausen und die Umgebung jeder Welt (alles CC0, `public/sound/CREDITS.txt`). Musik lässt sich im Spielmenü ausschalten.
- **Schlagen am Handy**: vom Ball nach hinten ziehen und loslassen, daneben ziehen dreht die Kamera, zwei Finger zoomen. **Mit der Maus**: ins Bild klicken, Kamera wie in einem Third-Person-Spiel um den Ball drehen, Taste halten, nach vorne schieben, loslassen; der Ball geht immer geradeaus. Tastatur: Pfeile und Leertaste.

## Regeln

- Die wenigsten Schläge gewinnen. Allein zählt die Runde als gewonnen, wenn sie höchstens Par braucht.
- Von der Bahn gefallen oder im Wasser: Der Ball liegt wieder am alten Platz, der Schlag zählt, einen Strafschlag gibt es nicht.
- Nach 10 Schlägen zählt die Bahn 11. Ist die Zeit um, zählt sie zwei Schläge mehr als gemacht, mindestens Par + 2.
- Bälle stoßen sich nicht an.

## Physik

`public/physics.js` rechnet eine Kugel in festen Schritten von 1/240 s, `public/free.js` baut Böden, Wände und Hindernisse. Beide nutzen nur
Grundrechenarten und Wurzeln: Die liefern in jedem Browser dasselbe Ergebnis bis aufs letzte Bit. Der Server rechnet einen Schlag sofort aus und
schickt nur Startlage und Schlag, die Browser spielen ihn nach. Bewegte Hindernisse hängen allein an der Uhr der Bahn (Schritt `k`).
**Dort kein `Math.sin`, `Math.pow` oder `Math.hypot` einbauen**, sonst laufen die Geräte auseinander (ein Test passt auf).

## Eigene Bahnen

Eine Welt ist eine Datei mit Zahlen: Mit `trail()` (`public/trail.js`) läuft man die Bahn ab (`go`, `bend`, `turn`, `room`), dazu kommen Maschinen,
Loch und Par, siehe `public/temple.js`. `public/free.js` baut daraus Flächen und Balken, gezeichnet wird in `public/valley.js` und je Welt in einer
eigenen Datei. `node test/plan.js` zeichnet den Plan, `node test/par.js <welt>` misst, wie viele Schläge der Computer braucht (daraus kommt das Par),
`node test/risk.js` ob sich eine Abkürzung lohnt.

## Entwicklung

    cd minigolf
    npm ci && npm start          # http://localhost:8080 (PORT ändert das)
    npm test

| Datei | Inhalt |
| --- | --- |
| `public/course.js`, `public/free.js` | aus den Daten einer Bahn: Flächen, Wände, Hindernisse, Weg zum Loch |
| `public/site.js`, `bay.js`, `wood.js`, `temple.js` | Daten der vier Welten |
| `public/valley.js`, `works.js`, `cove.js`, `grove.js`, `jungle.js` | Darstellung der Bahnen und Landschaften |
| `public/physics.js` | Ball: Rollen, Springen, Looping, Lore, Loch |
| `public/holes.js` | Liste der Welten und Bahnen |
| `public/game.js` | Regeln, Zeit, Computer, Ansicht (`view`) |
| `public/world.js` | 3D-Bild (Three.js): Licht, Bälle, Kamera, Schatten, Effekte |
| `public/app.js` | Eingabe, Kamera, Film eines Schlags, Online |
| `public/three.min.js` | Three.js r170 (MIT), auf das Nötige gekürzt, nichts wird von außen geladen |
