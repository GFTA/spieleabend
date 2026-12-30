# Architektur-Manifest: ein einheitliches System für alle Spiele

Dieses Dokument beschreibt, was alle Spiele in diesem Repo gemeinsam haben —
designtechnisch und servertechnisch. Es ist der Bauplan für jedes neue Spiel:
wer sich daran hält, fühlt sich sofort wie die anderen an und lässt sich mit
demselben Handgriff deployen. Alle Spiele in `start/games.json` sind Punkt für Punkt danach gebaut — das hier ist die
Doku dieser bereits gelebten Konvention, nicht ein Wunschzettel.

Wer ein neues Spiel baut (Mensch oder KI-Agent), liest zuerst [`AGENTS.md`](AGENTS.md):
Arbeitsablauf, Regeln und typische Fehler auf einer Seite. Was in einem einzelnen Spiel oder System steckt, steht in der
Code-Bibliothek [`docs/notes/`](docs/notes/README.md) (`scripts/notes <name>`). Ob ein Spiel die
Konventionen einhält, prüft `scripts/check-games` automatisch (läuft auch in der CI).

Wird eine neue gemeinsame Konvention eingeführt (z. B. der `?table=`-Handoff
von der Startseite, oder die 5-Minuten-Leerlauf-Regel für Räume), gehört sie
**in allen Spielen gleichzeitig** nachgezogen und **hier ergänzt** — sonst
driftet das System wieder auseinander.

## Eine Adresse für alles (Hub, seit Phase 1 der Grundüberarbeitung)

Es gibt **eine** öffentliche Adresse: `games.cool-kidz.net`. Die Startseite (`start/server.js`) ist zugleich der Hub:

- `/g/<id>/…` wird per Reverse-Proxy (HTTP **und** WebSocket) an den Container des Spiels weitergereicht (Ziel = Host aus
  `status` in `games.json`; das Spiel sieht den Pfad ohne `/g/<id>`). Der Proxy setzt `x-hub: 1`; `/party-room` und
  `/party-status` sind von außen nicht erreichbar (alles unter `/party-…`).
- Weil alles eine Origin ist, teilen sich Startseite und Spiele `localStorage` (Profil, Einstellungen), und die Party-Übergabe
  ist ein normaler Link innerhalb der Seite statt Domainwechsel. Cookies bleiben auf `.cool-kidz.net`.
- `games.json` → `url` ist darum ein Pfad (`/g/uno/`), nie eine volle Adresse.
- **Regel für Client-Code:** keine absoluten Pfade (`/info`, `/ws`, `/vendor/…`), nur relative (`info`, `ws`, `vendor/qrcode.js`);
  die WebSocket-Adresse wird aus `location.pathname` gebildet (`room-ui.js`). Service Worker prüfen Pfade mit `endsWith`-Muster.
- Die alten Subdomains (`<spiel>.cool-kidz.net`) leiten per 301 auf `HUB_URL/g/<id>/…` um (`HUB_URL` in jeder compose-Datei,
  Standard `https://games.cool-kidz.net`). Direktzugriff über IP:Port im LAN bleibt unverändert möglich.
- **Party und Wechsel zwischen Spielen (Phase 2):** Die Startseite hält die Party-Verbindung (SSE) die ganze Zeit; das laufende Spiel
  steckt in einem Vollbild-Frame (`#gameFrame`, gleiche Origin) darüber. Der Host startet ein Spiel, alle Frames wechseln mit.
  Links aus dem Frame zurück zur Seite (`a[data-start-link]`, „Zurück zur Party“) laden die Seite **nie** im Frame, sondern senden
  `postMessage({sa:"home"})` an die Startseite (schließt den Frame); andere Seiten der Site (Profil) ersetzen das ganze Fenster
  (`shared/kit.js`). Spiel-Server und Startseite dürfen jederzeit neu starten: Clients verbinden sich neu, Parteien liegen in
  `PARTY_STORE`.
- **Playtest (alle Spiele im Browser):** `scripts/e2e/playtest` startet in Docker einen Teststack (`playtest-stack.sh`: Hub auf 18000, jedes Spiel ab 18100,
  `NODE_ENV=test`, schneller Computer, `PLAYTEST_AUTOPLAY=1` lässt den Computer alle Plätze spielen). Pro Spiel legt `playtest.js` über den Socket einen Raum mit Host und
  Computer an, lässt eine Zuschauer-Seite die ganze Runde verfolgen (kein JavaScript-Fehler, der Tisch ändert sich, das Ergebnisfenster mit „Zurück“ erscheint; der Host bleibt verbunden,
  bis das Ergebnis gesehen wurde, sonst wäre ein kurzes Spiel schon wieder im Warteraum) und startet danach das Spiel im Einzelspieler-Bildschirm: Das Menü muss auf- und zugehen, dann spielt der
  Computer die Runde für alle zu Ende und „Nächste Runde“ bzw. „Revanche“ muss eine neue starten. Geht das bei einem Spiel nicht, steht es als `NOTE` in der Zeile.
  Ergebnis pro Spiel: ok, WARN (kein Ergebnisfenster in `T` Sekunden, z. B. langsame Spiele wie Kniffel oder Activity, in dem der Computer allein nicht weiterkommt) oder FAIL.
  Zwei Läufe nebeneinander: `STACK_NAME`, `HUB_PORT`, `GAME_PORT` (`scripts/e2e/lib.sh`).
  Läuft in der CI als Job `playtest`. Screenshots landen in `/tmp/playtest` (`SHOTS=…`).
- **Absicherung:** `start/test/proxy.test.js` (Proxy: Pfade, Header, interne Endpunkte gesperrt, WebSocket nur `/ws` laufender Spiele,
  kaputte/abgebrochene Verbindungen, Spiel-Server stirbt mitten in der Antwort), `scripts/e2e/run` (zwei Browser durch den ganzen Party-Ablauf;
  startet einen eigenen lokalen Teststack, mit `BASE=…` läuft er gegen einen schon laufenden eigenen) und `scripts/e2e/run-chaos` (Neustart von Spiel-Server und
  Startseite mitten in der Party; läuft nur mit ausdrücklich genannten `BASE`, `GAME_CONTAINER` und `HUB_CONTAINER` einer Testinstanz). `scripts/check-games` meldet
  absolute Pfade, falsche `games.json`-`url` und fehlendes `HUB_URL`.
- **Jedes Mitglied hat ein Ticket (nie „Zuschauer aus unbekanntem Grund“):** Die Party schickt keine Sitz-Geheimnisse mehr herum. Jedes
  Mitglied bekommt im Party-Zustand `game.params = {pr: RAUM, pt: TICKET}`. Das Ticket ist `base64url(JSON{room,id,name,avatar,color,exp}).HMAC`
  (SHA-256 mit `PARTY_SECRET`), das Spiel prüft es selbst (`verifyTicket`/`partyJoin` in `shared/room-server.js`, Nachricht `{t:"partyjoin"}`):
  dieselbe Person (Zuordnung per `id`, dann Name) bekommt immer denselben Sitz, ein Neuer einen freien (läuft eine Runde: wartet in der
  Lobby), sonst Zuschauen oder `{t:"left", reason:"full"}`; gefälscht/abgelaufen ist `reason:"ticket"`. Es gibt kein `claim`/`reseat`/„pending“ und
  kein `/party-seat` mehr. `/party-status` (alle 4 s) liefert nur noch, wer wo ist: mit `pid` (die Party-`id` des Sitzes), denn der Sitz behält seinen Namen, auch wenn sich jemand in der Party umbenennt. Wer seine Seite noch lädt, steht
  30 s als `loading` in der Spielerliste (Start wartet, `partyAt`/`LOADING_MS`).
  **Bereit gibt es nur in der Lobby des Spiels** (nicht im Party-Menü): Beim Start kommen alle mit, die da sind.
- **Rückmeldung des Spiels:** Das Spiel im Frame meldet `postMessage({sa:"game", ev:"in"|"fail", …})` (`shared/room-ui.js`).
  Ohne „in“ binnen 15 s oder bei „fail“ lädt die Startseite das Spiel neu (3 Versuche, dann
  Fehlerbox mit Grund; bei „voll“, „Name vergeben“, „entfernt“ oder „Ticket“ sofort die Fehlerbox). Ein neu geladener Tab springt selbst zurück ins offene Spiel; wer das Spiel absichtlich schließt, wird nicht
  zurückgeholt (die Markierung setzt nur das absichtliche Schließen). Tests: `scripts/e2e/run seats.js` und `lobby.js` (spät dazu, mitten im Spiel, Reload, volles Spiel, Rückkehr, ladende Mitspieler), `viergewinnt/test/ticket.test.js` (Ticket gegen echten Socket).
- **Start nur durch den Host, alle kommen mit:** Der Host startet mit „Spielen“ auf einer Spielkarte (die Zahl daran zeigt, wie viele mitkommen): ins Spiel geholt werden
  **der Host und alle, die da sind** (`launch` in `start/party.js`); wer später in die Party kommt, ist mit seinem Ticket auch gleich im Raum. Im Warteraum des Spiels startet nichts
  von selbst, auch nicht, wenn alle bereit sind oder jemand die Verbindung verliert: nur „Starten“ des Hosts (`start`, mit den
  Bereiten und dem Host). Test: `scripts/e2e/run seats.js` (Szenarien 1, 7).
- **Rauswerfen aus der Party** (× in der Party-Leiste, `act {t:"kick"}`) nimmt die Person auch aus dem laufenden Raum, über denselben Weg wie das Admin-Panel (`/party-admin`):
  im Spiel übernimmt der Computer den Platz, für ein paar Minuten lässt der Raum sie auch mit dem alten Ticket nicht wieder herein.
- **Deploy ohne Rauswurf:** `scripts/deploy-all` (auch `~/deploy-all.sh`) baut alle Spiele aus `start/games.json` und zuletzt den Hub neu.
  Ein Spiel-Server mit Leuten im Raum (`/info` → `active`) wird erst neu gestartet, wenn die Räume leer sind (`WAIT`, Standard 600 s;
  `WAIT=0` sofort), damit niemand mitten in einer Runde rausfliegt. Einzelne Spiele: `scripts/deploy-all uno maedn`. Schlägt eines fehl, laufen die anderen
  weiter; am Ende stehen die Fehlschläge in einer Zeile `FAILED: …` und der Exit-Code ist 1.
- **Weitere Browser-Tests:** `scripts/e2e/run start.js` (Startbildschirm und Warteraum: „Mit Freunden“, Bereit, abwesend, Anstupsen, Host-Wechsel, gemerkte Einstellungen, Kicken, Bannen), `scripts/e2e/run rounds.js` (Rundenende in 8 Spielen, bei denen Aufgeben das Spiel beendet),
  `scripts/e2e/run mobile.js` (Handy-Emulation: Verbindungsabbruch, eingefrorener Tab, Zurück-Taste, Querformat). Hangman, Sudoku,
  Schiffe, Activity und die Spiele ohne Aufgeben-Funktion sind dort nicht dabei; für alle gilt die statische Prüfung in `check-games`
  (Weg zurück in den Warteraum). Alle laufen gegen den lokalen Teststack, nie gegen eine Instanz, auf der Leute spielen (`AGENTS.md`).
- **Wächter:** `scripts/canary.js` prüft in rund einer Sekunde den ganzen Weg (Hub, alle Spiele aus `games.json` durch den Proxy, Party anlegen/beitreten/starten, Plätze per
  Ticket über den WebSocket des Spiels, Nachzügler; mit `PUBLIC=…` auch die öffentliche Adresse, mit `OLD=…` die Weiterleitung einer alten Subdomain) und gibt eine
  JSON-Zeile aus, Exit 1 bei einem Fehler (mit dem Schritt). `scripts/canary-run` ist die Cron-Hülle des Betreibers für den eigenen Server (Hub auf Port 8090): meldet nur beim Wechsel ok ↔ kaputt
  per ntfy (`NTFY_URL`), sonst nur Log. Beispiel: `*/10 * * * * NTFY_URL=http://127.0.0.1:8200/<thema> PUBLIC=https://<adresse> ~/apps/spieleabend/scripts/canary-run`.
- **Robustheit gegen kaputte Eingaben und wildes Kommen und Gehen:** `scripts/fuzz-engines.js` wirft für jede Engine (über den echten
  Server des Spiels) tausende kaputte Aktionen (falsche Typen, `__proto__`, riesige Zahlen, unbekannte Aktionen, falsche Spieler) und
  Müll-Nachrichten auf den Socket: `act`/`view`/`tick` dürfen nie werfen, eine abgelehnte Aktion darf nichts Bestehendes ändern, der
  Zustand bleibt speicherbar und für jeden Platz darstellbar, der Computer kann weiterspielen, der Server antwortet weiter.
  `scripts/fuzz-rooms.js` lässt mehrere Verbindungen zufällig erstellen, beitreten, wiederverbinden, gehen, kicken, aufgeben, zurück
  in den Warteraum, abbrechen und prüft nach jedem Schritt die Raum-Invarianten (Namen eindeutig, Host ist ein Mensch, Mitglied i = Platz i
  solange ein Spiel existiert, keine Verbindung an einem toten Raum). Beide laufen in der CI (`fuzz`); `SEED=…` und `FUZZ_ITER=…`/`STEPS=…`.
  Gefunden und behoben damit: eine WebSocket-Nachricht über 8 KB brachte den ganzen Spiel-Server zum Absturz (kein `error`-Handler);
  wer nach dem Spielende zurück in den Warteraum ging und dann ging, verschob die Plätze der anderen; ein Computer als Stellvertreter des
  Hosts blieb Host (Raum ohne Starter); Zuschauer hingen an einem Raum, dessen letzte Person gegangen war.
- **Beitritt:** Räume entstehen über die Party. `create` und `join` per Code und Name sind in Produktion aus (`OPEN_ROOMS`, Standard an nur
  ohne `NODE_ENV=production`); in einem Party-Raum geht Beitreten ohnehin nur über die Plätze der Party (nur Zuschauen per Code ist offen).
  Namen werden im Spiel-Server genauso bereinigt wie in der Party (unsichtbare Zeichen raus), ein Name kann also keinen anderen nachahmen.
