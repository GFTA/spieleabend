# Monopoly (österreichische Straßen)

2 bis 6 Spieler, 1 bis 3 Siege, Hausregeln goDouble, parking, auction, cash, limit (Züge pro Spieler). Währung `CUR` = €, immer `G.money()` benutzen.

## Regeln im Code
- `BOARD[40]`, `GROUPS` (Farbe, Hauspreis, Mitglieder `m`), `CARDS` (chance/chest mit Wirkung als Feld: `m`, `to`, `near`, `back`, `all`, `rep`, `jail`, `free`).
- Besitz `S.props[i] = {owner, mort, houses}` (5 = Hotel) oder `null`. Bankvorrat `S.houses` 32, `S.hotels` 12.
- Schritte `S.step`: `roll` → (`buy` | `auction` | `debt`) → `after` → `end`. Bei Pasch zurück auf `roll`.
- Aktionen in `ACTIONS`: roll, payJail, useCard, buy, decline, bid, pass, build, sell, mortgage, unmortgage, end, bankrupt, trade, accept, reject, counter, cancel. Rückgabe Fehlertext oder nichts.
- Zahlungen: `charge` (prüft, sonst Schulden `S.debt`), `transfer`, `pay` (Bank ohne Prüfung). `settleDebt`/`resumeAfter` setzen nach dem Geldauftreiben fort.
- `sellPlan`: Hotelverkauf bei zu wenigen Häusern löst alle Hotels der Gruppe auf.
- Wer handeln muss: `actorOf(S)` (Tausch, Auktion, sonst `cur`) = `view().actor`.
- Weiterspielen nur nach Ende durch Zeitlimit; der Limit-Sieg wird zurückgenommen.

## Computer
`botMove` → Tausch, Auktion, Kauf, Schulden, Verwalten (`botManage`), eigenes Angebot nur für fehlende Straßen einer Gruppe (`S.refused` verhindert Wiederholung, `player.asked`: höchstens ein Angebot pro Zug). `S.pace` wie bei Catan. Stufe je Sitz über `lvOf`; 0 = Zufällig, `player.lvl` wird nur dann in `newGame` gewürfelt.
- Profi bewertet Stellungen: `standing` = Vermögen + Mieten der restlichen Züge (`earning`, Feldhäufigkeit `HITS`) minus Gegner, auf einer leichten Kopie (`modelOf`). Darauf bauen Tausch (`proTrade`, `tradeGain`), Auktion (`worthTo`) und Annahme auf. Bauen: `planManage` (erst 3 Häuser nach Ertrag, der Profi beleiht dafür Einzelstraßen), Reserve `safety`. Gefängnis: früh raus, spät bleiben.
- Normal: `botTrade` nur mit mindestens 18 Restzügen, kauft mit 400 Reserve, baut nach Ertrag.
- Gemessen (Platz gegen lauter gleiche Gegner, Limit 40): Profi gegen Normal 65 % zu zweit, 52 % zu viert; Normal gegen Leicht 60 % / 76 %. Bei 20 Zügen zu zweit nur 55 % (mehr Glück). Test „the levels are in order“ spielt mit festem Zufall.

## Client
- `board.js` (Brett, Figuren `hop`/`fly`, Scheine `notes`, Münzen, Polizei-Effekt), `fx.js` (ein Handler je Event, gibt die Dauer zurück; Brettmitte `mountMid`, Haus-/Hotelstapel `piles`), `sheets.js` (eigene Karten `handHTML`, Grundstück `infoHTML`, Tausch `tradeHTML`).
- Unter dem Brett: eigene Geldscheine und Karten je Farbe, rechts die Entscheidungen. Würfeln = Klick in die Brettmitte oder Leertaste. Keine Seitenleiste.
- Der View hat dieselbe Form wie der Zustand, damit `buildError`, `worth` usw. im Browser laufen.

## Fallen
- Dock-Leiste am PC hat feste Höhe, damit das Brett nicht springt.
- Button mit `display:flex` braucht `align-items:stretch`.
- „Ohne Limit“ kann unter Computern ewig laufen (bekannt). Ein kompletter Playtest durch Menschen fehlt.
- Neue Events: Handler in `fx.js` **und** Dauer in `EVENT_MS`/`paceOf`.
