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

## S2.2 · The radar timeline showed only the current frame

- **The past frames existed.** Live, 30 Nov (measurements/2026-11-30-radar-frames.md): Iowa State tiles at −10, −60 and −120 min all came back 200, with different bytes.
- **Play turned the radar off on its first tick.** The slider sent `showRadar(null)` for every step past 0 (2493cc8, 3 Nov), and the layer in use is read from `radarAt !== null` (1a22289). Play starts at now, so +10 switched the layer off.
- **Scrubbing re-based on the frame it had just asked for** whenever the nowcast hadn't answered (1a22289, a9abd70).
- **Nothing was preloaded.**
- **Why the audit passed:** the gate fixture served one clear tile for every frame (failure mode C).
- **Fix.**
  - Frames are a list, each with its own time: 12 past scans plus 6 nowcast frames, with Iowa State as the fallback.
  - Every step asks for a frame and shows its time.
  - Frames are preloaded as bytes (6 MB cap).
  - Play waits on frames not yet in.
  - The fixture's shower now moves frame to frame, and map layers requires changed pixels on Play.

## S2.3 · The radar's look

- Two radars were stacked in two palettes, seamed where one ended (7369176 on 2493cc8).
- 96% of Iowa State's echo pixels are under 20 dBZ (same measurement file), and they were painted opaque.
- The satellite estimate's alpha dropped at the radar box edge in a straight line (b2f4bdc).
- **Fix.**
  - One rain field, painted in the legend's palette with alpha rising with the rain: 0 below 12 dBZ, solid from 35.
  - The estimate feathers in over 1.5°.
  - The imagery is dimmed under radar using paint properties only.

## S2.7 · Basemap seams and a blurry half

- **Mechanism, proven in code; no screenshot of 26 Nov exists.**
  - The tile loader fails a tile fast by design (3f9ef67, ee13bd8).
  - MapLibre never asks for an errored tile again while it's on screen (`tile_manager.ts` `reload()` skips errored tiles).
  - In its place it draws the nearest coarser tile or the z10 underlay (051aa57): a blurred block with hard tile-edge seams.
- **Fix:** errored basemap tiles are asked for again after 15 s, backing off to 2 min, and at once when the network comes back (`src/lib/tileRetry.ts`).

## S3.1 · Three different moonsets

- **Every screen got the right times from `moonTimesOnLocalDay`. What differed was which rise and set each one picked:**
  - today's calendar day: the Sky card, the map rays and the time bar (7f7a43d), and the Fish page (a9abd70);
  - the set after tonight's rise: the Night page (7cbcb5c);
  - the next event within 12 h: the Fish tile (a548072).
