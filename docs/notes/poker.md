# Poker (Texas Hold'em, No Limit, Turnier)

2 bis 8 Spieler, Startchips 1000/2000/5000, wer keine Chips hat, scheidet aus (`out`, `place`). Eine „Runde“ des Schemas = eine Hand; `last.over` erst beim Turniersieg.

## Regeln im Code
- Karten 0 bis 51, `rankOf` 2..14, `suitOf` ♠♥♦♣. `eval5`/`best` → vergleichbarer Schlüssel, `cmpKey`, `label`.
- `S.phase`: `play` → (alle all-in) `runout` (Straßen einzeln, 1,7 s, `nextAt`) → `roundEnd`; online geht es nach 11 s von selbst weiter (`auto`, `HAND_MS`).
- Einsatz: `p.bet` diese Straße, `p.total` ganze Hand, `S.cbet` zu haltender Betrag, `S.minRaise`. `pickActor` sagt, wer dran ist, −1 = Setzen vorbei. Zu kleine All-in-Erhöhung sperrt (`locked`) statt neu zu öffnen.
- `showdown`: `returnUncalled` → `buildPots` (Nebenpots) → Teilen, ungerade Chips links vom Dealer.
- `options(S)` = was der Spieler darf (call, canCheck, canRaise, minTo, maxTo). Aktionen `fold`, `check`, `call`, `raise {to}`, `allin`, `show` (nach einer Hand ohne Showdown Karten zeigen).
- Hausregeln `blindsUp` (alle 8 Hände doppelt), `ante` (zählt nur zu `total`), `turnTimer`.

## Geheim
Fremde Karten `[null, null]`, bis `p.shown`. `equities` (Gewinnchancen offener Hände) ist im Client unbenutzt, Prozente werden absichtlich nicht gezeigt.

## Computer
`suggest(view, level)`: vor dem Flop Tabelle (`preflopStrength`), danach Simulation (`equity`, 50/160/320 Proben) gegen Pot-Odds. `server.js` fängt einen abgelehnten Zug mit check/call/fold ab.

## Client
- Ablauf am Handende ist inszeniert: `scheduleReveals`, `waiting`, `payout`, `handEnded`; Stapelanzeige hinkt absichtlich nach (`syncStacks`).
- Chips als `coins`/`fly`/`shoveFx`, eigene Karten-Animationen (kein `Cards.*`).
- Handstärke: fünf Striche (`handInfo`, `view().handNow`), Prozentzahl gibt es bewusst nicht mehr.
- `renderDock`: Regler + Vorgaben, `sendRaise`.

## Fallen
- Chipsumme muss konstant bleiben (sim-games prüft das).
- `next` außerhalb von `roundEnd` ist absichtlich ein stilles OK (Doppeltipp auf „Weiter“).
- Lokal wird mit `auto: false` gespielt.
