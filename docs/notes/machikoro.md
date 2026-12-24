# Machi Koro

Städtebau mit Würfeln, 2 bis 4 Spieler, Ziel 1 bis 3 Siege. Wer alle vier Wahrzeichen baut, gewinnt die Runde.

## Regeln im Code
- `CARDS` (15 Gebäude: Farbe blau/grün/rot/lila, `rolls`, `icon`, `qty`) und `LANDMARKS` (station, mall, park, tower). `p.cards` = Anzahl je ID, `p.lm` = gebaut.
- Schritte `S.step`: `roll` → (`reroll`, nur mit Funkturm: `keep` oder `reroll`) → Einkommen → evtl. `tv {target}` → evtl. `trade {from, with, their}` oder `{skip: true}` → `build` (`buy {id}`, `landmark {id}`, `pass`).
- `resolveIncome`: Rot zuerst (gegen den Uhrzeigersinn), dann Blau/Grün, dann Lila. `S.income.hits` = was der Wurf geweckt hat (für die Anzeige).
- Freizeitpark: Pasch gibt genau einen Extra-Zug (`S.extra`), keine Kette.
- Weiterspielen: Fertige (`fin`) würfeln nicht mehr, ihre Karten wirken aber weiter.

## Computer
`botMove` je Schritt, `botPlan` mit Pausen je Schritt plus Zeit zum Ansehen des Einkommens. Stufe je Sitz über `lvOf`; 0 = Zufällig, `player.lvl` wird nur dann in `newGame` gewürfelt.
- Profi: `incomes` (erwartete Münzen pro Runde aller Spieler) → `roundsLeft` (Runden bis alle Wahrzeichen bezahlt sind) → `raceOf`. `proBuild` probiert jeden Kauf samt bestem Folgekauf, `proTrade` jeden Tausch. Würfelzahl und Neuwurf nach Erwartungswert (`rollNow`, `meanOf`), Sender auf den, der dem Ziel am nächsten ist.
- Normal: Würfelzahl und Neuwurf nach eigenem Erwartungswert, Bahnhof erst ab 5 Gebäuden, vorher nichts über 6.
- Gemessen: Profi gegen Normal 70 % zu zweit und zu viert, Normal gegen Leicht 86 % / 51 %.
- Neue Karte: `yieldOf`/`rollGains`/`redOf` mitpflegen, sie bilden `resolveIncome` nach. Einzelspieler startet mit 1 Gegner (`start: 1`), 0 bleibt wählbar.

## Client
- Gebäude-Zeichnungen in `public/art.js` (SVG).
- Münzen fliegen und Zahlen zählen mit (`purse`, `flyCoins`, `runFlights`): der echte Stand steht schon in `V`, die Anzeige hinkt nach.
- Tauschdialog `tradePop`, Kauf über `tapCard`.

## Fallen
- Hier ist der Prototyp-Fehler passiert (`CARDS["constructor"]`): alle Nachschläge über `own()`.
- Neue Events (`pay`, `bank`, `trade`) müssen bei Zahler **und** Empfänger sichtbar sein.
- `player._i` ist nur während der Einkommens-Rechnung gesetzt.
