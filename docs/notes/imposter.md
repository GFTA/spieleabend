# Imposter

3 bis 10 Spieler (`minPlayers` 3). Alle kennen ein Wort, der Imposter nicht. `mode` 1 ahnungslos / 2 mit Thema / 3 Undercover (ähnliches Wort, ohne es zu wissen).

## Ablauf
`word` (Karte ansehen, `ready`) → `hint` (reihum `hint {text}` oder `said`, `laps` 1–3) → `talk` → `vote {i}` (Gleichstand: eine Stichwahl, `S.tied`) → `reveal` → evtl. `guess {text}` → `roundEnd` → nächste Runde mit `next` (`rounds` 1/3/5/8). `time` 0 = ohne Uhr.

## Am Tisch (`place` 2, nur online, Schalter `#placeOnline`)
- Jeder hat sein Handy, geredet wird laut. `hint`/`guess` nimmt die Engine nur noch von Computern, Menschen schicken `said`. Uhr nur beim Reden (`TALKS`, eigene Sekunden je `time`).
- Letzter Versuch: `guess` → `said` → Phase `check`: `view().answer` zeigt allen das Wort, einer der anderen entscheidet mit `judge {ok}` (`ready` = hat nichts zu entscheiden).
- `skip` ohne `pi` (nur Host) schaltet `word`/`talk`/`vote` für alle Fehlenden weiter, online gibt es das nicht.
- `server.js`: `roomFields` nimmt die Abstimmung „X ist weg“ zurück (gesperrte Handys), `keepTables` hält den Raum bis 30 Minuten nach dem letzten Tippen offen (sonst schließt er nach 5).
- Client: `renderStage` statt Kacheln in `hint`/`talk`/`guess`/`check`. Karte per Halten/Tippen (`flip`, `letDown`), Host-Knopf erst nach `HOST_WAIT`, eigene Stimme nur kurz sichtbar (`FLASH`). Im Dock darf am Tisch nichts von der Karte abhängen, der Nachbar liest mit.

## Regeln im Code
- `WORDS`: Themen mit `#`, je Zeile „Wort: Hinweis,Hinweis…“ (mindestens fünf). Dieselbe Tabelle ist das Wissen der Computer. `twin()` sucht das ähnlichste Wort für Undercover.
- Mehrere Imposter erst ab 5 (2) bzw. 8 (3) Spielern (`impsFor`).
- Punkte: unentdeckt 3, erraten 2, erwischt 2 für alle anderen, +1 wer richtig gestimmt hat (`finish`).
- `matches`: Raten mit kleinen Tippfehlern.

## Geheim
- Nur `view().card` zeigt eigenes Wort, Rolle, Thema, Mitwisser. Ob jemand abgestimmt hat, ist sichtbar, für wen nicht.
- `hintError` verbietet nur das **eigene** Wort. Dem Imposter das richtige Wort zu verbieten, würde es verraten.
- Undercover: der Imposter erfährt nicht, dass er es ist (`aware`).

## Computer
`botHint`, `botVote`, `botMove` nutzen nur Wort/Thema und die bisherigen Hinweise. Pausen in `PACE`, geteilt durch die Zahl der offenen Computer.

## Client
Karte (`cardFace`), Kacheln (`tileHTML`, `renderPeople`), Anzeige am Tisch (`renderStage`), Dock je Phase (`renderDock`). Aufbau wie Wizard/Blackjack.

## Fallen
- Eine Runde endet mit `roundEnd`, aber `last.over` ist erst nach der letzten wahr: `next` ist hier echt.
- Tutorial `arrange(S, G)` legt Rollen und Wort fest: bei neuen Feldern in `startRound` mitziehen.