- **Spielregeln im Dauerlauf:** `scripts/sim-games.js` lässt Computer ganze Spiele auf dem echten Server jedes Spiels zu Ende spielen, auf einer
  100-fach schnelleren Uhr (Timer, Fristen und `Date.now` zusammen) mit festem Zufall (`SEED`), je `RUNS` Spiele, `PLAYERS` Spieler. Ein Spiel fällt
  durch, wenn es hängen bleibt, ohne gültigen Sieger endet, in einem Timer wirft, nie endet oder eine Regel bricht: keine Karte doppelt oder
  verloren (Uno, Phase 10), NaN/Unendlich im Zustand, Poker-Chips (Summe bleibt), Rummikub-Steine (106, jeder einmal), Catan-Rohstoffe (nie mehr
  als 19 in den Händen), Monopoly-Häuser/Hotels, Carcassonne-Figuren (7) und Plättchen, Machi-Koro-Karten. Der Mensch am Platz 0 wird dabei
  wie ein ausgestiegener Spieler durch einen Computer ersetzt. Gefunden damit: Verlässt jemand in **Schiffe** die Aufstellung, platzierte
  der Stellvertreter nie seine Flotte und alle warteten ewig (`botPlan` in `schiffe/server.js`; ein `botPlan` darf `"default"`
  zurückgeben und überlässt den Normalfall dem Server). Läuft auch in der CI (`simulate`).
- **Breite Bildschirme:** Startbildschirm und Warteraum der Spiele sind eine zentrierte Ansicht, das Bild wächst mit dem Fenster; die Startseite bekommt mit der Breite mehr Spalten (4 ab 1350 px, 5 ab 1800 px, 6 ab 2300 px, die letzte Reihe bleibt mittig). Schiffe wächst mit dem Fenster (`--appw`/`--dockw`, Boards bis 780 px, bei Gleichstand nebeneinander statt untereinander).
- **Seitenleisten (`start/public/sidebar.js`, `window.Sidebars`):** Ein wiederverwendbarer Baustein für Seitenleisten, die wie der Chat ein- und
  ausklappen. `Sidebars.add(aside, { key, tab, home, game })` legt eine Leiste an (`.open()/.close()/.toggle()/.badge(text)`). Handy
  (< 900 px): nichts passiert, die Leisten sind normale Blöcke in der Seite. Ab 900 px sind sie ein- und ausklappbar, mit Randreiter
  (`.sbtab`) und Zahl-Abzeichen: ab 1350 px **angedockt** (die Mitte schrumpft), dazwischen **überlagernd** mit Hintergrund, Esc und Klick
  daneben schließen. Der Zustand wird je Kontext gemerkt (`home` = Übersicht, `game` = laufendes Spiel); ohne eigene Wahl sind sie in der
  Übersicht offen (wenn Platz ist) und im Spiel zu. Auf der Startseite links die Party, rechts „Du“ und Einstellungen (Ton, weniger
  Bewegung, Kontrast, Vibration). Weil jedes Spiel im Frame der Startseite läuft (`#stage` in der Mitte), haben **alle Spiele und Lobbys**
  die Leisten, ohne dass ein Spiel etwas tun muss; die Frame-Breite folgt dem Öffnen und Schließen. Die Spielekacheln richten ihre Spalten
  nach der Breite der Mitte (`@container centre`), nicht nach dem Fenster. Test: `scripts/e2e/run sidebars.js`.
- **Lobby im Hub (Brücke Spiel ↔ Startseite):** Läuft ein Spiel im Frame der Startseite, sprechen beide per `postMessage` (`shared/room-ui.js` ↔
  `start/public/index.html`). Das Spiel meldet `hi`, `room` (Phase Warteraum/Spiel, Mitglieder mit Bereit), `chat` (die letzten Zeilen), `look` (Größen des Tischs) und `result`;
  die Startseite antwortet mit `mode` (Seitenleisten ja/nein), `sync` und `chat` (Text senden). Mit Seitenleisten (`.in-sidebars` auf `<html>`)
  entfallen in der Lobby die Spielerliste, der Party-Code-Kasten und das eigene Chatfeld (sie stecken links in der Party-Leiste und rechts im
  Chat, der dort neben „Du“ als Reiter erscheint, mit Zähler am Randreiter); die Lobby ist eine mittige Spalte mit den Einstellungen, den
  Computer-Gegnern und „Zurück zur Party“. „Bereit“ der Lobby erscheint als Haken in der Party-Liste (aus `room`), und die Party-Leiste bietet
  kein „Zurück ins Spiel“ an, solange man in diesem Spiel ist. Auf dem Handy bleibt alles im Spiel selbst.
- **Farbe pro Spiel (`--game-tint`):** Jedes Spiel setzt in seinem `:root` `--game-tint:#rrggbb` (dieselbe Farbe wie die Bannerfarbe seiner Karte,
  `TINT` in `start/public/index.html`; der Checker vergleicht beide, `scripts/new-game` trägt sie ein). `shared/kit.css` macht daraus ein weiches Leuchten oben im Spiel und die Farbe hinter dem Bild von
  Startbildschirm und Warteraum. `check-games` verlangt die Variable. Große Fenster: Spiele mit kleiner Spielfläche (Sudoku, Skip-Bo, Rummikub, Exploding Kittens,
  Galgenmännchen) skalieren ihre Größen ab 1300 × 820 px mit der Fensterhöhe (`vh`).
- Offen/bewusst nicht gemacht: alle Spielserver in einen Prozess zusammenlegen (großer Umbau, kein akuter Nutzen); die Tunnel-Einträge
  und DNS-Records der alten Subdomains bleiben vorerst, solange alte Links in Umlauf sind (sie leiten nur noch um).

## Grundprinzip

Jedes Spiel läuft auf zwei Arten, ohne Kontowechsel dazwischen:

- **„Jeder sein Handy“ (Mehrspieler)**: einer erstellt online einen Raum
  (4-Buchstaben-Code + QR, oder über die Party der Startseite), die anderen
  treten bei. Braucht den Node-Server.
- **Einzelspieler**: allein gegen Computer-Gegner, läuft komplett im Browser,
  sogar offline (Service Worker). Ein Spiel, das auch allein Spaß macht (Sudoku),
  erlaubt null Gegner (`HomeUI({ min: 0 })`).

Ein „Ein Handy für alle“-Modus (Hot-Seat mit Übergabe-Bildschirmen) existiert
nicht mehr und wird nicht neu gebaut.

Beide Modi teilen sich dieselbe Spiellogik (`public/game.js`, reines JS ohne
DOM-Zugriff, läuft identisch im Browser wie im Server) und denselben
Renderer (`public/app.js`). Aus der Engine kommt **alles**, was die Regeln
betrifft, auch das Bot-Timing (`Game.botPlan`, s. „Bots & Zug-Timer“);
`app.js` und `server.js` enthalten keine Spielregeln.

## Design-System

**Gemeinsamer Teil im Browser (`shared/`, von jedem Spiel-Server mit ausgeliefert):**

| Datei | Inhalt |
|---|---|
| `kit.css` | Basis-Palette, die acht Tisch-Designs (Nacht, Schwarz, Filz, Ozean, Hell, Blüte, Vulkan, Minze) (nur Basisfarben) und alle Bausteine, die überall gleich aussehen (Knöpfe-Grundlagen, Felder, Panels, Segmente, Toggles, Toast, Avatar-Raster, Reaktionsblasen, Konfetti, Startseiten-Link …) |
| `kit.js` | `window.Spieleabend`: `store`, `look()` (Design + Größe inkl. `?table=`-Übernahme, `LOOK.render()`/`.apply()`/`.get()`), `identity()` (Profil + `?name=`/`?av=`), `pickerHTML()`, `profile`, `toast`, `confetti`, `showBubble`, `sortToggle()`/`sortToggleHTML()` (Sortier-Schalter 123 / Regenbogen für Kartenhände), Startseiten-Link im WLAN |
| `avatars.js` / `progress.js` / `profile.js` | Avatare (gezeichnet) und Farben; Level, XP, Coins und Katalog der Kosmetik; Profil mit Statistik (s. „Profil, Avatar & Statistik“ und „Level, XP, Coins & Kosmetik“) |
| `room-ui.css` / `room-ui.js` | Warteraum und Spielmenü (s. u.) |
| `cards.css` / `cards.js` | Kartentisch-Mechanik für alle Kartenspiele (s. „Karten: `shared/cards.js`“) |
| `audio.js` | Aufnahmen, Musik und Umgebung für Spiele mit eigenem Ton (Minigolf, Würmer), geschnitten mit `scripts/sounds.js` (Notiz `audio`) |

Reihenfolge in `index.html`: `kit.css`, `room-ui.css`, dann der eigene `<style>` (Spielfarben
und alles Spielspezifische, darf gemeinsame Regeln überschreiben); Scripts `kit.js`,
`room-ui.js`, `game.js`, `app.js`. Eine CSS-Regel gehört nur dann nach `kit.css`, wenn
sie in allen Spielen gleich ist **und** keine Spielregel sie durch die neue Reihenfolge
überschreiben würde (Beispiel: `.btn-primary` bleibt im Spiel, weil das Basis-`.btn` pro
Spiel verschieden ist). Die Abschnitte unten beschreiben die Konventionen; die Code-Beispiele
stehen so in `shared/kit.*`.

**Karten: `shared/cards.js` (`window.Cards`).** Wie eine Karte aussieht und was erlaubt ist, bleibt im Spiel; Ziehen und
Fliegen steckt im Modul (`<link href="cards.css">` nach `room-ui.css`, `<script src="cards.js">` nach `home-ui.js`):

- `Cards.dnd({ root, grab, target, drop, onStart, onEnd, tap })`: Maus und Touch, Geist unter dem Finger, Ablageziele
  mit `.cd-over` (liegt darüber) und Rückschnappen, wenn `drop` `false` liefert. `grab(e)` liefert `{ el, … }` oder `null`,
  `target(unterDemFinger, quelle)` liefert `{ el, ok, … }`, `drop(quelle, ziel, rect)` führt den Zug aus (`rect` = wo die Karte
  losgelassen wurde, dort startet der Flug). `tap(e)` ist der Klick, der *nicht* das Ende eines Zuges war. Das Spiel
  markiert mögliche Ziele mit `.cd-drop` und ruft am Anfang von `render()` `dnd.defer()` auf, damit ein Neuzeichnen nicht
  mitten im Ziehen die Karte wegnimmt (`onEnd(true)` = jetzt nachholen; `onEnd(dirty, quelle, { started, dropped })` kommt
  nach jedem Druck, auch nach Tipp und Abbruch). Weitere Optionen: `slop`, `canStart(quelle, dx, dy)` (`false` = Druck
  aufgeben, z. B. Wischen zum Scrollen), `release(quelle, e, { started, ms, dist, t })` (`true` = war ein Tipp), `tilt`,
  `strip`. Zeiger-Events werden zusätzlich am gedrückten Element abgehört (iOS), `dnd.busy` / `dnd.since` helfen beim Ignorieren
  von Klicks und Neuzeichnen.
- `Cards.fly({ rect, html, flip, to | frames, dur, delay, hide })`: eine einzelne Karte in der Luft, optional mit echter
  Drehung (`flip` = Rückseite → Vorderseite), Vorlage für eigene Flugbahnen (`frames`); `flights` baut darauf auf.
- `Cards.flights({ resolve, off, onLand })`: `add({ src, dst, html, delay, dur, flipTo, sweep })` beim Verarbeiten der
  Events, `run()` nach dem Neuzeichnen, `hide()` nach jedem Neuzeichnen. `resolve(dst)` liefert `{ rect, hide }`; die
  Zielkarte bleibt unsichtbar, bis der Flug gelandet ist. `prefers-reduced-motion` ist eingebaut.
- `Cards.cascade(n, { fmax, room })` für Stapel, deren Karten nach unten überlappen (`.cd-pile` mit `--i/--f/--H`).
- Muster: `skipbo/public/app.js`. Antippen als Alternative zum Ziehen bleibt Sache des Spiels (`tap`).

**Startbildschirm und Warteraum** sind **eine** Ansicht (`StartView` in `room-ui.js`, Aussehen in `room-ui.css` unter „start screen and waiting room“):
Bild, Titel, Mitspieler, ein großer Knopf, darunter eine Zeile mit den Einstellungen. Alles andere liegt einen Tipp dahinter.

- **Pro Spiel** steht in `#home` nur `h1` und `<template data-slot="scene">` (ein `<svg viewBox="0 0 1200 420">` ohne Text-Erklärungen; das Wichtige zwischen x = 370 und 830, der Rand
  fällt am Handy weg), `data-slot="settings"` und selten `data-slot="main"` (die **eine** Einstellung, die immer sichtbar ist, z. B. die Schwierigkeit bei Sudoku). In `#lobby` genauso `settings`/`main`.
- **Einstellungen** bleiben einfache Paare aus `.label` und `.seg`. Attribute an der `.seg`: `data-as="slider"` für Zeiten, `data-as="stepper"` für kleine Zahlen (beide drücken die versteckten Knöpfe,
  `app.js` merkt davon nichts), `data-unit="s"`, `data-sum="{} Runden"` für die Zusammenfassung (`-` = nicht nennen). Die Zeile nennt höchstens drei Einstellungen und die Zahl der Hausregeln.
- **Plätze** (`#members`, `#homeSeats`): grüner Ring = bereit, gestrichelt = noch nicht, grau = weg oder abwesend, Krone = Host. Computer heißen mit dem letzten Wort ihres Namens. Ab sechs Leuten zwei Reihen
  im selben Platz, damit nichts springt.
- **Abwesend:** Nach 5 Minuten ohne Eingabe oder im Hintergrund schickt der Client `{t:"away", on}`, die nächste Berührung nimmt es zurück (`member.away`). Es ändert nur das Aussehen: Wer bereit ist, spielt mit.
- **Tipp auf eine Person** (`#memberSheet`): alle dürfen anstupsen (`{t:"poke", i, name}`, alle 10 s) und das Profil ansehen, der Host auch übergeben (`{t:"host", i, name}`), kicken und bannen
  (`{t:"kick", i, name, ban}`, zweimal tippen). `name` geht mit, damit eine inzwischen verschobene Liste nie den Falschen trifft.
- **Die Party folgt dem Raum:** `/party-status` meldet `host` und `bans`, `followRoom` in `start/party.js` übernimmt beides (alle 4 s). Umgekehrt sagt die Party dem Raum mit `{t:"host"}` Bescheid, wenn sie den Host
  wechselt. Ein Bann gilt für die ganze Party (Name und Mitglieds-ID, keine IP: Leute im selben WLAN teilen sich eine); der Host hebt ihn unter „Einladen“ auf (`{t:"unban", name}`).