- **Evidence:** at 5 PM on 24 Nov the Sky card, the map and Fish all said set 7:00 AM (that morning's, already past), while the Night page said 8:15 AM Wed.
- **"Wed 23" and "sunrise 7:13".** This was the Night tab's card for 23 **December**, and the moonset and sunrise for that date are right. The bug is the label: it had no month (a9abd70).
- **Fix.**
  - One rule (`src/core/moonPass.ts`), read by every screen; a time shows its day.
  - `cardDay()` adds the month beyond a week.
  - A second-ephemeris (Meeus) test holds rise and set to ±5 min at three places.

## S3.2 · The sky call held Likely on a fast-cloud day, and flipped

- **30 Nov:** `observedDeck` (4fa8d72) took any report up to 75 min old, whatever the cloud's speed.
  - Replay: KNTU's 2:56 PM BKN049 gave Likely from T−90 to T−38.
  - The wind at the deck's height was 24 kt.
  - The satellite, carried to the sunset, saw 0% overhead. IEM had FEW030 SCT250 at sunset.
- **Fix.** A report older than 45 min, with the deck-height wind over 20 kt, counts as scattered unless the satellite carried to the event sees cloud. The replay now gives Possible from T−67. 14 Nov stays Possible or better, and 15 Nov (a fire) stays Likely.
- **The shown report could go back in time:** weather.gov's older report could replace a newer METAR (eaf7629). The newest report per station is now kept.
- **Flips.** The shown word changes only after a new word has stood for 10 min (`src/core/skyCallHold.ts`). There is one store per spot and event, so every screen holds the same word.
- **Not proven:** the 24 Nov flip itself; there is no data for it.

## S3.4 · Wind at 400 ft below the surface wind

- The Drone tile was fixed on 24 Nov (af749e3, a548072). Two screens still read the raw 120 m model value:
  - the Wind page's "At 400 ft" (ad6f5a7): 9 kt under an 18 kt headline;
  - the Drone page's hour bars (d31e85f).
- **Fix.** Both use `droneWindAt`'s rule (`aloftHours`).

## S3.6 · Moment card priority

- There was no NWS warning moment at all, and the Supermoon beat everything (a9abd70).
- On 24 Nov the Shoot persona already put sky first, but a sky moment exists only for a Likely call, so on a Possible evening fish was the only card.
- **Fix.** A Warning in force beats everything; then the persona order, tested for every persona.
- **Open for Jwilly:** should a Possible sky make a card for Shoot?

## S4 · Words

- **Surf (24 Nov "Fair · Rideable" in a cross-shore 13–14 kt, gusts 21–27).**
  - The chop rule's words were "Fair · textured" whatever the speed (8223446, a548072).
  - Now chop at 14 kt or more is "Poor · choppy", and offshore at 20 kt or more knocks quality down one step.
  - Fixture: the archived forecast.
- **Sky.**
  - No source could name an afterglow once the call's window ended. `afterglowNow` now says "Afterglow now · pink overhead" from the sun's altitude, the deck and a lit layer.
  - "clears ~5:16" at 5:16: `modelsClearBy` returned now as a time still to come.
  - "Best view tonight" was hard-coded, so it showed on sunrises (569f4b0).
  - "high cirrus" claimed a cloud type nobody measured; it's now "high cloud", one name in both places.
- **Storm.**
  - Fog never looked at rain or wind (af749e3). A replay said "Fog on the beach" in +RA and "Fog now" in a 25G35 gale.
  - Now fog needs wind ≤ 12 kt and no moderate or heavy rain. Otherwise it's "Low visibility · heavy rain".
  - Warnings in force give the storm words: surf "Storm surf · blown out", fish "Not today · storm".
- **Fish.**
  - "Calm water" ignored gusts and took the whole run (98bdbcc).
  - Now an hour with gusts of 15 kt or more isn't calm, and windows are 3 h at most.
- **Moon colour.** The small moons drew the night's violet (`.calm__lit`, 5e4ac05); they now use `--moon-face`.
- **Not done:** the measured water level (CO-OPS observed isn't fetched); the nearest peak gust; the sky tile in storm mode; "Moon visible?"; km on the Sky color page.

## S5 · Half-built screens

- **Sky in more taps than needed.** a9abd70 wired Sunrise/Sunset's "More details" to the old Sky color page. The N of 5 badge came from dfb852b. The blank "Asking six forecast models…" state (277cbde) waited for its own fetch with the call already in hand. "Best view" (569f4b0) printed nameless shores.
- **Duplicate cams.**
  - The coast list carries Surfchex (free) and Surfline (paid) for the VB pier and Sandbridge, on the same coordinate and facing.
  - The build (e67c14b) rejected only duplicate ids.
  - Proven by test: with the dedupe stubbed out, the VB Pier count is 2.
- **Label collisions.**
  - Any word in the first 15% of a tile picture's row was pinned to the left edge, so "now" and "12:01p" both started at 0.
  - "limit 23" sat at 89% of the drawing and was cut off.
- **Empty Week half.** Surf › Week passed no rows for any tab but Now (a9abd70).

## The surface audit's Preflight door (found on S0's gate)

- `audit-surface` drives Chrome over CDP with touch emulation and a Mac user agent, and the app's iPad check counts that as iOS.
- With S0's iOS default (3D off), the Drone page draws no "Plan the flight", so the door vanished.
- The audit's comment ("the gate's browsers have it on") had only been true by accident.
- The audit now turns Labs on, as the other CDP audits that reach 3D already do.

## S3.5 · "Near you" 80 mi away

- KW96 (Quinton) is 71 mi from Pembroke, and every station the app names is within 15–30 km of the spot. So it was the spot's coordinate that was out there, not the station search.
- **Cause 1, proven in code.** "Right here" saved the label "Near you" keyed to the coordinate (SpotPicker, 1839cbe, 2 Nov), and lastSetup (8c6d136) brought it back on every open. A claim about where the phone is now stayed on wherever the button was last pressed.
  - Fix: a located spot is named for the place from the bundled data, or by its coordinate; it's never called "Near you". A restored setup drops that name.
- **Cause 2, proven in code.** The fix's accuracy was never read.
  - Fix: a fix worse than ±10 km isn't used as a spot, and the picker says so.
- **Also:** weather.gov's station list isn't nearest-first (live: KNTU at 10 km listed before KORF at 8 km). Stations farther than 50 km are now dropped.
- **Not proven:** which cause happened on 24 Nov.

## S5.9 · The map opened from Sky

- **The wrong-spot banner was by design** (7d8c188, 17 Nov): anything within 25 mi of the map's centre showed. Sandbridge is ~12 mi from Pembroke. Now only items at the current spot (within 1 km) show.
- **The banner floated over the home and Sky pages:** it checked only `mode === 'plan'`. It's now kept off while they're open.
- **Not proven, not fixed:** the black map (likely the dark page showing before tiles arrive), the empty sheet, and the banner over controls (possible only in landscape or over the layer chip). Each needs a browser repro first.

## S4 leftovers · what was missing

- **Water level.** The app never asked CO-OPS for `water_level`. In storm mode it now does, for the Tide tile's station, and computes observed − predicted: "Water +2 ft above normal · <station> 3:42 PM". It shows only when the observation is fresh and NOAA published the curve.
- **Peak gust.** The station store held the METARs, but nothing read them for this. The storm card now gives the nearest peak gust (PK WND remark or gust group) with its station and time.
- **Sky tile in a storm.** `stormTiles().sky` was computed but never read. It now shows a computed clearing, or no colour call.
- **Moon visible at rise.** The sunset's gap-toward-the-sun code, run along the moon's bearing at moonrise: likely / possible / unlikely / "the forecast did not say".
- **km on Sky color:** `checkWords` hard-coded km; it now follows the user's unit.

## S2 · The wind bar's ⋯ menu out of reach (found by S2's first gate)

- The menu opened upward from ⋯ inside the sheet: seven items in one column, ~387 px.
- From the home-screen icon its top item reached y 47–91, under the place pill, so Surface couldn't be tapped. On 390×664 it would run off the screen.
- It has been so since the menu moved onto the map's bar (a9abd70, 20 Nov), and surfaced when the new check tapped items one by one instead of swallowing a miss.
- Fix: a fixed sheet at the foot of the screen, with the groups side by side, above the top bar.

## S3.2 · The hold kept "no word yet" (found by S3's first gate)

- While the briefing loads, the first call is null. `holdCall` stored that null as the shown word and treated the first real word as a change to hold for 10 min.
- So home and Sky showed no call for 10 min after every open: longer than any audit waits, and longer than a person looks.
- Printed: shown empty from +0 to +10 min, "Maybe" at +11; with the fix, "Maybe" at +1.
- Fix: a word replaces "no word" at once. A real word going to nothing is still held.
