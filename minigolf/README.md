# Minigolf

3D-Minigolf für den Spieleabend: bis zu 8 Leute schlagen gleichzeitig, online oder allein gegen Computer (oder nur gegen Par).
Warteraum, Zuschauer, Chat, Avatare und Tisch-Designs kommen aus `../shared/`, siehe [`ARCHITECTURE.md`](../ARCHITECTURE.md).

- **Zwölf Welten** mit je 18 gebauten Bahnen: Mühlenwiese, Piratenbucht, Winterwald, Drachenburg, Weltraum (weniger Schwerkraft), Zuckerland, Museum, Wüste, Tiefsee, Olymp, Hüpfburg (Banden federn), Geisterwald. „Bunt gemischt“ wechselt die Welt mit jeder Bahn.
- **Gewürfelte Bahnen**: Der Generator baut jedes Mal neue, von leicht nach schwer.
- **Schlagen am Handy**: vom Ball nach hinten ziehen und loslassen, daneben ziehen dreht die Kamera, zwei Finger zoomen. **Mit der Maus**: ins Bild klicken, Kamera wie in einem Third-Person-Spiel um den Ball drehen, Taste halten, nach vorne schieben, loslassen; der Ball geht immer geradeaus. Tastatur: Pfeile und Leertaste.
- **Höhe**: Rutschen, Steilkurven, Rinnen, Schneckenbahnen, Sprünge von oben nach unten.
- **Hole-in-one**: Jede gebaute Bahn hat einen Weg dorthin (`node test/ace.js` sucht und misst ihn). Auf der Mühlenwiese nur mit einem gekonnten Schlag: Bande, genaue Kraft oder richtiger Moment. In den anderen Welten auch über Mäuler, Katapulte und Schanzen.
- **Etagen und breite Flächen**: Brücken, Türme und Achten kreuzen sich, auf den Wiesen steht Deko, an der Bälle abprallen.
- **Abkürzungen**: offene Innenkanten, über die man direkt zum Loch fällt, Schanzen über die Bande, vereinzelt eine goldene Röhre.
- **Sprünge**: steile Rampen, Lücken und Schluchten, höhere Ebenen, Trampoline, Hindernisse zum Drüberspringen, Sprengfässer.
- **Offene Kanten** (farbiger Streifen): Dort fehlt die Bande, zu fest oder zu schwach geschlagen fällt der Ball herunter.
- **Zauberwald** (neu): 18 lange Bahnen in Etappen durch einen Nachtwald mit Riesenbäumen, Lampen und Leuchtpilzen. Portale, Mondbrücken, Bach mit Strömung, Looping, Besen, Baumhaus und Zauberturm.
- **Piratenbucht**: 18 frei gezeichnete Bahnen auf Inseln, Stegen und Schiffen, etwas schwerer als das Mühltal. Schwenkende Kanone, schwankendes Deck, Brandung, Floß, Strudel, Krake, Totenkopf, dazu Sprungrampen und Klippen.
- **Mühltal**: 18 frei gezeichnete Bahnen als Rundweg durch eine gemeinsame Landschaft um eine Wassermühle. Böschung, Wasserrutsche, Scheunentor, Kegelbahn, Trichter, Mahlgang, Schleuse, Windmühle, Kornspeicher. Breite Hauptwege, vier versteckte, riskante Abkürzungen.
- **Mühlenwiese**: Ecken mit 45°-Gummibanden, schräg laufende Bahnen, achteckige Plätze, Gabelungen mit zwei Wegen, Förderbänder, Drehscheiben, Löcher, die zurückwerfen, Labyrinth mit schmalen Schlitzen, Pachinko-Hang, eine Vogelscheuche, der man in Augen oder Mund schießt.
- **Auf den Bahnen**: Rampen, Hügel, Sprünge, Loopings, Röhren, Kanonen, Portale, Windmühlen, Drehbalken, Fallgitter, Pendel, Eis, Sand, Wasser, Schubpfeile, Trampoline, Strömungen und Gebläse (manche nur in Böen), Strudel, rollende Fässer, schwarze Löcher.

## Regeln

- Die wenigsten Schläge gewinnen. Allein zählt die Runde als gewonnen, wenn sie höchstens Par braucht.
- Von der Bahn gefallen oder im Wasser: Der Ball liegt wieder am alten Platz, der Schlag zählt, einen Strafschlag gibt es nicht.
- Nach 10 Schlägen zählt die Bahn 11. Ist die Zeit um, zählt sie zwei Schläge mehr als gemacht, mindestens Par + 2.
- Bälle stoßen sich nicht an.

## Physik

`public/physics.js` rechnet eine Kugel in festen Schritten von 1/240 s, `public/course.js` liefert Böden, Wände und Hindernisse. Beide nutzen nur
Grundrechenarten und Wurzeln: Die liefern in jedem Browser dasselbe Ergebnis bis aufs letzte Bit. Der Server rechnet einen Schlag sofort aus und
schickt nur Startlage und Schlag, die Browser spielen ihn nach. Bewegte Hindernisse hängen allein an der Uhr der Bahn (Schritt `k`).
**Dort kein `Math.sin`, `Math.pow` oder `Math.hypot` einbauen**, sonst laufen die Geräte auseinander (ein Test passt auf).

## Eigene Bahnen

Eine Bahn ist eine Zeile aus Bausteinen, zum Beispiel `T S S:mill S R S C`: Abschlag, gerade, gerade mit Mühle, gerade, Rechtskurve, gerade, Loch.
Alle Bausteine stehen oben in `public/course.js`, die gebauten Bahnen in `public/holes.js`. Neue Bahn eintragen, dann misst
`node test/par.js <welt>`, wie viele Schläge der Computer braucht (daraus kommt das Par).

## Entwicklung

    cd minigolf
    npm ci && npm start          # http://localhost:8080 (PORT ändert das)
    npm test

| Datei | Inhalt |
| --- | --- |
| `public/course.js` | Bausteine → Zellen, Wände, Hindernisse, Weg zum Loch |
| `public/physics.js` | Ball: Rollen, Springen, Looping, Röhre, Loch |
| `public/holes.js` | Welten, gebaute Bahnen, Generator, Par |
| `public/game.js` | Regeln, Zeit, Computer, Ansicht (`view`) |
| `public/world.js` | 3D-Bild (Three.js): Welten, Deko, Bälle, Effekte |
| `public/app.js` | Eingabe, Kamera, Film eines Schlags, Online |
| `public/three.min.js` | Three.js r170 (MIT), auf das Nötige gekürzt, nichts wird von außen geladen |