- **Gemerkte Einstellungen:** `RoomUI` merkt sich die letzten `settings`/`rules`/`goal`/`botLevel`-Nachrichten des Hosts pro Spiel (`<onlineKey>.cfg`) und schickt sie in einem frischen Raum (`fresh` im
  Raum-Update) wieder. „Zurücksetzen“ löscht sie und schickt `{t:"defaults"}`. Allein merkt sich jedes Spiel seine Werte selbst, `HomeUI` weiß, welche Schlüssel das waren.
- **„Mit Freunden“** schickt der Startseite `{sa:"game", ev:"party", make|join}`: Sie legt die Party an und öffnet gleich den Warteraum dieses Spiels. Ohne Rahmen (Handy) geht es über `/?mit=<spiel>`.
- „Einladen“ öffnet `#shareSheet` (QR, Code, Teilen-Knopf; Link `?party=CODE`). Der QR kommt aus `/vendor/qrcode.js` (Game-Server: npm `qrcode-generator`; Startseite: Kopie in `start/public/vendor/`).

**Startseite (`start/public/index.html`):** eigenes Layout und CSS (kein `kit.css`/`kit.js`); aus `shared/` kommen `avatars.js`, `progress.js`, `profile.js`,
`skins.js`, `skins.css` und `fonts.css`. Alles liegt auf einer Mittelachse: Titel, darunter „Du“
(Design-Auswahl) und Party nebeneinander (ab 900 px, sonst untereinander), darunter Suche und das Raster der Spiele (3 Spalten bei 1240 px).
Jede Spielkachel ist eine Karte: Banner in der Spielfarbe (`--tint`) mit großem Icon, Marken (Spiel des Tages, Neu, Zuletzt gespielt) und
Favoriten-Stern darauf, darunter Name, Spielerzahl/Online-Status, Beschreibung und ein breiter „Spielen“-Knopf (in einer Party ersetzt
von „Spielen (n)“ für den Host), Regeln/Tutorial als Links. Keine Kategorie-Chips mehr (`tags` gibt es in `games.json` nicht mehr).
Begrüßung mit Statistik-Zeile und „Neuer Erfolg“-Hinweis (`#hello`/`#newAch`, vergleicht mit localStorage `spieleabend.achseen`,
das `profile.html` beim Öffnen setzt), Party-Größe sortiert passende Spiele nach oben und gruppiert zu kleine/volle darunter (Bereich aus `players` in `games.json`, live bei Beitritt/Austritt), „Neu“-Marke für
Spiele mit `added` (YYYY-MM-DD) der letzten 14 Tage, solange sie nicht gespielt wurden, Skeleton-Karten bis `games.json`
geladen ist.
`start/public/achievements.js` (`window.SAAch.list({stats, games, activity})`) ist die einzige Quelle der Erfolge
(Startseite und Profil). Name, Avatar und alles Kaufbare ändert man nur in `profile.html` („Shop & Aussehen“); die Karte in der Seitenleiste zeigt sie bloß an.
Wer noch keinen Namen hat, muss zuerst im Dialog `#welcome` ein Profil anlegen (nicht wegklickbar, auch bei Einladungslinks).

### Farben & Schrift (`public/index.html`, `<style>`-Block oben)

Jedes Spiel definiert dieselbe Basis-Palette in `:root{}` und ergänzt nur
spiel-eigene Variablen (Schiffe: `--sea`/`--hull`/`--wreck`, Würfelpoker:
`--felt`/`--ivory`/`--pip`, Vier gewinnt: `--frame`/`--hole`, Mensch ärgere dich nicht: `--board`/`--spot`/`--c0`…`--c7`, …):

```css
:root{
  color-scheme: dark;
  --bg:#1a1426; --bg2:#231a33; --surface:#2b2140; --line:#3d3057;
  --text:#f4effb; --muted:#a99cc2;
  --red:#e0393e; --yellow:#f2c230; --green:#2fa35b; --blue:#2d6fd6;
  --accent:#f2c230; --scrim:rgba(15,10,22,.86); --cs:1;
  --display:"Bowlby One", "Arial Black", Impact, system-ui, sans-serif;
  --ui:"Figtree", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
}
```

`--cs` ist die Kartengröße/Würfelgröße/Feldgröße-Skalierung (aus dem
Aussehen-Menü, s.u.) — jedes Spiel multipliziert seine Spielelement-Größe
damit.

### Tisch-Designs (`TABLES` in `shared/kit.js`)

Acht Grund-Designs hat jeder, in dieser Reihenfolge und mit diesen Farben; dazu kommen sechs, die ein Level freischaltet, und die aus dem Shop (`SHOP.table` in `progress.js`):

```js
const TABLES = [["night", "Nacht", "#1a1426"], ["schwarz", "Schwarz", "#050507"], ["felt", "Filz", "#15372a"], ["ocean", "Ozean", "#15243a"], ["light", "Hell", "#eceff5"], ["blossom", "Blüte", "#f7c6d9"], ["vulkan", "Vulkan", "#301c17"], ["mint", "Minze", "#dff3ea"], /* … sunset, aurora, desert, space, arcade, cherry mit Level */];
```

„Nacht“ ist der Default (kein `data-table`-Attribut nötig). Für die anderen
überschreibt `:root[data-table="X"]{...}` dieselben Variablennamen wie
oben, plus die spiel-eigenen:

```css
:root[data-table="felt"]{--bg:#0f2a1f;--bg2:#15372a;--surface:#1c4636;--line:#2b5c48;--text:#eef7f1;--muted:#9cc3b1; /* + spieleigene Vars */}
:root[data-table="ocean"]{--bg:#0e1a2b;--bg2:#15243a;--surface:#1c3050;--line:#2b4468;--text:#eef3fb;--muted:#9fb4d3; /* + spieleigene Vars */}
:root[data-table="light"]{color-scheme:light;--bg:#eceff5;--bg2:#ffffff;--surface:#e2e7f0;--line:#cbd3e1;--text:#1b2030;--muted:#5b6479; /* + spieleigene Vars */}
:root[data-table="blossom"]{color-scheme:light;--bg:#fbe3ec;--bg2:#fff6f9;--surface:#f7d4e1;--line:#eebfd0;--text:#3a1a2b;--muted:#8b5a70;--scrim:rgba(251,227,236,.92); /* + spieleigene Vars, pastellig */}
:root[data-table="vulkan"]{--bg:#241512;--bg2:#301c17;--surface:#3d241d;--line:#583229;--text:#fbeee8;--muted:#cfa89a;--scrim:rgba(24,10,7,.86); /* + spieleigene Vars, dunkel-warm */}
:root[data-table="mint"]{color-scheme:light; /* helle Minz-Palette, s. kit.css; + spieleigene Vars, pastellig */}
```

„Blüte“ ist ein helles Pastell-Pink-Theme und folgt „Hell“ Regel für Regel:
jede `[data-table="light"]`-Regel (auch Zusatzregeln wie Unos
`.card-back::after`) bekommt eine `[data-table="blossom"]`-Schwester. Die
spiel-eigenen Farben werden dabei pastellig umgefärbt statt übernommen
(z. B. Meer lavendel `--sea:#e6d9f4`, Vier-gewinnt-Rahmen rosa
`--frame:#e27fa4`, Brett `--board:#fff1f5`, Filz `--felt:#f5d5e2`). `--accent`
bleibt Gelb, weil die Primär-Buttons einen fest gelben Schatten haben.

Die Design-Buttons im Spiel liegen in `<div class="seg tables">` mit
`.look .seg.tables{grid-template-columns:repeat(auto-fit,minmax(84px,1fr))}`,
damit viele Optionen auf schmalen Handys umbrechen statt
rauszulaufen.

Im JS (`app.js`, Abschnitt „look“):

```js
let look = Object.assign({ table: "night", size: "1" }, store.get(K.look) || {});
function applyLook() {
  const root = document.documentElement, t = TABLES.find((x) => x[0] === look.table) || TABLES[0];
  if (t[0] === "night") delete root.dataset.table; else root.dataset.table = t[0];
  root.style.setProperty("--cs", look.size);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", getComputedStyle(root).getPropertyValue("--bg").trim() || t[2]);
}
```

Ausgewählt wird das im Einstellungen-Sheet (`id="lookSettings"`, s. u.); `renderLook()` befüllt es mit den Tisch- und Größen-Buttons.

**Design-Übernahme von der Startseite:** `games.cool-kidz.net` hat oben
rechts denselben Tisch-Picker und hängt die Wahl als `?table=<id>` an jeden
„Spielen“/„Beitreten“-Link. Jedes Spiel liest das beim Laden aus, bevor
`applyLook()` läuft, übernimmt es dauerhaft in sein eigenes `localStorage`
und räumt den Parameter aus der URL, ohne einen gleichzeitigen `?r=CODE`
(Raum-Beitritt) zu zerstören:

```js
let look = Object.assign({ table: "night", size: "1" }, store.get(K.look) || {});
{
  // came here from the games.cool-kidz.net start page with a design already picked there
  const params = new URLSearchParams(location.search), qTable = params.get("table");
  if (qTable && TABLES.some((x) => x[0] === qTable)) {
    look.table = qTable; store.set(K.look, look);
    params.delete("table");
    history.replaceState(null, "", location.pathname + (params.toString() ? `?${params}` : ""));
  }
}
function applyLook() { /* … */ }
```

Dieser Block steht **direkt nach** der `let look = …`-Zeile und **vor** dem
ersten `applyLook()`-Aufruf, damit kein falsches Design kurz aufblitzt.

### Profil, Avatar & Statistik (`shared/avatars.js`, `shared/profile.js`)

**Ein Profil pro Browser, in allen Spielen gleich:** Name, Avatar, Farbe und Statistik.

- `shared/avatars.js` (UMD): `AVATARS` (36 gezeichnete SVG-Avatare in fünf Sets), `LIST`, `FREE`, `BOT`, `upgrade()`, `COLORS`
  (12 Hex-Farben, nur diese werden akzeptiert), `isColor()`. Ein Avatar ist **ein Zeichen aus dem privaten Unicode-Bereich**
  (ab U+E100, neue nur hinten anhängen). Die Datei legt im Browser per MutationObserver das Bild darüber (`<sa-av>`), Spiele
  schreiben `p.avatar` also weiter als Text; in `<option>`, Canvas, SVG-Text und System-Benachrichtigungen geht das nicht.
  Freischaltung: Tierbande frei, Monster per Level, Mecha/Pixel/Neon im Shop (`SHOP.avatar` in `progress.js`).
  `upgrade()` stellt alte Emoji-Profile um. **Form, Rahmen, Hut** sind getrennte Plätze (`eq.shape/frame/hat`): die Umrisse stehen als
  Punktlisten in `skins.js` (`SHAPES`), jeder Rahmen (`FRAMES`) wird entlang dieser Punkte gezeichnet, passt also auf jede Form.
  Eine neue Form braucht nur ihre Punkte, ein neuer Rahmen nur eine Funktion.
  Jedes `game.js` liest `AVATARS` von dort
  (`require("../../shared/avatars.js")` bzw. `self.SAAvatars`); der Server liefert die Datei neben `kit.js` aus.
- `shared/profile.js`: `window.SAProfile` mit `get()`, `set(patch)`, `onChange()`, `result(spiel, schlüssel, {won, draw, online})`,
  `importLegacy()`, `reset(spiel?)`, `resetAll()`. Form: `{v:1, name, av, col, u, stats:{spiel:{g,w,d,cs,bs,og,ow,k,i}}}`.
- **Speicherort:** Cookie `sa_profile` mit `Domain=.cool-kidz.net` (gilt für alle Spiel-Subdomains und die Startseite)
  plus Spiegel in localStorage `spieleabend.profile`; der neuere Zeitstempel `u` gewinnt. Auf anderen Hosts (IP im WLAN) ist es host-bezogen.
- `kit.js`: `identity()` nimmt `?name=`/`?av=` (Vorrang), sonst das Profil; das `#myName`-Feld schreibt ins Profil.
  `pickerHTML()` zeigt Farbwahl (`.avcols`) und Avatar-Raster (`.avgrid`) – nur auf Startseite und Profil.
- **Farbe** geht als validierter Hex-Wert mit `create`/`join` und dem Party-Ticket zum Server (`colorOf()` in `room-server.js`) und
  steht in `members`, Chat, Zuschauer- und Party-Daten. Sie erscheint in Warteraum, Chat, Party-Liste und Profil, nicht auf den Spielplaketten.
- **Krönchen** 👑 (`.avc.crown::after`) trägt der Host in Warteraum und Party-Liste.
- **Statistik:** jedes Spiel meldet beendete Partien über `Spieleabend.profile.result()` (Spiele mit Runden nur bei `last.over`);
  die alte Bilanz eines Browsers wird einmal per `importLegacy()` (nach Name) übernommen. Die Spielstartseite verlinkt
  nur noch auf `profile.html` der Startseite (`data-start-link="profile.html"`).
- **Startseite:** `start/public/profile.html` (Bearbeiten, Summen, Statistik je Spiel, Zurücksetzen mit Doppel-Tipp).
  Es gibt nur eine Quelle: `shared/`. Der Startseiten-Server liefert `/avatars.js`, `/progress.js`, `/profile.js`, `/skins.js`, `/skins.css`, `/fonts.css` und `/fonts/` direkt daraus aus
  (`SHARED_DIR`, sonst `start/shared`, sonst `../shared`). Das Image baut deshalb wie die Spiele aus dem Repo-Root
  (`start/Dockerfile` kopiert sie nach `/app/shared`, `docker-compose.yml` mountet `../shared` live).
  `start/test/profile.test.js` und `server.test.js` stellen sicher, dass es keine Kopie in `start/public/` gibt.
- **Der Ergebnis-Schlüssel beginnt mit der Nummer der Runde.** `profile.result(spiel, schlüssel, …)` zählt denselben Schlüssel nur einmal (Schutz vor doppeltem Zählen beim Neuladen). Der Rundenzähler
  taugt dafür nicht: Nach einer Revanche beginnt er wieder bei 1, und eine echte Partie würde nicht gezählt. Darum setzt die Engine in `newGame`/`startRound` genau einmal
  `S.uid = S.uid == null ? rand(1e6) : S.uid + 1`, `view()` schickt sie als `rid`, und der Schlüssel (auch der fürs Konfetti) ist `` `${V.rid}:…` ``. `check-games` prüft beides.

