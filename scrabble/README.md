# Scrabble

Wörter legen auf dem 15×15-Brett: 102 deutsche Buchstabenplättchen (zwei Joker), Prämienfelder, Bingo-Bonus, Wörterbuch-Prüfung und Computer-Gegner in drei Stärken (oder zufällig gemischt).
2–4 Spieler plus Zuschauer, online (Raum-Code, Party) oder allein gegen den Computer. Warteraum, Chat, Avatare und Tisch-Designs kommen aus `../shared/`,
siehe [`ARCHITECTURE.md`](../ARCHITECTURE.md).

## Das Wörterbuch (nicht im Repository)

Die Wortliste `public/words.txt` (ca. 260 000 Wörter, ein großes Wort pro Zeile, ß als SS, sortiert) steht **nicht** im Repo: Sie stammt aus Debians
`hunspell-de-de` (igerman98, GPL-2.0/GPL-3.0) und bleibt deshalb aus diesem MIT-Repository draußen (`.gitignore`). Jeder Rechner, der das Spiel baut, erzeugt sie einmal:

    scrabble/scripts/make-words.sh        # braucht docker (oder: apt install hunspell-de-de hunspell-tools)

Der Docker-Build übernimmt `public/` samt `words.txt`. Der Server liest sie beim Start, der Browser lädt sie bei Bedarf (nur für Einzelspieler und die Wort-Vorschau).
**Ohne die Datei** prüft das Spiel nichts, und der Computer kann nur tauschen oder aussetzen (der Server schreibt das ins Log). Tests, die die echte Liste brauchen, werden dann übersprungen.

## Regeln und bewusste Abweichungen

- Standard-Brett (8 Dreifach-Wort-, 17 Doppel-Wort-Felder mit Stern, 12 Dreifach-, 24 Doppel-Buchstaben-Felder), deutsche Verteilung und Werte, Bingo (7 Plättchen) +50.
- Wörterbuch (Einstellung): **Mit Zusammensetzungen** (Standard), **Streng**, **Aus**. Die Liste kennt Beugungen, aber kaum Zusammensetzungen, deshalb erlaubt der Standard
  auch Wörter aus zwei bis drei Listenwörtern mit Fugenelement (Arbeit·s·Zimmer, Kind·er·Zimmer). Das ist großzügiger als das Original; „Streng“ prüft nur die Liste.
- Statt Anfechten prüft der Server jedes Wort sofort. Ein abgelehntes Wort kostet keinen Zug. Die Wort-Vorschau zeigt schon beim Legen, ob alle Wörter im Wörterbuch stehen.
- Tauschen nur bei mindestens 7 Plättchen im Beutel, Aussetzen immer. **Sechs Züge in Folge ohne Punkte** beenden die Runde, übrige Plättchen zählen minus.
  Wer zuerst alle Plättchen los ist (Beutel leer), bekommt die Restwerte der anderen, die sie verlieren.
- Spielziel: eine Runde oder bis 2 / 3 Siege; Gleichstand heißt mehrere Sieger. Aufgeben gibt den Sieg dem besten Gegner.
- Der Computer erzeugt alle legalen Züge (Anker, Kreuzprüfung, Wortliste als sortiertes Feld) und wählt je nach Stufe: Leicht kurze Wörter, Normal ein gutes, Profi das beste. „Zufällig“ gibt jedem Computer eine eigene Stufe.

## Dateien

- `public/game.js`: Regeln, Wertung (`evaluate`), Zuggenerator und Computer (`generate`, `botMove`), `view`. Reines JS ohne DOM, die Wortliste kommt über `setWords()`.
- `server.js`: Adapter um `../shared/room-server.js`, lädt `public/words.txt`.
- `public/app.js`, `public/index.html`: Brett, Ablage (Ziehen per `Cards.dnd`, oder Plättchen und Feld antippen), Vorschau, Tauschen, Joker-Auswahl, Flüge der gegnerischen Plättchen.
- `public/tour.js`: Tutorial (fester Startzug „TISCH“).
- `scripts/make-words.sh`, `scripts/make-words.js`: erzeugen die Wortliste.
- `test/`: Regeln, Wertung, Zuggenerator gegen Brute-Force, Computer, Server-Runde über WebSockets.

## Starten

    cd scrabble
    scripts/make-words.sh        # einmal
    npm ci && npm start          # http://localhost:8080 (PORT ändert das)
    npm test

Auf dem Server, vom Repo-Ordner aus (der Build braucht `../shared`):

    cd scrabble
    docker compose -f docker-compose.yml -f docker-compose.tunnel.yml up -d --build
