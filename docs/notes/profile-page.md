# System: Profilseite und Shop (`start/public/profile.html`, `achievements.js`, `sync-ui.js`)

- Drei Reiter (`showTab`): Übersicht, „Shop & Aussehen“ (`#shop`), Level & Erfolge. Nicht noch mehr Reiter.
- Shop: Bereiche von der Person nach außen (Avatar, Hüte, Rahmen/Formen, Schild, Würfel, Farben, Designs), `section()` baut eine Kachelgruppe, `renderPlPreview` die feste Vorschau, Anprobe über `tryOn`. Kauf `buyItem` → `SAProfile.buy`.
- Level: `renderLevel` zeigt nur die nächsten besonderen Belohnungen, Kisten über `SASkins.levelWindow` (`showLevelWindow`).
- Erfolge: `SAAch.list(ctx)` aus Statistik und Look, Stufen b/s/g/p, einmalige XP (`pay`), Serien teilen sich eine Medaille. Meisterstücke kommen über `Spieleabend.feat`.
- Sicherungscode „SA1.“ + Base64url-JSON (`restore`), Geräte verbinden über `sync-ui.js` (QR → `#verbinden=CODE`).

## Regeln
- Farben auf einer Seite, keine Unterreiter; Preise immer als normaler Preis auf dem Knopf; keine losen Pillen, die umbrechen (`.segs`, `.shopcats`, `.opts` nehmen).
- Neues Shop-Teil: Katalog in `progress.js`, Aussehen in `skins.css`/`skins.js`, mit allen Spielen zusammen ausrollen.

## Fallen
- Tisch-Liste und Einstellungs-Handler gibt es hier und in `index.html` doppelt: beide ändern.
- Vorschau und Raster bei 2560 px und am Handy ansehen.
