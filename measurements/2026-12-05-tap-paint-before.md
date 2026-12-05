# Tap → page paint, home tiles, BEFORE (Batch SIMPLE-5, C1)

Run 2026-12-05 09:17 EST, on d277aa5 (origin/main at the batch's start), the built app
(`vite build --sourcemap`) behind the gate's fixture server and proxy.

Parameters
- Clock: 2026-11-02T20:00:00Z (3 PM EST, the fixtures' week); saved spot Virginia Beach Fishing Pier
  (36.8435575, -75.9713104); persona not picked; 390 x 844; service workers blocked.
- Chromium: system Chrome via Playwright, Pixel 7 profile, CDP `Emulation.setCPUThrottlingRate` rate 4,
  CDP CPU profile from the tap to +1.5 s, sampled every 200 µs, mapped through the source maps.
- WebKit: Playwright WebKit, iPhone 13 profile, no throttle (WebKit has none); frame gaps over 50 ms
  from a requestAnimationFrame heartbeat (WebKit has no long-task API).
- Home settled first: every tile filled, then 12 s (pages' code preloaded at 3 s).
- Tap: `touchscreen.tap` at the tile's centre. t0 = the pointerdown's own timeStamp.
- "pressed": first animation frame where the tile matched `[data-pressed], :active`; "shell": first
  animation frame where the tile's page root was in the DOM (.wpage, .spage, .drpage, .tipage--fish,
  .dpage--surf, .tipage--tide, .windtop). Machine load 5.5 (1-min) at the start of the run.
- Script: the session's diagnosis script (c1-diag.mjs); the repo's audit is scripts/audit-tap-paint.mjs.

| Engine | Tile | Pressed ms | Page shell ms | Main-thread blocks after the tap (start, ms) |
|---|---|---|---|---|
| chromium 4x | weather | 63 | 3682 | 3589, then 1289 |
| chromium 4x | surf | never (home closes) | 504 | 255, 130, 161 |
| chromium 4x | tide | never (home closes) | 390 | 170, 598, 610 |
| chromium 4x | wind | never (home closes) | 200 | 126, 129, 266 |
| chromium 4x | sky | 53 | 7176 | 7057 |
| chromium 4x | fish | 67 | 3782 | 3676 |
| chromium 4x | drone | 7238 | 7238 | 7147 |
| webkit | weather | never | 735 | frame gap 717 |
| webkit | surf | never | 93 | — |
| webkit | tide | never | 78 | 126 |
| webkit | wind | never | 38 | 101 |
| webkit | sky | never | 1376 | frame gap 1366 |
| webkit | fish | never | 735 | frame gap 724 |
| webkit | drone | never | 1411 | frame gap 1397 |

What held the main thread (Chromium, self time at 4x, tap to +1.5 s):

- Sky: 6045 ms src/core/skyColour.ts (5153 ms airMass), 296 ms src/core/fireOutlook.ts; inclusive 6356 ms
  under the briefing useMemo (src/lib/useBriefing.ts:413).
- Drone: 6075 ms src/core/skyColour.ts; inclusive 6439 ms under the briefing useMemo; 275 ms restrictions.
- Fish: 3088 ms src/core/skyColour.ts; inclusive 3271 ms under the briefing useMemo (the home's, re-run).
- Weather: 3012 ms src/core/skyColour.ts (the briefing useMemo, 3196 ms inclusive), 1181 ms src/core/modelSkill.ts
  (blendData.ts:186 updateSkill 1095 ms), 691 ms native (Intl.DateTimeFormat construction).
- Tide: 1764 ms native, 1717 ms inclusive under src/lib/tidePage.ts:65 tidePageModel (localDate per turn).
