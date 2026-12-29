# System: Aufnahmen und Musik (`shared/audio.js`, `scripts/sounds.js`)

Für Spiele, die mehr brauchen als die kleinen Töne aus `kit.js`: Minigolf und Würmer. Kart hat seine eigene Fassung (`kart/public/sound.js`), weil dort Motoren und Schlussrunden dazukommen.

- `window.GameAudio({ files, cache, on, vol, music, level, same, gap })` liefert `play`, `hold`, `quiet`, `radio`, `jingle`, `around`, `state`. Ein Spiel setzt darauf ein eigenes `sound.js`, das nur weiß, was wozu gehört.
- `play(name, { v, rate, pan, wait, own, cut })` = ein kurzer Ton, `same` = Varianten, die sich abwechseln. `hold(key, name, g, rate, pan)` = Dauerton, jedes Bild neu setzen, 0 blendet aus.
- `radio(names)`: ein Stück, Pause (`gap` in Sekunden), das nächste, nie zweimal dasselbe hintereinander. Ein laufendes Stück spielt beim Ortswechsel zu Ende; leere Liste = Stille. Es ist immer nur ein Stück entpackt im Speicher (drei Minuten sind gut 45 MB, darum höchstens etwa 190 s).
- `around(name)` = Umgebung als lange Schleife. Länge auf die Probe genau in `music.json`, wiederholt wird ab 0,15 s, darum ist die Verzögerung am Dateianfang egal.
- `fx.mp3` + `fx.json`: alle kurzen Töne hintereinander, der Klick bei 0,1 s misst die Verschiebung des Decoders.
- Lautstärke ganz am Ende, hinter dem Begrenzer, sonst gleicht er das Leiserstellen wieder aus.
- Dateien liegen je Gerät im Cache des Spiels; der Service Worker darf `/sound/` nicht anfassen und den Cache beim Aufräumen nicht löschen.
- **Neu schneiden:** `node <spiel>/tools/sounds.js <Ordner mit den Aufnahmen> <ffmpeg> [fx|amb|mus]`. `Snd` (Ausschnitt einer Aufnahme) mit `pitch`, `lp`, `hp`, `fade`, `loop`, `loud`, dazu `mix`. Schreibt die Version `FILES` in `sound.js`. Die Rohaufnahmen liegen nicht im Repo, die Nummern stehen in den Credits.
- Nur CC0 nehmen (das Repo ist öffentlich): BigSoundBank, OpenGameArt, Kenney. Artur will keine errechneten Töne in 3D- und Action-Spielen.
