# System: Tutorial (`shared/tutorial.js`, je Spiel `public/tour.js`)

Wird erst auf Wunsch geladen (`startTutorial` in `room-ui.js`: „?“-Knopf, Menü, `?tutorial=1`). Startet ein Übungsspiel im Einzelspieler oder erklärt das laufende.

- `Tutorial.define({seed, opponents, game, arrange, setup, steps})`, alle Schrittfelder im Dateikopf.
- **Geskriptet:** `arm()` umhüllt `newGame, startRound, act, tick, botMove, botPlan, suggest, botLevel` mit einem Zufallsstrom aus Seed + Funktionsname + Zahl der Züge. `game(args)` legt die Startargumente fest, `arrange(S, G)` rückt den Zustand zurecht.
- `Tutorial.held()`: Computer-Timer in `app.js` muss warten. `Tutorial.scripted()`: keine zufälligen Entscheidungen in der Oberfläche.
- Seed suchen: `node scripts/tour-seed.js <spiel>` (Mensch zuerst dran).

## Fallen
- Ein zusätzlicher `Math.random()`-Aufruf in `newGame`/`startRound` ändert alle Tutorials. Darum `S.uid` **zuletzt** würfeln.
- Ändert sich `newGame` oder die Oberfläche: `tour.js` mitziehen und durchklicken. `check-games` prüft nur, ob jede `#id` existiert.
- Der Strom hängt an der Zahl der Züge: Tippt jemand öfter als gedacht, würfeln die Computer anders. Was im Tutorial nie passieren darf (Tod in Nacht 1), gehört fest in `arrange`, nicht in die Wahl des Seeds.
- `arrange` setzen: Werwolf (`S.spare`), MädN (`S.rig`), Blackjack (Schuh), Scrabble (Ständer), Wizard, Imposter.
