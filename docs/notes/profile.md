# System: Profil, Level, Coins (`shared/profile.js`, `shared/progress.js`, `shared/avatars.js`)

Kein Konto, alles im Browser. `progress.js` = reine Funktionen und Katalog, `profile.js` = Speichern und Abgleich.

## Speicher
| Cookie / localStorage | Inhalt |
| --- | --- |
| `sa_profile` / `spieleabend.profile` | Name, Avatar, Farbe, Einstellungen `pf`, Statistik je Spiel, `feats` |
| `sa_look` / `spieleabend.look` | XP, Coins, Seed, Käufe, Ausrüstung `eq`, Kisten |
| `sa_act` / `spieleabend.act` | Verlauf, Minuten, Spieltage |
| `sa_rooms` | offene Räume (6 h) |
| `spieleabend.sync` | Geräte-Abgleich, `spieleabend.seen` = Mitspieler |

Der neuere Zeitstempel `u` gewinnt. Cookies höchstens 4 KB, darum Kurzformen (`packBought`, ohne Ergebnis-Schlüssel).

## Ergebnis einer Partie
`SAProfile.result(spiel, schlüssel, {won, draw, online, place, players})` zählt jeden Schlüssel einmal → Statistik, Verlauf, XP (`PR.award`) → `onResult`-Hörer. `early()` gibt nur anteilige XP. Schlüssel beginnt mit `rid`.

## Level und Belohnungen (`CONFIG`, nur dort Zahlen ändern)
350 XP je Level. Je Level eine Kiste (`openBox`, aus Seed + Level berechnet) und 150 Coins. Farben, Texturen, Schilder, Schriften, Tische werden aus dem Level **abgeleitet** (`owned`), nicht gespeichert. Preise nach Seltenheit c/r/e/l/m = 100/250/500/1000/2000, Formen fest 250.

## Katalog
`COLORS, TEXTURES, PLATES, FONTS, TABLES, SHOP` (Hüte, Rahmen, Formen, Avatare, Tische …), `WON` (Aussehen durch Meisterstücke). Avatare sind einzelne Zeichen ab U+E100, das Bild legt `avatars.js` darüber.

## Besuchskarte
`card()` → `{lv, eq, ti, md, s}` reist zu Raum und Party; `cleanCard` prüft nur die Form. Sichtbarkeit a/s/h.

## Geräte-Abgleich
`SAProfile.sync` gegen `start/sync.js`: Drei-Wege-Zusammenführung (`mergeSnap`, `PR.mergeLook`), nummerierte Sendungen.

## Fallen
- **Neues Feld** in Profil oder Look: in `clean` **und** `mergeSnap`/`mergeLook` aufnehmen, sonst geht es verloren.
- Neue Zustandsfelder nur mit allen Spielen zusammen ausrollen: alter Code löscht sie.
- Neue Texturen brauchen `x: 1`, das alte `dr` nie ändern: sonst verschieben sich die Zufallsgewinne aller Spieler.
- Neue Avatare nur hinten anhängen, IDs von Erfolgen nie ändern.
- Nichts Gekauftes oder Gewonnenes automatisch anlegen.
- In `<option>`, Canvas und SVG-Text erscheinen Avatare nicht.
