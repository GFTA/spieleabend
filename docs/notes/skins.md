# System: Aussehen (`shared/skins.js`, `shared/skins.css`)

`window.SASkins`. Die CSS-Datei ist groß (viele Bilder als Daten): nie ganz lesen, Abschnitte über `grep -n '^/\*'` suchen.

## Teile
- Bausteine als HTML: `avatar`, `name`, `plate`, `die`, `cardBack`, `cardFace`; für Mitspieler `member.*`. Namen werden hier escaped.
- `HATS` (SVG), `SHAPES` (Umrisse als Punkte), `FRAMES` (gezeichnet entlang der Punkte): neue Form = nur Punkte, neuer Rahmen = nur eine Funktion.
- **Vertrag für Spiele:** Würfel `--die-bg, --die-pip, --die-one, --die-ring, --die-glow`, Karten `--back-bg, --back-mark, --back-glow, --face-frame`, immer mit eigenem Aussehen als Rückfall. `dieAttrs`/`cardAttrs` rechnen sie aus der Ausrüstung.
- **Universelle Schicht `layer`:** Regeln `{root, seat, name, avatar, plate, skin}` malen Schild, Schrift, Rahmen, Hut und Würfel/Karten auf Elemente mit `data-seat`. Standardregeln für `.plate`, `.pcard`, `.opp` usw.; Abweichungen über `RoomUI({skins: […]})` (Mensch ärgere dich nicht, Schiffe).
- `profileCard.open(member)`, `levelWindow` (Kisten), `rewardToast` („+XP“).
- `GAME_NAMES`: Spielnamen für die Profilkarte, jedes neue Spiel eintragen.

## Regeln
- Jeder zeigt nur sein eigenes Aussehen: fremde Bereiche über `skin.set`/`applyOwn`, nie Variablen am `:root`. Wer nichts trägt, sieht aus wie das Spiel, nicht wie der Betrachter.
- Farbe über Textur 60 % (`TINT`), nur bei `PR.TINTS`. Pip- und Markenfarbe wird auf Lesbarkeit geprüft (`readable`).
- Bewegte Texturen haben eine stille Fassung (`--tx-<id>-s`), Kartenrücken nehmen immer die stille.
- Farbenblind und hoher Kontrast schalten Texturen ab (`flat`).

## Fallen
- Auch Mini-Kartenrücken müssen `var(--back-bg, …)` lesen.
- Prozent-Innenabstände beziehen sich auf die Breite des Elternelements: `calc(var(--s) * …)` nehmen.
- Mehrschichtige Hintergründe lassen sich nicht auf Rahmen und Fläche aufteilen (Rahmen am Element, Fläche auf `::before`).
- Selektoren wie `.ring svg` treffen auch den Hut: mit `>` begrenzen.
- Würfelmuster nie mit runden Punkten (sehen aus wie Augen).