`#myName` hat überall `maxlength="18"`.

### Level, XP, Coins & Kosmetik (`shared/progress.js`, Teil von `shared/profile.js`)

Der Kern ohne Oberfläche; Profilseite, Shop und Skins stehen in den Phasen darunter (die Reihenfolge, in der sie gebaut wurden, alles ist fertig).

- **`shared/progress.js`** (UMD, im Browser `SAProgress`, serverseitig `require`bar): reine Funktionen und der Katalog, keine Speicherung.
  `CONFIG` enthält jede Balance-Zahl (XP pro Partie/Sieg, XP pro Level = 350, Coins, Seltenheits-Gewichte, Preise); nur dort ändern.
  Der Katalog: 60 Farben, 26 Texturen (Seltenheit c/r/e/l/m = gewöhnlich bis mythisch), 11 Schilder, 11 Schriften, 6 neue Tische (Level-Belohnungen)
  und Hüte, Rahmen, Avatar-Formen, Avatare und weitere Tische (Shop, kosten Coins). `levelOf`, `award`, `grant`, `draws`, `owned`, `clean`, `pick`, `buy`, `equip`, `migrate`.
- **Wann was freigeschaltet wird:** Level n → Farbe n+1 (zwei Farben zu Beginn); Level 5, 15 … 55 → Zufallstextur (gilt für Würfel *und* Karten, aus dem Seed
  der Person gezogen, nie doppelt); Level 10, 20 … 60 → eine frei gewählte Textur (nicht mythisch); Schilder, Schriften und Tische je nach `lv` im Katalog.
  Alles davon wird **abgeleitet**, nicht gespeichert (`owned(state)`): Statistik zurücksetzen nimmt kein Level weg. Gespeichert werden nur XP, Coins,
  Seed, die Wunschtexturen, die gekauften Shop-Dinge und was gerade getragen wird.
- **Zufall ist fest:** `draws(seed, level)` liefert bei gleichem Seed immer dasselbe. Neuladen oder ein Backup-Code würfelt nichts neu. Der Seed
  reist im Backup mit.
- **Speicherort:** eigener Cookie `sa_look` (Domain `.cool-kidz.net`) plus localStorage `spieleabend.look`, neuerer Zeitstempel `u` gewinnt, ca. 0,5 bis 1,2 KB.
  Er ist getrennt vom Profil-Cookie, weil dieser mit 4 KB schon knapp ist. `SAProfile.look()` / `level()` / `pendingLevel()` / `ackLevel()` /
  `pickTexture()` / `buy("hat:crown")` / `equip({...})` / `exportAll()`.
- **XP kommt aus `profile.result(game, key, { won, draw, online, place, players })`.** Der Ergebnis-Schlüssel schützt schon vor Doppelzählung. Online-Partie 30 XP,
  Sieg +25; gegen den Computer 10 und +8, höchstens 150 XP pro Tag; erste Partie des Tages +30, Tage in Folge +5 je Tag (bis 7). `place`/`players` sind
  optional: ein Spiel, das einen Platz kennt, gibt ihn mit, dann gibt es auch für Platz 2 und 3 etwas. Kein Spiel muss etwas ändern.
- **Bestehende Spieler:** beim ersten Aufruf wird das Level einmalig aus der alten Statistik berechnet (`migrate`), samt der Coins der erreichten Level.
  Das Fenster dazu liest `look().mig`.
- **Backup:** `exportAll()` hängt den Look als `lk` an das Profil; `importAll()` übernimmt ihn nur, wenn er nicht weniger XP hat als das Gerät.
- **Grenze:** Alles liegt im Browser und ist dort veränderbar (Cookie bearbeiten). Es gibt keine Konten und damit keine serverseitig beglaubigten XP.
  Für eine Runde unter Freunden gewollt. Eine Bestenliste bräuchte Server-Beglaubigung.
- Tests: `start/test/progress.test.js`.

**Phase 2: Profilseite, Shop, Erfolge** (`start/public/profile.html`, `shared/skins.css`, `shared/skins.js`, `start/public/achievements.js`)

- `profile.html` hat drei Reiter: Übersicht, „Shop & Aussehen“ (`#shop`) und Level. Der Shop ist eine Seite mit Abschnitten und fester Vorschau, dort wird
  gekauft und ausgewählt. Kaufbare Designs stehen in `SHOP.table` (`progress.js`), ihre Farben in `skins.css`, die Auswahl für die Spiele in `kit.js` (`TABLES`). Über den Reitern steht der Kopfbereich:
  Schild als Banner, Level-Ring um den Avatar, Name in der gewählten Schrift, Titel, XP-Balken, Coins, bis zu drei Medaillen. Einstellungen und
  Sicherung stecken in einem einklappbaren Block unter „Übersicht“. Nicht noch mehr Reiter anlegen.
- **`shared/skins.css` + `skins.js`** sind die einzige Quelle für das Aussehen: Texturen (`.tx-<id>` setzt nur `--tx`), Rahmen (`.fr-<id>`), Hüte
  (SVG in `SASkins.HATS`), Schilder (`.pl-<id>`), Schriften (`.fn-<id>`), Namenseffekte (`.nfx-*`), Würfel und Karten (`.sk-die`, `.sk-card` mit
  `--body`, `--pip`, `--mark`). `SASkins.avatar/name/plate/die/cardBack/cardFace` liefern HTML (Namen werden dort escaped, nur Katalog-IDs
  werden übernommen). Prozent-Padding in Skin-Bausteinen vermeiden: es bezieht sich auf die Breite des Elternelements (`calc(var(--s) * …)` nehmen).
  Alle Spiele laden `skins.css` und `skins.js` (Reihenfolge s. `AGENTS.md`).
- **Schriften:** `shared/fonts.css` hat jetzt 14 Gesichter (Bowlby One, Figtree und die Namensschriften), selbst ausgeliefert, Lizenzen in `shared/fonts/LICENSE-*.txt`
  (Special Elite und Permanent Marker stehen unter Apache 2.0, der Rest unter OFL). Der Browser lädt nur, was auf der Seite vorkommt.
- **Mehrere Geräte** (`start/sync.js`, `SAProfile.sync` in `shared/profile.js`, Fenster in `start/public/sync-ui.js`): ohne Konto, ein Gerät zeigt einen Code
  (10 Minuten, einmal), jedes Gerät hat einen eigenen Schlüssel. Der Server legt nur ab (`data/sync/<id>.json`, `SYNC_DIR`), zusammengeführt wird im Browser gegen den
  letzten gemeinsamen Stand (`mergeSnap`, `PR.mergeLook`): Zuwächse addieren, Listen vereinigen, Auswahl vom Neueren. **Ein neues Feld im Profil oder im Look muss dort mit hinein**,
  sonst geht es beim Abgleich verloren. Pushes sind nummeriert, damit eine verlorene Antwort nichts doppelt zählt. Tests: `start/test/sync.test.js`.
- **Level & Erfolge** (Reiter): nur die nächsten vier besonderen Belohnungen, die drei nächsten Erfolge und Medaillen; Erfolge, die aufeinander aufbauen, teilen sich eine Medaille (`SERIES`).
- **Erfolge** (`achievements.js`): 42 Stück mit Stufe (Bronze 50 XP, Silber 150, Gold 400, Platin 1000), Kategorie und optionalen Level-/Shop-Werten
  (`ctx.look`). Wer einen Erfolg schafft, bekommt seine XP **einmal** (`SAProfile.claimAchievements`, `claimed` im Look-Cookie); die Seite zahlt beim Öffnen aus.
  Titel und Medaillen kann nur tragen, wer den Erfolg schon ausgezahlt bekommen hat. Neue Erfolge: nie eine bestehende ID ändern.
- **Level-Fenster** (`#lvwin`): zeigt beim Öffnen der Profilseite, was seit dem letzten `ackLevel()` dazukam, zusammengefasst; ein Vielspieler sieht
  „Willkommen“ einmal. In den Spielen kommt es erst nach dem Rundenende (Phase 6).

**Phase 3: Würfel und Karten in den Spielen** (`shared/skins.css` Vertrag, `shared/kit.js` `Spieleabend.skin`, CSS der Spiele)

- **Vertrag (Custom Properties, in `skins.css` beschrieben):** Würfel `--die-bg`, `--die-pip`, `--die-one`, `--die-ring`, `--die-glow`; Karten `--back-bg`, `--back-mark`, `--back-glow`, `--face-frame`.
  Das Spiel liest sie mit seinem alten Aussehen als Rückfall, z. B. `.die{background:var(--die-bg,var(--ivory))}`. Nichts gesetzt = das Spiel wie bisher.
  `scripts/check-games` prüft das für `.die` und Kartenrücken (`.card.back`, `.card-back`, `.tile.back`). Das geteilte `.d6` (Mensch ärgere dich nicht, Machi Koro) steht in `kit.css`.
- **Wer trägt was:** `kit.js` setzt den eigenen Look auf `<body>` (`applySkin`, bei jeder Profiländerung). Ein fremder Becher oder eine fremde Hand bekommt seinen Look auf dem eigenen Element:
  `Spieleabend.skin.set(el, "die" | "card", who)` mit `{ me: true }` (der Look vom Body fließt durch), `{ eq }` (deren Ausrüstung) oder `null` (das Spiel wie es ist, auch wenn der Body etwas trägt).
  Kniffel und Würfelpoker machen das schon pro Würfler (`players[i].look.eq` aus der Besuchskarte).
- **Texturen sind `--tx-<id>` auf `:root`**, nicht Klassen: Würfel und Karten eines Spielers können so verschiedene Texturen tragen. Pip-/Markenfarbe wird auf Kontrast geprüft (`readable()`),
  Farbenblind-Modus und Hoher Kontrast schalten Texturen ab (`flat`), die Farben bleiben.
- **Kartenvorderseite mit Rahmen (Uno, Phase 10):** Das Element trägt den Rahmen (`background:var(--face-frame,#fff)` mit transparentem Rand), die Fläche liegt auf `::before`.
  Ein Hintergrund aus mehreren Ebenen lässt sich nicht auf Rahmen und Fläche aufteilen (`background-clip` wird zyklisch wiederholt).
- **Phase 3 ist angeschlossen für:** Kniffel, Würfelpoker, Catan, Monopoly (Würfel); Mensch ärgere dich nicht, Machi Koro (`.d6`); Uno, Phase 10 (Rahmen), Skip-Bo, Skyjo, Exploding Kittens, Poker, Rummikub (Rücken).

**Phase 4: Besuchskarte, Schilder in Lobby/Chat/Party, neue Tische**

- **Besuchskarte** (`SAProgress.card()` / `cleanCard()`): `{ lv, eq }` mit der Ausrüstung, die andere sehen (Schild, Schrift, Namensfarbe/-effekt, Hut, Rahmen, Würfel- und Kartenfarben/-texturen, Titel, Medaillen-IDs).
  Der Server kann den Besitz nicht prüfen, nur die Form: jede ID muss im Katalog stehen, Zahlen werden begrenzt, Standardwerte fehlen (meist 100 bis 300 Byte). Kein Konto, daher kann jeder sich selbst etwas ausrüsten; für Freunde gewollt.
- **Weg der Karte:** `profile.card()` -> `create`/`join` (room-ui.js `send`) und Party-Anfragen (Start-Seite) -> `room-server.js` `lookOf()` (Mitglied, Zuschauer, Ticket, Chatzeile) und `party.js` `cleanLook()`
  (Liste, signiertes Ticket, Start-Anfrage an den Spiel-Server, Speicherstand). Raum-Nachrichten und Chat tragen `look`, Bots haben keine.
- **Darstellung:** `SASkins.member.avatar/name/plate/level(m)` (und dieselben Namen unter `Spieleabend.skin.*`) liefern Markup für ein Mitglied; ohne Karte kommt genau das alte Markup heraus.
  Benutzt in: Warteraum-Liste, Chat (Spiel und Hub), Abstimmung „ist weg“ (nur Name), Party-Liste der Startseite. Der Hut sitzt über dem Avatar, der Rahmen ist ein Ring, das Schild ersetzt den Zeilenhintergrund.
  Die Spielerleisten im Spiel malt die universelle Skin-Schicht (s. u.).
- **Würfel der anderen:** `RoomUI.look(seat)` gibt die Karte eines Sitzes. Kniffel, Würfelpoker, Mensch ärgere dich nicht (jeder Sitz hat seinen Würfel), Machi Koro, Catan und Monopoly setzen den Look des Würflers auf Becher bzw. Würfel
  (`Spieleabend.skin.set` / `.style`): ich sehe meinen eigenen vom Body, andere ihren eigenen, Computer das Aussehen des Spiels.
- **Neue Tische** (Sonnenuntergang, Nordlicht, Wüste, Weltraum, Arcade, Kirschnacht): Basisfarben in `kit.css` (mit etwas Hintergrund), die spielspezifischen Variablen kommen aus einem verwandten Tisch
  (`:root[data-table="vulkan"],:root[data-table="sunset"]{…}` in jedem Spiel). Freigeschaltet nach Level (`kit.js` TABLES, 4. Wert); wer eine Einstellung schon hat, behält sie. Neue Spiele brauchen für neue Tische keine Zeile, solange die Regeln der Vorlage verwendet werden.

**Die universelle Skin-Schicht** (`SASkins.layer` in `shared/skins.js`, gestartet von `RoomUI`): ein Spiel baut keine Skins in sein Markup, die Schicht malt sie darüber.

- Ein **Rule** sagt einmal, wo etwas liegt: `{ root, seat?, name?, avatar?, plate?, skin?, level? }` (Selektoren). `root` ist ein Element pro Spieler (Spielerleiste, Gegnerfeld, Tabellenkopf),
  der Sitz kommt aus `data-seat` (oder `data-i`), sonst aus `seat(el)`. Die Schicht holt die Besuchskarte des Sitzes (`RoomUI` bindet `look(seat)` an `members[seat].look` und `me()` an den eigenen Sitz,
  `kit.js` bindet den eigenen Look und die Barrierefreiheits-Schalter), und setzt: `name` Schrift/Farbe/Effekt auf das Namenselement, `avatar` Rahmenring und Hut (ein Kind `.sk-hat`),
  `plate` das Schild als Hintergrund der Leiste (`.sk-pbg`, nur Hintergrund, keine Layout-Änderung), `skin` die Würfel-/Kartenvariablen des Besitzers auf das Element (gilt für alles darin), `level` ein „Lv n“-Chip.
