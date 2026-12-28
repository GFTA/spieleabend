# System: Basis im Browser (`shared/kit.js`, `shared/kit.css`)

`window.Spieleabend`, wird vor `room-ui.js` geladen.

## Was wo
- `store` (localStorage mit try/catch), `esc`, `copy`, `dropParams`.
- Einstellungen, die auf der Startseite (Seitenleiste neben dem Spiel) oder in einem anderen Tab geändert werden, kommen über das `storage`-Ereignis sofort an (`follow`): Design, Ton, Lautstärke, Bewegung, Kontrast, Farbenblind. Neue Einstellung = dort eintragen.
- `look({key, sizeLabel})` → Tisch-Design (`data-table` an `<html>`) und Größe (`--cs`); `sizeLabel: null`, wenn das Spiel seinen Platz immer ausfüllt (dann kein Größe-Regler); `TABLES` = 8 freie, dazu Level- und Shop-Designs. `gameLooks`/`setLook`: durch Meisterstücke gewonnene Designs je Spiel (`data-look`).
- `identity()` Name und Avatar, `profile` = `SAProfile`, `gameId` (Promise aus `/info`).
- `sound({key, effects})` → `{sfx, buzz, loud, wake}`; alles synthetisch (`tone`, `noise`). Der Lautstärkeregler wirkt im Quadrat (`loud()` = Faktor), weil das Ohr Verhältnisse hört: 50 % klingt etwa halb so laut. Eigene Tonmodule (Kart) nehmen `SND.loud()`, nie `pref("vol")` direkt, und stellen die Lautstärke ganz am Ende, hinter einem Begrenzer. `sfx("turn")` klingelt am PC auch im Hintergrund.
- Rückmeldung: `toast`, `confetti`, `showBubble`, `flash(el, "trace"|"wobble")`, `toss(el, von)`, `mine(bool)` (atmender Rand), `notify`, `badge`, `say` (Vorlesen).
- `followTurn(box, sel)` hält den Spieler am Zug sichtbar. `sortToggle` für Kartenhände.
- `skin.set/style/apply`: Würfel- und Karten-Aussehen je Besitzer (siehe Notiz `skins`).
- `feat(cond, id)` meldet ein Meisterstück (Texte in `start/public/achievements.js`).
- `cbColor`/`cbPlayers`: Spielfarben für den Farbenblind-Modus umrechnen, Pflicht für Spiele mit eigenen Farben.
- `startUrl()` führt zur Startseite, im Frame geht der Link als Nachricht an den Hub.

## Automatisch in jedem Spiel
Einstellungen (weniger Bewegung, Kontrast, Farbenblind) als `data-*` an `<html>`; bei „weniger Bewegung“ werden `matchMedia` und `Element.animate` umgebogen. Overlays bekommen Dialogrolle, Fokusfalle und `.enter`-Animation (Zahlen zählen hoch). Spielzeit wird gezählt. Nach gezählter Partie nach 1,4 s „+XP“ (am Handy nur eine kurze Marke rechts oben, damit der Ergebnistitel frei bleibt); Meisterstück-Hinweise warten, bis sie weg ist.

## `kit.css`
Farben je Tisch, gemeinsame Bausteine, `.d6` (Würfel), `.tdock` (Zugleiste), `.rail` (Spielerliste links am großen Schirm, rechts bleibt `--railr` frei, Standard 24 px), `data-land="side"` an `#game` (Handy quer: Tisch links, Spalte rechts), `.fan-1/.fan-2` und `.pilecount` (Ablage), Ergebnisblatt, Farbenblind-Palette.

## Fallen
- Klasse `.on` ist der grüne Online-Punkt. `body::after` gehört „du bist dran“, `::before` und `::after` am `<html>` den bewegten Shop-Designs.
- `.overlay.enter > *` überschreibt eine Sekunde lang eigene Animationen in `.sheet`.
- Toast ist `pointer-events:none`: nie Knöpfe hineinlegen.
- Vibration geht auf iPhones im Browser nicht.
