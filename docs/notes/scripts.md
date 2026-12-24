# System: Werkzeuge (`scripts/`)

| Skript | Zweck |
| --- | --- |
| `notes [spiel\|system]` | diese Bibliothek: Notiz + frischer Code-Index + was sich seit der Notiz geändert hat |
| `new-game <id> "<Titel>"` | neues Spiel aus `game-template/`, trägt Port, `games.json`, `TINT`, `GAME_NAMES`, README ein |
| `check-games [--strict] [spiel]` | Konventionen (CI). Neue Konvention: hier, in `AGENTS.md` und `ARCHITECTURE.md` zugleich |
| `fuzz-engines.js`, `fuzz-rooms.js` | feindliche Aktionen, wildes Kommen und Gehen |
| `sim-games.js` | ganze Spiele der Computer auf 100-facher Uhr, prüft Regeln und `early` nach jedem Zug |
| `tour-seed.js <spiel>` | Seed für das Tutorial |
| `build-single.js <spiel>` | Einzelspieler als eine HTML-Datei |
| `deploy-all [spiele]` | neu bauen, wartet auf leere Räume (`WAIT`), Hub zuletzt |
| `canary.js`, `canary-run` | Gesundheitscheck des ganzen Wegs (nur Betreiber) |
| `e2e/playtest` | jedes Spiel im Browser zu Ende (`GAMES=`, `T=`, `SKINS=1`) |
| `e2e/run seats.js` (usw.) | Party, Warteraum, Handy, Seitenleisten … mit eigenem Teststack |

## Wissenswertes
- Fuzz, Simulation und Server-Tests brauchen `ws` und `qrcode-generator`: `npm ci` im Spielordner oder `NODE_PATH=<spiel>/node_modules`.
- `sim-games.js` wertet die Zeile `early: (V) => …` einzeln aus: darin nur `G`, `V`, Lokales aus der Zeile und die Helfer `VAL`, `gain`, `M` verwenden (weitere in `earlyOf` eintragen). Regel-Prüfungen je Spiel stehen dort in einer Tabelle.
- `playtest` meldet bei langen Spielen (Kniffel, Poker, Roulette, Schach, Activity) oft nur WARN.
- Der Teststack belegt Port 18000 und 18100 aufwärts; alte Container `sa-playtest` vorher entfernen oder `STACK_NAME`, `HUB_PORT`, `GAME_PORT` setzen.
- Prozesse nur per PID beenden, nie pkill -f: das trifft auch die echten Container.
- Exit-Code nicht durch `| tail` verlieren.
- `fuzz-engines.js` und `sim-games.js` nehmen so viele Computer dazu, wie `MIN_PLAYERS` der Engine verlangt. `BOOKKEEPING` im Fuzzer: Zähler, die auch eine abgelehnte Aktion ändern darf (Werwolf `bc`).