- **Es ist nichts zu tun**, wenn das Spiel die üblichen Klassen nutzt: Standardregeln für `.plate[data-seat]` (`.pname`, `.pav`), `.pcard[data-seat]`, `th[data-seat]`, `.opp[data-seat]`, `.obox[data-seat]`, `.foe[data-seat]` und jedes `[data-seat]` (Würfel/Karten darin) greifen automatisch.
  Wer anderes Markup hat, übergibt eigene Regeln: `RoomUI({ skins: [{ root: ".badge[data-seat]", name: ".binfo > b", avatar: ".bav", plate: true, skin: true }], … })` (Beispiel: Mensch ärgere dich nicht). Eine eigene Regel mit gleichem `root` ersetzt die Standardregel.
- **Wer keine Karte hat** (Computer, ältere Browser) bekommt das Spiel, wie es immer war (`reset`); der eigene Sitz zeigt den eigenen Look. Ein `MutationObserver` malt neu, wenn das Spiel sein Markup neu baut; `refresh()` bei neuen Raum-Daten und Profiländerungen.
  Was die Schicht anfasst, nimmt sie wieder ab (Klassen `sk-*`, `fn-*`, `fr-*`, `pl-*`, `tx-*`, den Hut und den Chip), sie ersetzt nie Inhalt.
- **Neue Spiele:** Spielerleisten mit `data-seat` und den Klassen oben bauen, dann stimmt alles. Würfel und Kartenrücken lesen die Variablen aus dem Vertrag (Checker). Mehr ist nicht nötig.

**Phase 5: Profile der anderen ansehen**

- **Besuchskarte erweitert:** `{ lv, eq, ti?, md?, s? }`. `ti`/`md` sind Titel und die gezeigten Medaillen als reiner Text (`{ i: Symbol, n: Name, t: Stufe }`), die Profilseite schreibt sie mit `SAProfile.setDisplay` in den Look
  (Spielseiten kennen die Erfolge nicht). `s` sind die Zahlen: `{ g, w, t: [[spiel, partien, siege] ×3] }`, aus der Statistik in `SAProfile.card()`. Alles wird beim Empfang bereinigt (`cleanCard`: Länge, Zeichen, Zahlenbereich, Spiel-ID-Form).
- **Sichtbarkeit** (`SAProfile.setVisibility`, Profil, „Das sehen andere“): `a` alles, `s` nur Level und Skins, `h` gar keine Karte (`card()` gibt `null`, dann sieht jeder das Spiel wie es ist).
- **Profilkarte** (`SASkins.profileCard.open(member)`, in `skins.js`, Aussehen in `skins.css` `.pc*`): Schild als Banner, Avatar mit Hut/Rahmen, Name in der Schrift, Level, Titel, Medaillen, Ausrüstung (Würfel und Karten), Zahlen und Lieblingsspiele; ohne Karte der Hinweis „teilt kein Profil“.
  Öffnen: **Chat** mit einem Tipp (`data-pcl`), **Warteraum** über „Profil ansehen“ (Tipp auf die Person), **Party-Liste und Chat der Startseite** (`data-pc` / `data-pch`), **im Spiel langes Drücken** (ca. 0,5 s, bei Bewegung abgebrochen) oder Rechtsklick auf eine Spielerleiste aus den Regeln der Skin-Schicht
  (`layer.bind({ member(seat) })`, von `RoomUI` gesetzt, auch im Einzelspieler-Spiel). Das Drücken schluckt den folgenden Klick, ein normaler Tipp bleibt Sache des Spiels.
- **„Zuletzt mit dir gespielt“:** `SAProfile.seen` (localStorage `spieleabend.seen`, 30 Einträge, neueste zuerst) wird von `RoomUI` (bei Raum-Nachrichten, nur wenn sich die Runde ändert) und von der Startseite (Party) gefüllt, ohne mich und ohne Computer. Die Profilseite zeigt die Liste, ein Tipp öffnet die Karte.

**Phase 6: Belohnung nach der Partie, Ergebnislisten, Playtest**

- **`SAProfile.onResult(fn)`** meldet nach jeder gezählten Partie `{ game, xp, parts: [{ why, xp }], level, levelUps }`. `kit.js` zeigt darauf **1,4 s später** (das Rundenende-Blatt steht dann schon) eine kleine Notiz „+85 XP“ mit den Posten
  (`SASkins.rewardToast`, oben mittig, 6 s, bei Levelaufstieg 14 s mit Knopf). Der Knopf öffnet das **Level-Fenster** (`SASkins.levelWindow`, dieselbe Komponente wie auf der Profilseite): Level, CoolCoinz, neue Farben,
  Texturen, Schild, Schrift, Tisch; „Weiter“ bestätigt (`ackLevel`), „Im Profil ansehen“ ist ein Link auf die Profilseite (im Hub-Rahmen ersetzt er das ganze Fenster). Es unterbricht nie ein Spiel: erst nach der Partie, nur auf Wunsch.
- **Ergebnislisten:** Die Zeilen der Rundenende-Listen tragen `data-seat`, die Skin-Schicht gibt den Avataren dort Hut und Rahmen (`li[data-seat]`). Neue Spiele: `<li data-seat="${i}" …>` in Ergebnislisten.
- **Playtest mit Skins:** `SKINS=1 scripts/e2e/playtest` (auch mit `GAMES=…`, `T=…`) gibt jedem Browser (Host, Zuschauer, Einzelspieler) ein voll ausgerüstetes Profil (Level 60, Hut, Rahmen, Schild, Schrift, Würfel- und Kartentexturen).
  Das prüft Schicht, Besuchskarte und Texturen in jedem Spiel auf Fehler; ohne `SKINS` läuft er wie vorher.

- **Der Start-Server** liefert `.css`, `.js` und `.html` mit `no-store` aus (`start/server.js`), damit geänderte Skins nicht einen Tag lang im Cache hängen.

### Globale Einstellungen, Tastenkürzel, Anstupsen (`shared/profile.js`, `kit.js`, `room-ui.js`)

- **Prefs** (`SAProfile.prefs()` / `setPrefs(patch)`, im Profil-Cookie als `pf`, gelten in allen Spielen und auf der Startseite):
  `table`, `sound`, `vol` (0–100), `motion` (false = weniger Bewegung), `contrast` (hoher Kontrast), `notify`, `haptic` (Vibration; `null` = folgt dem Ton).
  Ungültige Werte werden verworfen, `null` löscht einen Schlüssel. Ohne gespeicherten Tisch gilt der System-Modus (hell/dunkel).
  Ist das Cookie zu groß, entfernt `save()` zuerst `k` und leere Statistikfelder.
- `kit.js` setzt `data-motion="off"` / `data-contrast="high"` auf `<html>` (CSS in `kit.css`), kappt WAAPI-Animationen bei „weniger Bewegung“
  und bietet `K.notify`, `K.badge` (Favicon-Punkt), `K.say` (aria-live) sowie Dialog-Barrierefreiheit für alle `.overlay`
  (Rolle, Fokus rein/zurück, Tab-Falle).
- Gemeinsame Bewegung (`kit.css`/`kit.js`, ohne Zutun der Spiele): Bildschirmwechsel (`#home`/`#game`) blenden ein; jedes `.overlay` bekommt beim
  Öffnen `.enter` (Sheet steigt auf, `.scores`/`.ranking`-Zeilen laufen gestaffelt ein, Sieger-Zeile glüht, ganze Zahlen in `.scores b` /
  `.ranking .w` zählen hoch); neue Lobby-Einträge poppen (`li.join`); Buttons geben beim Drücken nach. Spiele mit eigener Animation an
  `.sheet`-Kindern müssen beachten, dass `.overlay.enter>*` dort 1 s lang überschreibt. Sudoku: Pop (richtige Zahl), Shake (Konflikt), Welle (fertige Zeile/Spalte/Box).
- Tastenkürzel (`room-ui.js`): Alt+M Menü, Alt+O Einstellungen, Alt+C Chat, Alt+K Ton, Alt+V Vollbild, Alt+H oder `?` Übersicht.
  Neue Kürzel dort eintragen und im `#keysSheet` auflisten.
- **Anstupsen:** Client `{t:"nudge"}` → Server (`room-server.js`) prüft laufendes Spiel, Sitzplatz, menschlichen Zugspieler und 20 s Abklingzeit,
  sendet `{t:"nudge", name}` an den Spieler und `{t:"nudged"}` an den Absender. Der Button `#nudgeBtn` erscheint nach 20 s Warten.
- Das Menü zeigt Raumcode (Link kopieren), Zuschauer und Ping; `#updateBar` meldet eine neue Version (Vergleich von `/info` mit `<meta name="…-version">`).
- Startseite: Suche (`/`), Favoriten (★) und „Zuletzt gespielt“ in localStorage; `profile.html` zeigt Erfolge, abgeleitet aus der Statistik.
- **Schnell-Chat:** fünf Textbausteine (`QUICK` in `room-ui.js`) als Chips über dem Chat-Feld (Warteraum und im Spiel), senden über `sendChat`.
  Fremde Chat-Zeilen werden per `K.say` vorgelesen und – im Hintergrund-Tab – als Benachrichtigung gezeigt.
- **Anwesenheit:** `presence(m)` vergleicht `members[].online` und blendet „… hat die Verbindung verloren / ist wieder da“ ein.
- **Zug-Warnung:** der Server sendet in `room` zusätzlich `turnPid` (Spieler auf der Zugzeit-Uhr); wer selbst dran ist, hört fünf Sekunden
  vor Ablauf zwei Pieptöne (`K.sounds.warn`, Vibration).
- `K.netBar` zeigt `#offlineBar`, solange der Browser offline ist (in jedem Spiel; die Startseite hat eine eigene Leiste).
- Einstellungen-Sheet: „Zurücksetzen“ (zweimal tippen) setzt alle Prefs zurück und lädt neu (`sound:true`, damit alte Spielstände nicht stumm schalten).
- `SAProfile.importAll(obj)` ersetzt das Profil (läuft durch `clean()`); `profile.html` bietet dafür den Sicherungscode „SA1.“ + Base64url-JSON.
- Startseite: „🎲 Überrasch mich“ (zufälliges erreichbares Spiel, nicht das zuletzt gespielte), „📲 Als App installieren“ (`beforeinstallprompt`,
  Hinweis für iOS) und ein Service Worker `sw.js` (Network-first mit Cache-Fallback: die Startseite lädt auch offline; `/party/`, `/admin` und `/status.json` nie gecacht).

### Admin-Panel (`/admin`)

- **Zugang nur mit Passkey** (WebAuthn, `start/server.js`): der Server kennt nur öffentliche Schlüssel (`data/admin.json`). Ein Gerät einrichten:
  auf dem Server `docker exec spiele-start node server.js admin-link`, den Link einmal öffnen (10 Minuten, einmal gültig, gespeichert ist nur ein Hash).
  Zugang entziehen: Eintrag in `data/admin.json` löschen. Die Sitzung (2 Std.) steht nur im Speicher der offenen Seite und reist als Header `x-admin`, es gibt kein Cookie.
- `POST /admin/challenge|enroll|login|logout|list|act`; `admin.html` selbst enthält keine Daten. IP-Adressen gehen nie an die Seite.
- `party.js` `adminList()` / `adminAct()` fragen die Spiele über `POST /party-admin` (`room-server.js`, Header `x-party-secret`, von außen 404):
  `{t:"list"}`, `skip`, `kick` (mit `ban`), `end` (zurück in den Warteraum), `close`. Überspringen nutzt das `{t:"skip"}` des Spiels, sonst einen Computerzug.
  Im laufenden Spiel übernimmt nach einem Kick der Computer den Platz.
- **Bann:** 30 Tage für den Anschluss (IPv6: Netz), `data/bans.json`, aufhebbar; geprüft bei Erstellen, Beitreten, Verbinden und am Spiel-WebSocket.
  Der eigene Anschluss des Admins wird nie gesperrt, dann gilt die Sperre nur für den Raum.
- Tests: `start/test/admin.test.js`, `uno/test/partyhost.test.js`.

### Verbesserungsrunde 3 (Raum, Verlauf, Startseite)

- **Rauswerfen:** `{t:"kick", i}` (nur Host, nur Menschen, nicht sich selbst, nicht im laufenden Spiel) schickt `{t:"left", reason:"kicked"}`,
  entfernt den Sitz; wer gekickt wurde, darf sofort wiederkommen. Mit `ban:true` bleibt die Person draußen (`room.bans`, `room.banned`), siehe „Startbildschirm und Warteraum“.
  Das Admin-Panel sperrt beim Rauswerfen weiter 5 Minuten (`KICK_BAN_MS`).
- **Antworten komprimiert:** `reply()` in `room-server.js` und `sendBody()` in `start/server.js` liefern Brotli/gzip (`vary: accept-encoding`), gecacht pro Kodierung.
- **Aktivität** (`sa_act`-Cookie, `SAProfile.activity()` / `addPlay`): Verlauf der letzten Ergebnisse (`game.w|l|d.minute36`), Spielminuten pro Spiel
  (`kit.js` `playtime()`: nur sichtbare Zeit), Spieltage und Serie. `result()` pflegt Verlauf und Tage; `reset()` / `resetAll()` löschen sie.
  `profile.html` zeigt „Zuletzt gespielt“, Gesamtzeit, Serie und „Dranbleiben“.
- **Offene Räume** (`sa_rooms`-Cookie, `SAProfile.rooms()` / `setRoom(game, code|null)`, 6 h): `room-ui.js` `trackRoom()` trägt den Raumcode ein/aus,
  die Startseite zeigt oben „Zurück ins Spiel · Raum CODE“, aber nur, wenn es den Raum noch gibt: `checkRooms()` fragt beim Laden, beim Zurückkommen und alle 15 s
  `GET /party/room?game=&code=` (`roomExists()` in `start/party.js`, `null` = unklar) und trägt geschlossene Räume aus dem Cookie aus.
- **Teilen:** am Rundenende (nur Spielende) `#reShare` (Web Share, sonst Zwischenablage über `Spieleabend.copy`). `beforeunload`-Warnung nur online mit Sitz und weiteren Menschen.
- **Regeln per Link:** `?rules=1` (Startseiten-Link „Regeln“ je Karte) öffnet das Overlay `#rulesSheet`; das Spielmenü gibt es erst im Spiel.
- **Hoher Kontrast** folgt standardmäßig `prefers-contrast: more`. `Spieleabend.gameId` (Promise aus `/info`).
- **Startseite:** Spiel des Tages, Siegbilanz pro Karte, Serie, `?surprise=1` (PWA-Shortcut), `content-visibility`/Lazy-Images.
- `Cards.dnd(...).abort()` bricht einen laufenden Zug ab (Uno nutzt es beim Tab-Wechsel).

