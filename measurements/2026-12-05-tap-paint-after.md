# Tap → page paint, home tiles, AFTER (Batch SIMPLE-5, C1)

Run 2026-12-05 11:05–11:13 EST: `bash scripts/gate/browser-gate.sh "tap paint"` (scripts/audit-tap-paint.mjs),
the built app from this tree, gate fixture server and proxy, the browser lock held. Before: 2026-12-05-tap-paint-before.md.

Parameters
- Clock 2026-11-02T20:00:00Z; saved spot Virginia Beach Fishing Pier (36.8435575, -75.9713104); 390 x 844;
  service workers blocked.
- Chromium: system Chrome, Pixel 7 profile, CDP `Emulation.setCPUThrottlingRate` 4. WebKit: iPhone 13 profile.
- Home settled: tiles filled, 4 s, then the main thread quiet for 2 s (no frame over 50 ms), then the tap.
- Two fresh loads per tile (a single tap, a double tap 70 ms apart); the faster of the two counted.
- t0 = the pointerdown's timeStamp. Pressed / shell = a task posted from the first animation frame that showed the
  tile marked pressed / the tile's page root (runs once that frame has painted).
- Note: the before file counted the frame that first saw it (and :active for pressed); this run's measure is the
  same frame plus its paint, so it is slightly stricter.

| Engine | Tile | Pressed ms | Page shell ms | Longest task ms | Before: shell ms |
|---|---|---|---|---|---|
| chromium 4x | weather | 23 | 152 | 64 | 3682 |
| chromium 4x | surf | 22 | 434 | 178 | 504 |
| chromium 4x | tide | 21 | 347 | 167 | 390 |
| chromium 4x | wind | 21 | 410 | 255 | 200 |
| chromium 4x | sky | 21 | 158 | 71 | 7176 |
| chromium 4x | fish | 21 | 162 | 70 | 3782 |
| chromium 4x | drone | 22 | 172 | 260 | 7238 |
| webkit | weather | 8 | 47 | — | 735 |
| webkit | surf | 8 | 87 | — | 93 |
| webkit | tide | 10 | 73 | — | 78 |
| webkit | wind | 7 | 69 | — | 38 |
| webkit | sky | 5 | 45 | — | 1376 |
| webkit | fish | 7 | 40 | — | 735 |
| webkit | drone | 7 | 65 | — | 1411 |

Every double tap left exactly the tile's own page up (14 of 14).

Budgets (pressed < 100 ms, shell < 150 ms): every pressed passes in both engines; every WebKit shell passes.
Over the shell budget at 4x CPU: weather 152, sky 158, fish 162, drone 172 (a few ms), and the map's pages
surf 434, tide 347, wind 410 (the map mounts and decodes its tiles on the main thread before the page paints).
Wind's before figure (200) was measured with the frame-that-saw-it rule and on a page that was not yet waiting
for a quiet home; it is not a like-for-like regression claim either way.

Raw log of this run: the session's c1-tap-paint-after.log.
