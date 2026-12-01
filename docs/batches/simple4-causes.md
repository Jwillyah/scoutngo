# SIMPLE-4 causes

One entry per bug: what, why, and the commit that brought it in. Evidence is printed, not assumed.

## The home's weather strip held 0 hours on the gate's first looks (SIMPLE-3 leftover)

- **What.** On 25 Nov, under a full gate, home fit's first three looks (390×844 tab: Surf, Surf 3 PM, Fish) found the strip with 0 hours. Every later look had 48, and home fit alone passed.
- **Why: two parts.**
  1. The tile draws the strip from the forecast's hours and nothing else (`src/components/TileHome.tsx`, WeatherTile: `stripFrom(w?.strip ?? [], now)`). Until the forecast answers, the strip is an empty box. The temperature had a light bar (`Skel`) for that wait; the strip had nothing.
  2. home fit read the home on a clock: the parts appear, then a fixed `waitForTimeout(4000)`. On a cold gate server, under six lanes and an already loaded machine, the first looks' forecast took longer than that.
- **Evidence** (instrumented home fit, alone, quiet machine, 30 Nov):
  - In 2 of 35 looks the home drew while the weather tile was still loading (`data-loading` set, temperature empty). At that moment the strip had 0 slots.
  - In every other look it had 48 at the first read.
  - So the empty strip is exactly the forecast's wait, and the fixed 4 s is what turned a slow first answer into a failure.
- **Brought in by:**
  - a548072 (24 Nov, the 48 h strip), which drew no placeholder;
  - home fit's fixed settle wait, from 3da17e3 (11 Nov).
- **Fix.**
  - The strip is never empty (`src/core/homeWeather.ts stripState`): light bars stand in for the hours while the forecast is on its way, and when the forecast answered with none, it says "The hours didn't load".
  - home fit waits for the strip's own state (up to 20 s), and names a strip still waiting.
  - Test: `tests/homeWeather.test.ts › the strip is never empty`.

## S0 · Fly / 3D took the whole app down out of memory (29 Nov, 5:27 PM)

- **What.** Every mid and far ring tile of the 3D ground asks for a water mask (`src/three/world/ground.ts` `heightsFor(..., waterZ = 12)`). At the Virginia Beach pier that's 149 tiles, all started in one task after the first useful frame. Each made a 1024×1024 canvas (4.2 MB) before awaiting its vector tiles, never shrank it, and kept a 4.2 MB `getImageData` copy in its closure (`src/three/world/waterMask.ts`). Worst case: 149 × 4.2 MB of canvases plus as much again in copies, in one burst, for 3D and Fly alike.
- **Why nobody saw it.** Settings › Debug's memory line counts GPU textures, buffers and the drawing buffer only. 2D canvases and readbacks are invisible to it: a check on the wrong object (failure mode C).
- **Why it became Safari's "A problem repeatedly occurred".**
  - e45f4a4 (18 Nov) turned Labs 3D on by default on iOS.
  - A lost context was rebuilt automatically (twice, 3 s timer; unlimited since 5285704).
  - After an out-of-memory reload only a sessionStorage marker existed (21f9f61), cleared on read, so the next tap opened the same view at the same size.
- **Brought in by:** a31a0e7 (1 Nov, "3D water: the coastline as the map draws it").
- **Evidence** (`tests/waterMaskMemory.test.ts`, a fake canvas that counts its bytes, 12 masks at once):
  - old code: 12 canvases, peak 50.3 MB, still held after 50.3 MB, the whole RGBA kept per mask;
  - now: peak 4.2 MB, 0 MB held after, 128 KB of bits per mask.
  - Not measured on an iPhone: Playwright's WebKit has no memory cap.
- **Fix.**
  - The mask's canvas is drawn, read and shrunk to 0×0 in one synchronous step, keeping 1 bit per pixel.
  - Any failure (lost or refused context, over budget, a reload while 3D/Fly was open) is kept on the phone (`scoutngo.3dFailed.v1`). After that, every way in shows "3D needs more memory than this phone allows · Back to 2D", with Try again as the only way back; nothing retries by itself.
  - There is a hard budget with a floor estimate before building.
  - Labs 3D is off by default on iOS (`IOS_LABS_3D_DEFAULT_ON = false`) until 10 opens each pass on a real iPhone.

## S1.3 · Drone Airspace and TFRs stuck on "checking…" on the phone

- **Not the server.** A probe on 30 Nov at ~20:45, sending only the identity header and no place: FAA WFS 200 in 939 ms; `/api/tfr` 200 in 729 ms. The service worker passes `/api/` through.
- **TFRs.** In `src/lib/faaLiveData.ts`:
  - one in-flight ask per layer was shared for the whole session;
  - it awaited Cache Storage with no time limit, and only the fetch had a timeout.
  - One ask that never settled held every TFR line until the app was killed. The new test "a Cache Storage that never answers" stays pending on the old code.
  - Brought in by d31e85f (16 Nov).