### Interaktives Tutorial (`shared/tutorial.js`, `public/tour.js` je Spiel)

- Jedes Spiel hat `public/tour.js`: `Tutorial.define({ opponents: 1, setup?, steps: [...] })`. `shared/tutorial.js` (+ `tutorial.css`) und `tour.js` werden erst beim Start
  nachgeladen (`startTutorial()` in `room-ui.js`, Version aus `meta[name$="-version"]`). Starten: Knopf „?“ (`#tourBtn`) oben rechts auf dem Startbildschirm, im Spielmenü
  (`#menuTour`) oder `?tutorial=1` (Startseite: Link „Tutorial“ je Karte). `room-server.js` liefert beide Dateien aus und hasht sie in die Version, `tour.js` ist daher Pflicht.
- Vom Startbildschirm aus startet das Tutorial ein Übungsspiel (`opponents` Computer-Gegner über `HomeUI.now.setOpp`, `#startLocal`), fragt vorher nach, wenn ein Einzelspiel gespeichert ist,
  und stellt danach die Gegnerzahl des Spielers zurück. Läuft schon ein Spiel (Menü), erklärt es direkt am Tisch.
- Schritt: `title`, `text` (HTML), `target` (Selektor, Liste, oder `($) => element|null`; ohne `target` ist es eine Karte über abgedunkeltem Spiel), `place` (`top`|`bottom`),
  `wait` (`"tap"`: weiter, wenn das Ziel angetippt oder gezogen wurde; `{tap: sel}`; `{until: ($) => bool}`), `idle` (Text, solange das Ziel fehlt, z. B. der Computer dran ist), `pre($)`.
  Liefert `target` nichts, zeigt die Sprechblase `idle` und der Spieler kann „Überspringen“. Esc oder × beenden, am Ende merkt `sa.tour.done.<spiel>` sich „geschafft“.
- **Geskriptet**: `Tutorial.define({ seed, game, arrange? })`. Beim Start des Übungsspiels packt `arm()` die Engine-Funktionen (newGame, startRound, act, tick, botMove, botPlan, suggest, botLevel) ein:
  jeder Aufruf bekommt ein eigenes `Math.random` (mulberry32 aus `seed:funktion:zugzähler`, Zähler = erfolgreiche `act`-Aufrufe), `game(args)` ersetzt die newGame-Argumente (feste Einstellungen),
  `arrange(state, engine)` darf die Startlage zurechtrücken (MädN: `S.rig` = feste Würfe). `Tutorial.held()` ist wahr, solange eine Erklärkarte offen ist oder das Tutorial bootet: die Computer-Timer in `app.js`
  warten dann. `Tutorial.scripted()` schaltet zufällige UI-Entscheidungen ab (Uno: Computer vergisst nie UNO). `end()` stellt alles wieder her. Seed finden: `node scripts/tour-seed.js <spiel> [max]`.
- Meldet das Tutorial nur Selektoren, die im Spiel fehlen, schlägt `scripts/check-games` fehl (jede `#id` muss in `index.html` stehen oder in `app.js` vorkommen).

### Einstellungen-Sheet & Zugleiste (`shared/room-ui.js`, `shared/kit.js`)

- `room-ui.js` baut in **jedem** Spiel oben rechts ein Einstellungen-Sheet
  (`#settings`): Tisch-Design, Größe, Ton, Lautstärke und die Barrierefreiheits-Schalter. **Avatar und Farbe werden nur auf der Startseite bzw. im Profil gewählt**, nie im Spiel oder Warteraum. Geöffnet wird es über `#setBtn` in der Topbar im Spiel bzw.
  `#setFab` (fest oben rechts) auf Startbildschirm/Warteraum; im Spiel ist
  der Fab per `:has(#game:not([hidden]))` ausgeblendet. Pro Spiel ist dafür
  kein HTML nötig; spielspezifische Optionen gehören in ein
  `data-slot="settings"`-Template im Menü („Spiel-Einstellungen“).
- `Spieleabend.followTurn(box, selektor|[selektoren])` scrollt eine
  horizontal scrollende Spielerleiste automatisch zum Spieler, der dran ist
  (weich, nur wenn er nicht komplett sichtbar ist, zentriert; hält die
  Position bei Neuzeichnen). Jedes Spiel mit so einer Leiste ruft es einmal
  beim Start auf (`#plates`/`.plate.active`, `#players`/`.pcard.active` …);
  eigenes `scrollLeft`/`scrollIntoView` gehört nicht mehr in die Spiele.
- Neue Themes brauchen in jedem Spiel eine `:root[data-table="X"]`-Regel mit
  den spieleigenen Variablen (Brett, Meer, Filz …) — die Basis kommt aus `kit.css`.

### Sonstige geteilte UI-Konventionen

- Schriften: „Bowlby One“ (Überschriften/Logos) + „Figtree“ (UI), selbst ausgeliefert über `shared/fonts.css`, nie von Google oder anderen Servern
- `#confetti`-Canvas + `confetti()`-Funktion für Sieg-Feiern
- `prefers-reduced-motion: reduce` schaltet global alle Animationen ab
  (`*{animation:none!important;transition:none!important}`) — das ist
  Absicht (Barrierefreiheit), kein Bug, siehe Windows 11 „Animationseffekte“
  bzw. iOS/Android „Bewegung reduzieren“.
- `manifest.webmanifest` + `sw.js` (Service Worker, **network-first**, s.
  Vorlage in einem der bestehenden Spiele) für Installierbarkeit/Offline
- Reaktions-Emojis im Online-Spiel: dieselben acht (`👍😂😱😡🎉🙈` + „Gut
  gespielt!“/„Uff …“/„Beeil dich!“/„Na warte!“)
- Reaktions-Blasen hängen **nicht** im Spieler-Element (das liegt meist oben
  in einer scrollenden Leiste und schneidet sie ab), sondern als
  `position:fixed`-Overlay am `body`. `showBubble(host, b)` misst den Spieler,
  setzt die Blase darüber — oder, wenn der Spieler im oberen Bildschirmrand
  sitzt (`top < 110px`), darunter (`.bubble.down`, Animation `floatdown`) —
  und klemmt sie horizontal in den Bildschirm. Nur kleine Bewegung (16px),
  2,8s sichtbar.
- Zurück zur Startseite: oben links auf dem Startbildschirm (baut `home-ui.js`)
  und im Spielmenü unter „Weiterspielen“ ein Link „Zur Spieleabend-Startseite“.
  `href` ist `https://games.cool-kidz.net/`; wird das Spiel im WLAN über
  IP:Port geöffnet, biegt `app.js` alle `[data-start-link]` auf Port 8090
  desselben Rechners um.
- Spielregeln stehen im Spielmenü (`<details>` mit „Spielregeln“ im
  `summary`) und zusätzlich im Warteraum hinter dem „?“ oben rechts
  (`#rulesHelpLobby`). Der Warteraum-Block wird beim Laden aus dem Menü
  kopiert, der Regeltext wird also nur an einer Stelle gepflegt.
- Die Hauptaktion (Würfel, Karte ziehen, …) sitzt an **einem festen Ort** in
  der Dock-Leiste unten: auf dem Handy immer mit dem Daumen erreichbar, am
  Desktop immer an derselben Stelle. Ein Tipp darauf wird nie still
  verschluckt — gibt es genau einen möglichen Zug, führt er ihn aus
  (Mensch ärgere dich nicht: 6 würfeln, nochmal tippen → Figur kommt raus),
  sonst sagt er, was zu tun ist.
- Mensch ärgere dich nicht spielt mit 2 bis 8 Leuten. Das Brett ist ein Stern mit 4, 6 oder 8 Armen
  (≤4 Spieler: 4, ≤6: 6, sonst 8; `armsFor` in `game.js`), jeder Arm hat 10 Felder Bahn
  (`state.arms`, `state.track`; alte Spielstände ohne `track` zählen als 40). Die Geometrie
  steckt DOM-frei in `maedn/public/board.js` (`MaednBoard.geometry(arms)`), die Engine kennt nur
  Feldnummern. Am Desktop stehen die Namensschilder neben dem Brett, auf dem Handy darunter.

### Startbildschirm, Rundenende und Bots im Client (`shared/home-ui.js`, `shared/room-ui.js`)

- `HomeUI({ key, max, botNames, min = 1, start = min, onChange })` baut den Startbildschirm und liefert `{ opp(), setOpp(n), roster(), resume(text), render() }`.
  `roster()` gibt `{ names, bots }` für `Game.newGame` zurück (Index 0 ist der Mensch, Name aus dem Profil). `resume(text)` macht bei einem gespeicherten Spiel „Weiterspielen“ zum
  Hauptknopf. `min: 0` erlaubt Solo ohne Computer, `start` ist die Zahl beim ersten Mal. Eigene Gegner-Knöpfe gehören nicht in `app.js`.
- Das Rundenende-Blatt baut sich **immer** über `UI.roundEndFooter({ over, next: "Nächste Runde" })`. Es setzt
  „Nächste Runde“ mitten im Spiel, nach dem Spiel online nur „Zurück in den Warteraum“ (lokal „Revanche“ und
  „Zurück zum Start“) und blendet Buttons je nach Modus und Rolle aus. Im HTML liegen dafür `#reBtn`,
  `#reVotes`, `#reBack` (siehe Vorlage). Wer eigene Buttons baut oder `UI.rematchStatus()` direkt aufruft,
  bricht im Einzelspielermodus mit einem JS-Fehler ab (dort ist `R()` `null`), und Konfetti und Statistik
  bleiben aus.
- Sieg oder Niederlage werden **einmal pro Runde** gemeldet: `Spieleabend.profile.result(...)` (Statistik)
  plus `confetti()` bei einem Sieg.
- Jede Bewegung (Karte, Figur, Zahl, Bot-Zug) ist sichtbar animiert, auch die der anderen Spieler. Kein
  Teleportieren von einem Zustand zum nächsten.
- Eingaben wirken sofort: Aktionen, die der Server nur bestätigt (z. B. eine Zahl eintragen), zeigt der
  Client **optimistisch** an, der nächste Server-Zustand korrigiert sie. Schnelles Tippen darf nicht an einer
  „inflight“-Sperre hängenbleiben; Sperren sind nur für Aktionen da, die nicht doppelt ausgelöst werden
  dürfen (Ergebnis abgeben, Würfeln).
- Uhren laufen vom **Server-Wert** aus (`elapsed` aus dem View, `clockBase = Date.now() - elapsed`), nicht von
  der lokalen Zeit beim Eintreffen der Nachricht. Ein fortgesetztes lokales Spiel verschiebt seinen
  Startzeitpunkt um die Zeit, in der es geschlossen war.

## Server-Architektur (`shared/room-server.js` + `server.js` pro Spiel)

Alle Spiele laufen auf **einem** gemeinsamen Server-Kern: `shared/room-server.js`
(reiner `http` + `ws`-Server ohne Framework). Er enthält alles, was unten
beschrieben ist: Räume, Warteraum/Bereit, Revanche, Wiederverbinden,
Zuschauer, Computer-Gegner und Zug-Uhren, Raum schließen, Idle-Cleanup,
Persistenz und die HTTP-Oberfläche. Das `server.js` eines Spiels ist nur noch
ein kurzer Adapter, der die Engine (`public/game.js`) und ein paar
spielspezifische Haken übergibt:

```js
const Game = require("./public/game.js");
module.exports = require("../shared/room-server.js")({
  dir: __dirname, Game, id: "maedn", title: "Mensch ärgere dich nicht",
  maxPlayers: Game.MAX_PLAYERS, watchers: 20, reactions: [/* acht Reaktionen */],
  newRoom: (msg) => ({ goal, rules, level }),       // Einstellungen beim Erstellen
  roomFields: (room) => ({ goal, rules, level }),   // … in jeder Raum-Nachricht
  settings(room, msg) { /* {t:"settings"} im Warteraum */ },
  newGame: (room, players) => Game.newGame(/* … */),
});
```

Optionale Haken: `botPlan`/`botMove` (eigenes Bot-Timing, Standard ist
`Game.botMove` nach `BOT_MS`), `turnClock` (30-s-Zug-Uhr des Servers),
`handlers` (zusätzliche Nachrichten wie Unos `{t:"rules"}`), `hostHandover`
(Host-Rolle wandert weiter, wenn der Host offline geht — Uno, Würfelpoker).
Neue gemeinsame Server-Funktionen gehören **nur** in `shared/room-server.js`.
Die Code-Beispiele unten zeigen die Bausteine, wie sie dort stehen.

### Verlassen mitten im Spiel (Leave-Vote + Stand-In)

Wenn ein Mensch einen laufenden Platz verlässt (`{t:"leave"}` oder der letzte
Socket dropt), startet der gemeinsame Server eine **Leave-Abstimmung** statt
sofort aufzugeben oder einen Bot einzusetzen:

- `room.leaveVote = { seat, name, secret, started, votes }` — Mitglied und
  `secret` bleiben, damit Wiederverbinden weitergeht. Die Raum-Nachricht trägt
  `leaveVote` ohne `secret`.
- Andere online Menschen am Tisch stimmen mit `{t:"leaveVote", choice:"bot"|"wait"}`.
  Mehrheit „bot“ (oder alle haben abgestimmt) → `installStandIn` setzt
  `bot`+`standIn` am Mitglied und am Spieler (Secret bleibt). Mehrheit/Unentschieden
  „wait“ → Platz bleibt offline; der Host kann später weiter `{t:"standIn"}`
  nutzen. Soft-Timeout ca. 45 s wertet die abgegebenen Stimmen.
- Reconnect während der Abstimmung (`attach`/`resume`) löscht `leaveVote`.
  Reconnect nach Stand-In nimmt dem Computer den Platz wieder weg (wie bisher).
- Sind mehrere weg, bekommt jeder nacheinander seine eigene Abstimmung. Nach „warten“ wird über dieselbe Person erst wieder gefragt, wenn sie zwischendurch da war. Nach dem Spielende gibt es keine Abstimmung.
- Wer im Warteraum sitzt, während die anderen weiterspielen, behält seinen Platz: Der Computer spielt ihn, „Mitspielen“ (`{t:"sit"}`) oder Neuladen gibt ihn zurück. Ein Platz wird während eines laufenden Spiels nie aus der Liste genommen.
- UI: Banner in `shared/room-ui.js` („X hat verlassen — Bot oder warten?“).
- Pro-Spiel-`leaveGame` (früher Sofort-Bot oder Sofort-Aufgeben) gibt es nicht mehr.


