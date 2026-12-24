# Imposter

3 bis 10 Spieler (`minPlayers` 3). Alle kennen ein Wort, der Imposter nicht. `mode` 1 ahnungslos / 2 mit Thema / 3 Undercover (ähnliches Wort, ohne es zu wissen).

## Ablauf
`word` (Karte ansehen, `ready`) → `hint` (reihum `hint {text}` oder `said`, `laps` 1–3) → `talk` → `vote {i}` (Gleichstand: eine Stichwahl, `S.tied`) → `reveal` → evtl. `guess {text}` → `roundEnd` → nächste Runde mit `next` (`rounds` 1/3/5/8). `time` 0 = ohne Uhr.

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
Karte (`cardFace`), Kacheln (`tileHTML`, `renderPeople`), Dock je Phase (`renderDock`). Aufbau wie Wizard/Blackjack.

## Fallen
- Eine Runde endet mit `roundEnd`, aber `last.over` ist erst nach der letzten wahr: `next` ist hier echt.
- Tutorial `arrange(S, G)` legt Rollen und Wort fest: bei neuen Feldern in `startRound` mitziehen.