- **"Still reading the FAA data".**
  - DronePage threw a failed read away (`() => undefined`, 60af3de, 17 Nov).
  - `src/lib/airspace.ts` and `restrictions.ts` kept a rejected `import()` for the session (`loading ??=`, f3b9500 / d68848d). WebKit keeps a failed module load for the session (documented in `lazyPage.ts`).
  - cf9072d (20 Nov) added a 2.3 MB chunk to that load.
- **Not proven:** which of these fired on the phone. Both are fixed, and both now write to Settings › Debug › Last errors.
- **Fix.**
  - Answer within 10 s: the kept copy with its time, or "couldn't reach the FAA" with Retry.
  - A stuck ask is released, and a failed chunk load isn't kept.
- **Unrelated:** the baked UASFM extract going superseded on 26 Nov (re-baked in its own commit). It feeds only a note.

## S1.5 · Plan a shoot pops up from sheet actions and layers

- **What.** PlanMode shows the shoot card for `planner || selected !== null || placing`. A new position is selected automatically (5e4d26d), and `spent()` in `src/lib/planner.ts` cleared the planner ask but not `selectedId`/`placing`: a second source for one fact (failure mode A), left by ae3b692 (20 Nov).
- **How it shows.** After Plan a shoot › add a position › home › map, a card's ×, a chip tapped twice or the sheet handle brought the planner back.
- **Why the audit missed it.** The audit only walked a phone that had never planned (failure mode C).
- **Fix.** The map gets the selection only while the view holds the ask (`whilePlanning`). `audit-planner` now plans first, then walks the handle, every chip and every Layers button.

## S1.4 · Find a spot's X, and Back lag (no fix)

- The X's logic is right, and `audit-pages` clicks it in Chromium.
- Candidates, none proven:
  - the search box is focused on open (a9abd70) and the iOS keyboard shifts the fixed layer;
  - the X scrolls away with the list;
  - the Back lag is the home remounting ~20 data hooks.
- It needs a phone or a WebKit keyboard repro before a fix.

## S2.1 · The wind layer drew nothing on the phone while the audits passed

- **What.** With HRRR at 400 ft, or HRRR on any hour past ~43 h, every grid point came back null, so there was no colour, no particles, and "No wind here".
- **Why.**
  - The request asked `models=gfs_hrrr` alone. Open-Meteo's HRRR has no 120 m level and stops at its run's end.
  - The gate's stand-in (`scripts/openMeteoFake.mjs`) answered every model and level with numbers.
  - `audit-wind` refused the grid outright (503), and `audit-map-layers` read the canvas with getImageData, not the glass.
  - A check on the wrong object (failure mode C).
- **Brought in by:**
  - 981ef16 (9 Nov, HRRR-only request);
  - 7369176 (9 Nov, 120 m level);
  - a9abd70 (20 Nov, model and height in the bar's ⋯);
  - 281252a (30 Oct, the audit's 503).
- **Evidence** (live Open-Meteo, 36.85,-75.97, 144 h, 30 Nov): `wind_speed_10m_gfs_hrrr` null 101/144 from 2 Dec 19:00; `wind_speed_120m_gfs_hrrr` null 144/144; best_match and ecmwf null 0. `npm run smoke:wind` after the fix:
  - HRRR 10 m at +60 h: 25 of 25 painted;
  - HRRR 120 m now: 25 of 25 painted;
  - HRRR alone before the fix: 0 painted.
- **Not proven:** that this is exactly what the phone showed on 26 Nov.
- **Fix.**
  - HRRR is asked with the blend (`gfs_hrrr,best_match`), and each hour falls back to the blend where HRRR has no value (`src/core/windFill.ts`).
  - The stand-in now answers HRRR as the live service does.
  - Both audits check pixels on the glass (screenshots with and without the wind canvases), and there's a live smoke check.

## S2.4 / S2.5 · Lines over weather layers; the readout off "now"

- **2.4.** SIMPLE-2 5.4 (a9abd70) gated only the sun and moon rays. Shadows read `showSun` alone, planner positions had no rule, and storm layers didn't count as weather. One rule (`pinExtrasShown`) now hides them all.
- **2.5.** The surf call was asked only while `headline !== null` (d9f5f4b, 17 Nov), and the headline is null more than 1 h off now. So the readout fell back to a raw swell partition ("0.3 ft" against the tile's "2–3 ft"), and showed the station's now beside a forecast hour. Now the readout shows the hour's surf call (or the day's, marked), and the station line is hidden off now.