Gemeinsame Bausteine:

### Konstanten & Env

```js
const PORT = process.env.PORT || 8080;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const SAVE_FILE = path.join(DATA_DIR, "rooms.json");
const MAX_ROOMS = 200;
const ROOM_TTL = 12 * 3600 * 1000;   // beim Laden von Disk: ältere Räume nicht wiederherstellen
const IDLE_TTL = 5 * 60 * 1000;      // Laufzeit-Cleanup: 5 Min ohne jede Aktion → Raum schließen
```

### Raum-Lebenszyklus

- 4-Buchstaben-Codes über `newCode()`, `rooms: Map<code, room>`,
  `sockets: Map<code, Set<ws>>`
- Jede echte Aktion (Zug, Beitritt, …) setzt `room.touched = Date.now()`
- Persistenz debounced nach `data/rooms.json` (`saveRooms()`), beim Start
  `loadRooms()` gefiltert nach `ROOM_TTL`
- **Sauberes Beenden**: bei SIGTERM/SIGINT schreibt `saveNow()` die Räume sofort (kein Verlust
  der letzten 500 ms), die Sockets werden mit Code 1001 geschlossen (Clients verbinden sich neu),
  dann `process.exit(0)`. Ohne Handler ignoriert Node als PID 1 das Signal und `docker stop` wartet 10 s.
- **Zeitgeber abgesichert**: Engine-Deadline, Computerzug und Zugzeit laufen durch `guard()`; eine
  Exception in einer Spiel-Engine wird geloggt und reißt nicht den ganzen Server (alle Räume) mit.
- **Rate-Limit** pro Verbindung (Token-Bucket, 40 Burst, 15 Nachrichten/s, `RATE_PER_S`): darüber
  wird verworfen und einmal pro 2 s gewarnt, nach 400 verworfenen Nachrichten in Folge wird die Verbindung getrennt.
- **HTTP**: `nosniff`, `Referrer-Policy: same-origin` und eine leere `Permissions-Policy` auf jeder
  Antwort; Text (HTML/JS/CSS/JSON/SVG) geht per gzip raus, wenn der Browser es annimmt (die
  komprimierte Kopie wird gemerkt, bis sich die Datei ändert).
- **Idle-Cleanup**, alle 25s zusammen mit dem WS-Ping/Pong-Keepalive:

```js
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
  for (const [code, r] of rooms) {
    if (Date.now() - r.touched > IDLE_TTL) closeRoom(code, "idle");
  }
}, 25000).unref();

// close a room for good and tell everyone still in it why ("idle" or "closed" by the host)
function closeRoom(code, reason) {
  for (const ws of sockets.get(code) || []) { send(ws, { t: "gone", reason }); ws.code = null; ws.pid = null; }
  /* jeweilige Bot-/Zug-/Spezial-Timer für den Code aufräumen */
  sockets.delete(code);
  rooms.delete(code); saveRooms();
}
```

Das schließt Räume **unabhängig davon, ob noch jemand verbunden ist** —
„keiner tut was“ reicht, nicht erst „alle sind weg“. Während eines
laufenden Spiels mit Zug-Timer (30s, s.u.) killt das niemanden mitten im
Zug: jeder erzwungene Timeout aktualisiert `touched` mit.

**Raum schließen durch den Host** läuft über dieselbe Funktion:

```js
case "close": { // host closes the room for everyone
  if (!room || ws.pid !== room.host) return;
  closeRoom(room.code, "closed");
  return;
}
```

Im Client gibt es dafür einen Knopf „Raum für alle schließen“ nur für den
Host — im Warteraum (`#closeLobby`) und im Spielmenü (`armed(…)`-Aktion).
Beide wollen zweimal getippt werden, wie alle zerstörerischen Menü-Aktionen;
im Warteraum färbt sich der Knopf beim ersten Tipp rot und ein Toast sagt
„Nochmal tippen“.

Der Warteraum ist in allen Spielen gleich aufgebaut, siehe „Startbildschirm und Warteraum“.

Das **Spielmenü** ist ebenfalls überall gleich: Punktestand mit einer Zeile zu
Spielziel und Hausregeln, dann die aufklappbaren Bereiche Spielregeln,
Spielverlauf und Einstellungen (Aussehen, Töne, bei Schiffe die Zielhilfe).
Danach kommen Aktionen für die eigene Person (`#menuActions`, z. B.
Aufgeben, beim Host auch „Jetzt beenden und werten“) und der eingeklappte Bereich „Als Host“ (`#hostActions`:
Überspringen, Computer übernimmt, Raum schließen).
Dieser Bereich geht von selbst auf, wenn jemand offline ist. Ganz unten steht
eine Zeile mit „Weiterspielen“ sowie Icons für „Raum verlassen“
(`#menuLeave`, zweimal tippen) und die Startseite.

**Beides steht nur einmal im Repo: `shared/room-ui.js` + `shared/room-ui.css`.**
Der Server liefert sie neben den Spieldateien aus (`room-ui.js?v=…`, im
Versions-Hash enthalten), `sw.js` cached sie, `scripts/build-single.js <spiel>` (im Repo-Root, für alle Spiele dasselbe) baut
sie mit ein. `room-ui.js` wird vor `game.js`/`app.js` geladen und baut beim
Laden das Markup von `#lobby` und `#menu`. Das Spiel liefert in `index.html` nur
Platzhalter:

```html
<section id="lobby" class="screen" hidden aria-label="Warteraum">
  <template data-slot="settings"><div class="panel">…Spielziel, Stärke, …</div></template>
</section>
<div class="overlay" id="menu" hidden [data-title="Siege" data-scores="ranking" data-rules-title="…"]>
  <template data-slot="rules"><ul>…Spielregeln…</ul></template>        <!-- auch im Warteraum -->
  <template data-slot="history">…optional über dem Spielverlauf…</template>
  <template data-slot="settings">…optionale Schalter, z. B. Zielhilfe…</template>
</div>
```

In `app.js` ruft das Spiel `const UI = RoomUI({...})` mit seinen Zuständen
(`room`, `view`, `mode`, `server`, `watching`), `send`, `toast`, `render`,
`maxPlayers` sowie den Haken `renderSettings(host)`,
`memberExtra(m, i)` (Farbpunkt, Team) und `menu: { open,
local, player, skip }` auf. (Zuschauer erlaubt der Server-Adapter mit `watchers: 20`.) Zurück kommen `UI.renderLobby()` (inkl.
Bereit-Logik), `UI.rematchStatus()` und `UI.armed()` für eigene
Zweimal-tippen-Aktionen. Neue Warteraum- oder Menü-Funktionen gehören **nur**
dorthin.

**Verbindung und Chat** stecken ebenfalls in `room-ui.js`: ein WebSocket, der sich
selbst neu verbindet, nach einem Neuladen per gespeichertem `secret` (bzw. als
Zuschauer per Name) wieder in den Raum kommt und `create`/`join` bis zum Öffnen
puffert, plus die Verbindungs-Pille `#net`. Das Spiel gibt dafür `onlineKey` und
`on: { opened, joined, room, react, error, left }` mit, sendet über `UI.send()`
(in den Apps als `wsSend()`), ruft beim Start `UI.resume()` und in jedem
`render()` `UI.update()`.

Der **Chat** gehört zum Raum: `{t:"chat", text}` an den Server (max. 200 Zeichen,
eine Zeile pro Sekunde, der Browser puffert schnellere), der schickt
`{t:"chat", line:{id, at, pi, name, avatar, text}}` an alle im Raum inklusive
Zuschauer und hält die letzten 100 Zeilen in `room.chat`, solange der Raum lebt;
nach `joined`/`watching` kommt der Verlauf als `{t:"chatlog", list}`. Im
Warteraum steht der Chat hinter dem Sprechblasen-Knopf `#lobbyChatBtn`, im Spiel hinter
`#chatBtn` neben dem Menü (am PC in der Seitenleiste der Startseite), mit Zähler für Ungelesenes; neue Zeilen erscheinen dort
kurz als Blase über dem Spieler (`bubble`-Haken des Spiels). Getestet in
`maedn/test/chat.test.js`.

Client-seitig (`app.js`, WS-Message-Handler):

```js
} else if (m.t === "gone" || m.t === "left") {
  store.del(K.online); R = null; mode = null;
  if (m.t === "gone") toast(m.reason === "idle" ? "Raum wegen Inaktivität geschlossen." : m.reason === "closed" ? "Der Raum wurde geschlossen." : "Diesen Raum gibt es nicht mehr.");
  render();
}
```

### Warteraum, Bereit-System und der Weg zurück nach jedem Spiel

Ein Raum kann gleichzeitig Leute **im Spiel** und Leute **im Warteraum** haben.
Die Invariante, auf der alles aufbaut: Während ein Spiel läuft, sind
`room.members[0..n)` seine Spieler (`n = state.players.length`,
Mitgliedsnummer = Platz im Spiel). Wer dahinter steht oder `.lobby` gesetzt
hat, ist im Warteraum. `seatPlayers(room, play)` sortiert die Mitglieder bei
jedem Spielstart so um (Spieler nach vorn, Rest dahinter) und zieht Sockets
und Host mit. Deshalb funktioniert Wiederverbinden per `secret` weiter: Man
landet auf dem neuen Index.

- **Bereit:** Im Warteraum meldet man sich mit `{t:"ready", on}` bereit (`member.ready`). Ein Spiel startet **nie von selbst**: nur
  der Host mit „Starten“ (`{t:"start"}`), dann spielen er, die Bereiten und die Computer mit, der Rest wartet. Mindestens zwei
  Spieler, nicht nur Computer.
- **Während ein Spiel läuft**, steht im Warteraum statt „Bereit“ der Knopf
  **„Zuschauen“** (rein clientseitig, `watching = true`). Zusätzlich gibt es
  einen Hinweis „Gerade läuft ein Spiel: …“. Warteraum-Mitglieder bekommen die
  Zuschauer-Ansicht (`view(state, -1)`), dürfen nicht `act`en („Du bist
  gerade nicht im Spiel.“) und haben im Menü nur „Zurück in den Warteraum“,
  „Raum verlassen“ und, als Host, „Raum für alle schließen“. Wer während
  eines Spiels beitritt, landet ebenfalls im Warteraum statt abgewiesen zu
  werden; nur bei vollem Raum wird man reiner Zuschauer (Spiele mit
  Zuschauer-Modus).
- **Nach dem Spiel** (`phase === "roundEnd" && last.over`) gibt es online zwei Wege. **„Revanche“** ist eine Abstimmung aller, die das Ergebnis noch ansehen (`{t:"rematch", on}`): Sind alle dafür,
  spielen dieselben Leute und Computer gleich noch einmal; der Host kann mit denen starten, die schon zugestimmt haben (`{t:"rematchGo"}`). Oder **zurück in den Warteraum**:
  Jeder tippt auf „Zurück in den Warteraum“ (`{t:"lobby"}`), und der Host startet das nächste Spiel dort wie jedes andere
  („Bereit“, dann „Starten“). `{t:"act", a:{t:"next"}}` nach dem Ende wird abgelehnt. Sobald niemand (online) mehr das Ergebnis ansieht,
  ist der Raum von selbst im Warteraum (`settleOver`). Drückt der Host „Starten“, während noch Leute das Ergebnis ansehen, kommen sie
  in den Warteraum und es spielen nur die Bereiten (`toLobby` behält das „Bereit“ derer, die schon dort sind); ist ein Start nicht
  möglich (zu wenige Bereite), ändert sich für niemanden etwas. Gegen den Computer (lokal) ist „Revanche“
  einfach ein neuer Start (`{t:"next"}`). „Nächste Runde“ mitten in einem Spiel bleibt, und der Host kann über das Menü für alle beenden
  (`{t:"end"}` → `{t:"early"}` an alle, dann `toLobby`): Jeder rechnet aus seinem letzten Stand XP für den gespielten Anteil aus (`early(V)`).
  Dasselbe passiert, wenn der Host den Raum mitten im Spiel schließt.
- **„Nächste Runde“ im Einzelspieler geht an Sitz 0.** Zwischen den Runden ist niemand dran (`S.cur` ist dann -1), der Mensch sitzt lokal immer auf 0:
  `G.act(L, a.t === "next" ? 0 : L.cur, a)`, nie `G.act(L, L.cur, …)` für `next`, sonst tut der Knopf nichts. `check-games` und der Playtest prüfen das.

Die Raum-Nachricht trägt pro Mitglied `lobby` und `ready`. Serverseitig ist das ein gemeinsamer Baustein
(`inGame`, `seatPlayers`, `readyPlayers`, `startWith`, `toLobby`, `settleOver` in `shared/room-server.js`), clientseitig
`renderReady()` und `roundEndFooter()` in `shared/room-ui.js`. Beides ist in allen Spielen gleich und nur an den Stellen
angepasst, an denen die Spiele ihren Zustand anlegen. Durchgetestet in
`maedn/test/lobby.test.js`.

### Einstellungen im Warteraum

Alles, was beim Erstellen gewählt wird (Spielziel/Runden, Hausregeln,
Computer-Stärke, Feldgröße …), muss der Host **im Warteraum noch ändern
können**, solange das Spiel nicht läuft (`room.state` ist leer) — die anderen
sehen die Auswahl live, aber ausgegraut. Nach „Spiel beenden, zurück in den
Warteraum“ geht das wieder. Neuere Spiele bündeln das in einer
`{t:"settings", goal, rules, level, …}`-Nachricht; Uno und Würfelpoker haben
dafür `{t:"rules"}`, `{t:"botLevel"}` und `{t:"goal"}`. Die letzten Einstellungen des Hosts
kommen in der nächsten Party von selbst wieder (siehe „Startbildschirm und Warteraum“).

### Bots & Zug-Timer

- `botTimers: Map<code, …>` für den nächsten Bot-Zug (Verzögerung, damit es
  nicht wie ein Cheat aussieht)
- Wo ein Zug-Timer existiert (nicht jedes Spiel braucht einen): `turnTimers`
  + `clearTimer(map, code)`-Helper, `TURN_MS` aus `game.js`, erzwingt nach
  Ablauf eine `{t:"timeout"}`-Aktion — nur der Server darf die auslösen
  (`if (a.t === "timeout") return;` im Client-Handler)

