# Code-Bibliothek

Eine Notiz je Spiel und je gemeinsamem System, damit vor einer Änderung niemand den ganzen Code neu lesen muss.

**So benutzen (vor jeder Aufgabe):**

    scripts/notes                 # Übersicht, "!" = Code seit der Notiz geändert
    scripts/notes uno             # Notiz + frischer Index: Aktionen, Events, Exporte, Funktionen mit Zeilennummern
    scripts/notes room-server     # genauso für ein System

Danach nur die Stellen lesen, die der Index nennt. Steht dort „geändert“, zuerst `git log`/`git diff` dieser Dateien ansehen. Im Zweifel gilt der Code, nicht die Notiz.

**So pflegen (nach jeder Änderung):** Text der Notiz anpassen, wenn sich Regeln, Ablauf, Geheimes, Computer, Client-Aufbau oder Fallen geändert haben, dann

    scripts/notes uno --stamp     # die Notiz stimmt wieder
    scripts/notes --check         # Notizen vollständig, genannte Namen vorhanden?

In die Notiz gehört nur, was man dem Index nicht ansieht: warum, in welcher Reihenfolge, was schiefgeht. Keine Zeilennummern (die liefert der Index), keine Adressen oder Namen von Personen und Geräten (öffentliches Repo).

## Systeme

| Notiz | Wann lesen |
| --- | --- |
| [room-server](room-server.md) | Räume, Verbindungen, Uhren, Abstimmungen, Tickets, HTTP der Spiele |
| [room-ui](room-ui.md) | Startbildschirm, Warteraum, Menü, Chat, Rundenende, Brücke zur Startseite |
| [kit](kit.md) | Design, Ton, Einstellungen, Rückmeldungen im Browser |
| [cards](cards.md) | Karten ziehen und fliegen lassen |
| [audio](audio.md) | Aufnahmen, Musik, Umgebung (Minigolf, Würmer) |
| [profile](profile.md) | Statistik, XP, Level, Coins, Katalog, Geräte-Abgleich |
| [skins](skins.md) | Aussehen von Avataren, Würfeln, Karten, Schildern |
| [tutorial](tutorial.md) | geskriptete Tutorials |
| [hub](hub.md) | Startseite, Party, Proxy, Spiel im Frame |
| [profile-page](profile-page.md) | Profil, Shop, Erfolge |
| [admin](admin.md) | Admin-Panel |
| [scripts](scripts.md) | Prüfer, Generator, Simulation, Browser-Tests, Deploy |

## Spiele nach Art (gutes Vorbild für Ähnliches)

| Art | Spiele |
| --- | --- |
| Karten | [uno](uno.md), [phase10](phase10.md), [skipbo](skipbo.md), [skyjo](skyjo.md), [explodingkittens](explodingkittens.md) (Reaktionsfenster), [wizard](wizard.md) (Stiche, Ansagen) |
| Plättchen und Wörter | [rummikub](rummikub.md), [scrabble](scrabble.md), [hangman](hangman.md) |
| Würfel | [kniffel](kniffel.md), [wuerfelpoker](wuerfelpoker.md) (Zwillinge), [maedn](maedn.md), [machikoro](machikoro.md) |
| Brett zu zweit | [viergewinnt](viergewinnt.md), [dame](dame.md) und [schach](schach.md) (Schwestern), [schiffe](schiffe.md) (bis 4) |
| Aufbau und Handel | [catan](catan.md), [monopoly](monopoly.md), [carcassonne](carcassonne.md) |
| Casino | [poker](poker.md), [blackjack](blackjack.md), [roulette](roulette.md) |
| Alle gleichzeitig | [sudoku](sudoku.md), [minigolf](minigolf.md), [kart](kart.md) (Echtzeit), [roulette](roulette.md), Setzphase in [blackjack](blackjack.md) |
| Zeichnen und Raten | [scribble](scribble.md), [activity](activity.md) (Zwillinge) |
| Teams, Bluff, Reden | [codenames](codenames.md), [werwolf](werwolf.md), [imposter](imposter.md) |
| Geschicklichkeit | [billard](billard.md), [minigolf](minigolf.md) (3D, eigene Physik), [kart](kart.md) (3D, Echtzeit-Rennen), [wuermer](wuermer.md) (2D, zerstörbare Landschaft) |

## Was in fast jeder Engine gleich ist

- `S.phase` ist `play` oder `roundEnd` (Ausnahmen mit eigenen Phasen: Blackjack, Roulette, Wizard, Carcassonne, Exploding Kittens, Schiffe, Hangman, Uno `drawn`, Poker `runout` und die Reden-/Zeichenspiele). `S.cur` ist zwischen den Runden −1.
- `S.uid` einmalig je Runde, im View `rid`. `last = {winners, over, …}`; `over` = ganzes Spiel vorbei.
- Aktionen `next`, `skip` (nur Host), `giveup`; `timeout` nur vom Server.
- Weiterspielen (`canPlayOn`/`playOn`): Skip-Bo, Rummikub, Uno, Mensch ärgere dich nicht, Sudoku, Catan, Machi Koro, Monopoly.
- `redact` für verdeckte Event-Infos: Uno, Phase 10, Sudoku, Scribble, Activity, Werwolf. Die übrigen lassen Geheimes in Events ganz weg.
- Ältere Bauart (Einstellungen über `rules`/`goal`/`botLevel`, Stufen als Text, Computer-Tempo in `server.js` **und** `app.js`): Uno, Kniffel, Würfelpoker, teilweise Poker.
- Stufe 0 = „Zufällig“ (nie `level || 2` schreiben): Phase 10, Mensch ärgere dich nicht, Vier gewinnt, Dame, Schach, Schiffe, Hangman, Billard.