Das Bot-Timing gehört in die **Engine**, nicht doppelt in Server und Browser. Läuft ein Spiel nicht reihum
(alle spielen gleichzeitig, wie Sudoku), exportiert `game.js` ein `botPlan(state) -> { pi, delay, key } | null`:
`pi` ist der Bot, der als Nächster zieht, `delay` die Pause in ms und `key` ein String, der sich nur ändert,
wenn sich der Plan ändert (`bot:<pi>:<Fortschritt>:<Runde>`). Der Server ruft es im Adapter auf
(`botPlan(room, ctx) { return Game.botPlan(room.state); }`, Tests kürzen die Pause mit `BOT_MS`), der Browser
im Einzelspielermodus (`G.botPlan(L)`). Der Server startet den Timer nur neu, wenn sich der `key` ändert.
Computer-Gegner spielen in **Menschen-Tempo** und werden nicht schneller, wenn mehr Bots mitspielen
(Sudoku: feste Gesamtzeit pro Stufe, geteilt durch leere Felder und Bots).

**Eingaben sind nicht vertrauenswürdig.** `room-server.js` reicht `msg.a` unverändert an `Game.act` weiter, die Engine ist die einzige
Prüfstelle. Deshalb: `a.t` gegen eine feste Liste prüfen, Zahlen mit `Number.isInteger` und Bereich, Ids nur mit
`Object.prototype.hasOwnProperty.call(TABELLE, id)` nachschlagen (`TABELLE[id]` akzeptiert auch `"constructor"`, `"__proto__"`,
`"toString"`: `P.coins < undefined` ist `false`, die Prüfung läuft durch und der Spielstand wird `NaN`). Jede Engine braucht einen Test
„feindliche Nachrichten ändern den Zustand nicht“ (Vorlage: `test/game.test.js`). Der Test vergleicht `JSON.stringify(S)` vor und nach der Aktion.

**Events und Anzeige.** Jedes `events.push({ t: … })` der Engine braucht im Client eine sichtbare Reaktion in `handleEvents`, auch die der anderen
Spieler und der Bots: bei Zahlungen blitzt/animiert *beides*, Zahler und Empfänger; ein Tausch bewegt die Karten; ein Zug hat einen Anfang und ein Ende.
Gibt es ein Event ohne Anzeige, ist es ein Bug, nicht nur ein Log-Eintrag. `view()` bleibt klein: nur Zustand, keine statischen Texte.

**Rechenintensive Engines** (Generatoren, Löser) laufen auf dem einzigen Thread des Servers. Ein Rätsel darf nie
Sekunden brauchen, und die Engine braucht einen Test, der eine Reihe Generierungen zeitlich begrenzt. Wo etwas
eindeutig sein soll (Sudoku-Lösung), prüft ein Test die Eindeutigkeit wirklich und nicht nur die Form.

### HTTP-Oberfläche

- `GET /info` → `{"<spielid>": true, "version": "<hash der Dateien>"}`, aus dem Docker-Netz zusätzlich `rooms` und `active` (Räume mit verbundenen Leuten, für `deploy-all`)
  — das ist der Healthcheck- **und** der Cross-Container-Endpunkt, den
  sowohl `docker healthcheck` als auch die Startseite (`spiele-start`)
  abfragen. Muss exakt dieses Shape haben.
- Statische Dateien aus `public/`
- WebSocket-Upgrade für den Online-Modus
- `POST /party-room` → legt einen Raum an, in dem alle Party-Mitglieder schon sitzen (Header
  `x-party-secret` = Env `PARTY_SECRET`, sonst 403; ohne gesetztes Secret 503). Body
  `{party, members:[{id, name, avatar, color, look}]}`, in der Antwort zählt für die Party nur `code` (hinein kommt jeder mit seinem Ticket).
  Es sitzen die ersten `max` (Host zuerst), alle ohne Bereit; der Rest kommt über sein Ticket als Zuschauer oder bekommt „voll“. Das Raum-Objekt trägt `party` (Code), die `room`-Nachricht ebenfalls.

### Party-System (Startseite)

`start/party.js` + `start/server.js`: Gruppen im Speicher des Start-Servers und in der Datei `PARTY_STORE`, damit sie einen Neustart
überstehen (1 h, nachdem der Letzte die Seite verlassen hat, aufgeräumt; solange jemand da ist, nie). Aktionen per `POST /party/{create,join,act}`, Updates per Server-Sent
Events (`GET /party/events`, ohne Abhängigkeiten). Nur der Host startet ein Spiel (`act {t:"launch"}`):
der Start-Server ruft `<status-origin>/party-room` des Spiels auf und schickt jedem Mitglied nur seine
eigene Einlass-URL (`?pr=RAUM&pt=TICKET`). Die Startseite folgt
einmal pro Raum automatisch (`spieleabend.went` in localStorage). `shared/room-ui.js` legt diese
Parameter beim Laden wie einen gespeicherten Raum ab, das normale `UI.resume()` des Spiels
übernimmt den Rest (keine Änderung an den `app.js` nötig). Ist der Raum von einer Party, gibt es
„Zurück zur Party“ im Menü (`Spieleabend.startUrl("?party=CODE")`).
`games.json`: `max` (Plätze), optional `hint:false` (kein Hinweis bei zu
großer Party, nutzt gerade kein Spiel).
`PARTY_SECRET` steht in der `.env` jedes Spiels und der Startseite (gleicher Wert, nicht im Repo).

**Wiederverbinden nach Standby/Netzwechsel:** Ein Handy behält oft einen Socket, der offen aussieht,
aber tot ist. Deshalb schickt `room-ui.js` bei `visibilitychange` (sichtbar), `online`, `pageshow`
(bfcache) und alle 10 s, wenn 25 s nichts kam, ein `{t:"ping"}`; der Server antwortet `{t:"pong"}`
(`room-server.js`, fasst den Raum nicht an, hält ihn also nicht künstlich am Leben). Kommt binnen 3 s
nichts, wird der Socket verworfen und neu verbunden (`resume` mit dem Secret), danach „Wieder
verbunden.“. Die Startseite öffnet nach ≥ 8 s im Hintergrund (oder bei `online`/`pageshow`) den
Party-Stream neu, nach einem `act {t:"ping"}`, der bei 404 die Party vergisst.

**Einladungs-Link (Discord & Co):** Der Start-Server ersetzt in `public/index.html` den Platzhalter
`<!--embed-->` durch Open-Graph-Tags (`embed()` in `start/server.js`). `/?party=CODE` nennt den
Host und wie viele schon dabei sind (`parties.peek()`: nur öffentliche Fakten, kein Secret, alles
HTML-escaped); jeder andere Link bekommt den allgemeinen Text. Das Bild `public/og.png`
(1200×630) zeigt Anzahl und Symbole aller Spiele und muss ein PNG sein, Discord zeigt kein SVG.
Nach einem neuen Spiel `node scripts/og-image.js` laufen lassen (`check-games` warnt sonst); die Adresse trägt `?v=<Hash>`,
damit Discord und Cloudflare nicht das alte Bild zeigen. Basis-URL aus `X-Forwarded-Host/-Proto`
oder `PUBLIC_URL`. Der Button „Einladung teilen“ nutzt `navigator.share` (auf dem Handy mit Discord
in der Auswahl), sonst kopiert er Text + Link (nur unter https möglich).

## Deployment

### Dockerfile (wortidentisch in allen Spielen)

Gebaut wird vom Repo-Root aus (Compose: `context: ..`, Build-Arg `GAME` =
Spielordner), damit `shared/` mit ins Image kommt. Das Root-`.dockerignore`
hält den Kontext klein.

```dockerfile
FROM node:22-alpine
ARG GAME
WORKDIR /app/game
ENV NODE_ENV=production PORT=8080 DATA_DIR=/data
COPY ${GAME}/package.json ${GAME}/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY shared /app/shared
COPY ${GAME}/server.js ./
COPY ${GAME}/public ./public
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8080/info >/dev/null || exit 1
CMD ["node", "server.js"]
```

### docker-compose.yml + docker-compose.tunnel.yml

Basis-Compose macht das Spiel lokal im LAN erreichbar (Host-Port
konfigurierbar über eine Env-Var, Default individuell pro Spiel: uno 8080,
schiffe 8081, viergewinnt 8082, wuerfelpoker 8083, maedn 8084, hangman 8085, phase10 8086, kniffel 8087, poker 8088, sudoku 8089, start 8090 …; ein neues Spiel
bekommt von `scripts/new-game` den nächsten freien ab 8110):

```yaml
services:
  <spielid>:
    build:
      context: ..
      dockerfile: <ordner>/Dockerfile
      args:
        GAME: <ordner>
    image: <spielid>:latest
    container_name: <spielid>
    restart: unless-stopped
    ports:
      - "${<SPIEL>_PORT:-<default-port>}:8080"
    volumes:
      - <spielid>-data:/data
volumes:
  <spielid>-data:
```

Tunnel-Overlay hängt den Container zusätzlich ins Docker-Netzwerk von
`cloudflared`, damit der Tunnel ihn unter seinem Container-Namen erreicht:

```yaml
services:
  <spielid>:
    networks: [default, tunnel]
networks:
  tunnel:
    external: true
    name: ${TUNNEL_NETWORK:?TUNNEL_NETWORK in .env setzen}
```

`.env` im Spielordner: `TUNNEL_NETWORK=<netzwerk-von-cloudflared>`, plus bei Portkollision `<SPIEL>_PORT=<frei>`.

Start: `docker compose -f docker-compose.yml -f docker-compose.tunnel.yml up -d --build`

**`container_name` muss dem Hostnamen in `status` (`games.json`) entsprechen** (`http://<container_name>:8080/info`): die Startseite
reicht `/g/<spielid>/` genau dorthin weiter (Proxy). Ein Tunnel-Ingress oder DNS-Eintrag pro Spiel ist nicht mehr nötig; die alten
Subdomains `<spielid>.cool-kidz.net` gibt es nur noch als Weiterleitung auf den Hub.

## Repo-Integration

- Eintrag in `start/games.json`: `id`, `name`, `title`, `desc`, `players`,
  `url` (`/g/<spielid>/`), `status`
  (`http://<container_name>:8080/info`) — daraus baut `spiele-start` sowohl
  die Startseiten-Kachel als auch den `?table=`-Link automatisch
- Icon `start/public/<spielid>.svg`
- Farbe in `TINT` (`start/public/index.html`, gleich `--game-tint` im Spiel) und Name in `GAME_NAMES` (`shared/skins.js`, für die Profilkarte)
- `spiele-start` bindet `games.json` und `public/` per Volume aus dem Repo ein, kein Rebuild nötig. `games.json` ist aber als einzelne Datei eingebunden, und
  `git pull` ersetzt die Datei: der Container sieht die neue erst nach `docker restart spiele-start`. `public/` ist ein Ordner und sofort aktuell
- Zeile in der Tabelle in diesem Repo-Root-`README.md`

## Checkliste: neues Spiel hinzufügen

**Kurzweg:** `scripts/new-game <id> "<Titel>" [--port N] [--sub name] [--max N] [--desc "…"] [--dry-run]`
legt aus `scripts/game-template/` einen lauffähigen Ordner an (kleines Würfelspiel „Pig“ mit
Engine, Server-Adapter, Oberfläche, Tests, Dockerfile, Compose, systemd, Icons), kopiert die `.env` eines
anderen Spiels, wählt den nächsten freien Port und trägt `start/games.json`, `start/public/<id>.svg`, `TINT`, `GAME_NAMES` und
die README-Tabelle ein (Punkte 1, 2, 4 und 5 unten sind damit erledigt). Danach nur noch die Regeln in
`game.js`/`app.js`/`index.html` ersetzen. Die Vorlage hat eigene Tests (`test/`), die im Generat mitlaufen.
Übrig bleiben Punkt 6 (Start auf dem Server) und Committen. Dass der Generator ein Spiel erzeugt, das alles besteht, prüft der CI-Job `generator`. Vor jedem Commit:
`scripts/check-games <id>` (Konventionen) und `cd <id> && npm test`. Ein Spiel, das den Checker nicht besteht, wird nicht gemergt.

Die einzelnen Schritte, falls man ohne Generator arbeitet:

1. Ordner mit `server.js` (Adapter für `shared/room-server.js`, s. o.), `public/{index.html,app.js,game.js,tour.js,sw.js,manifest.webmanifest}`, `Dockerfile`, `docker-compose(.tunnel).yml`, `test/` — bestehendes Spiel als Vorlage kopieren, nicht bei null anfangen
2. `kit.css`/`room-ui.css` und `kit.js`/`room-ui.js` einbinden (Reihenfolge s. o.), `Spieleabend.look()`/`identity()` aufrufen; aus dem Design-System dazu: `data-table`-Regeln mit den Spielfarben für jedes Tisch-Design (Wahl und Übernahme von `?table=`/`?name=`/`?av=` stecken in `kit.js`), `shared/avatars.js` + `shared/profile.js` einbinden (Profil, Statistik-Hook `profile.result`, „Profil & Statistik“-Link), responsives `.avgrid`, `.avbtn`/`.look`/`.seg.tables`-Markup, `showBubble()`-Overlay für Reaktionen, Hauptaktion fest in der Dock-Leiste
3. Server: kommt aus `shared/room-server.js` (`IDLE_TTL`/`ROOM_TTL`, `closeRoom()` für Idle-Cleanup (`reason:"idle"`) und den Host-Befehl `{t:"close"}` (`reason:"closed"`), alle Erstell-Einstellungen im Warteraum änderbar, `/info`-Endpunkt im Standard-Shape) — das Spiel liefert nur Engine + Haken
   Client: „Raum für alle schließen“ (Host, Warteraum + Spielmenü), `gone`-Meldung je nach `reason`
4. `start/games.json` + `start/public/<id>.svg` + `TINT` + `GAME_NAMES` + Root-`README.md` ergänzen
5. Freien Port wählen, `docker-compose.yml`/`.tunnel.yml` nach obigem Muster
6. Auf dem Server: `.env` mit `TUNNEL_NETWORK` (Container im Tunnel-Netz), kein Cloudflare-Eintrag nötig; danach
  `docker restart spiele-start` (liest `games.json` neu). `scripts/e2e/run` und `scripts/e2e/playtest` laufen vorher, lokal
