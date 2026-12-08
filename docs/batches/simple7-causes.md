# SIMPLE-7 · causes

## S2.1 · "Fails on cellular" (7 Dec, 12:51 PM on 5G near Norfolk; 1:54 PM on Wi-Fi)

Three causes, found in this order; the carrier address was the smallest of them.

1. **No build reached a phone after 11:54.** Every Vercel deploy from b5ccf3a
   (SIMPLE-6 H7 part 2, 12:26) to 98ddb6c failed. Vercel's log:
   `The Edge Function "api/forecast" is referencing unsupported modules:
   __vc__ns__/1/api/home.js: ../src/lib/tideSheetData.ts, ./forecast.ts`.
   api/home.ts was an Edge Function importing files of this repo by their .ts
   names, which the edge bundler refuses. scoutngo.com kept serving d7e502f
   (the build stamp in its index.html), and /api/home answered 404. The gate
   never bundles the functions, so nothing local could see it. Introduced by
   b5ccf3a. Fixed in bed0b29 (home on the Node runtime;
   tests/apiRuntime.test.ts refuses an Edge Function with a relative import).
   Consequence: everything committed on 7 Dec after 11:54 (D1's coloured surf
   tile among it, S2.6) was never on the phone during the field test.
2. **Every Node function that imports this repo crashed on Vercel.** After
   bed0b29 deployed, /api/home answered 500 FUNCTION_INVOCATION_FAILED, and so
   did /api/calendar and /api/pirep (older; the same shape): `Error
   [ERR_MODULE_NOT_FOUND]: Cannot find module '/var/task/src/lib/
   tideSheetData.ts' imported from /var/task/api/home.js`. Vercel compiles each
   file to .js and keeps the `.ts` in the import. Reproduced locally with
   `vercel build` (the same crash loading .vercel/output/functions/api/
   home.func/api/home.js in Node), fixed by api/tsconfig.json with
   `rewriteRelativeImportExtensions` (the builder reads the tsconfig nearest
   the function): after it, home, calendar, pirep, forecast, buoy and search
   all load from the build output, and home's handler answers 200 with its
   10-minute CDN header. When calendar and pirep started failing was not
   traced in this run.
3. **The phone asked Open-Meteo itself first.** Since Batch DRONE 0.5 the
   store asked Open-Meteo from the phone and went through the forecast cache
   only after a refusal or no answer. Behind a carrier's shared address (CGNAT)
   the free per-address limit is everybody's; the 1:54 "Weather service busy,
   retrying in 1 min" is that refusal. bed0b29: with the cache set, every
   forecast goes through it only.

Live proof, 50 phones on one address: `node scripts/live-cellular-50.mjs`.
Before the tsconfig fix (bed0b29 deployed): measurements/2026-12-07-cellular-50-before.md
(/api/home 500 for all 100; the wind through the cache: the first fifty all
went to Open-Meteo, 3 of them 504; the second fifty all answered from the
cache). The CDN does not collapse requests that arrive together before its
first answer is kept; the script judges the second fifty.
Options for a key or our own server: docs/forecast-hosting-options.md.

After the tsconfig fix (1011320 deployed): measurements/2026-12-08-cellular-50-after.md.
All 200 requests answered 200, none refused; the second fifty all came from
the CDN (median 62 ms). /api/calendar and /api/pirep run again (400 and 405
are their own answers to a bare GET).

# The other pieces (agents' notes, as written)

## s0small (agent notes)

### s0small · causes (SIMPLE-7 Section 0: H9 threshold, D1.3, D1.5)

## H9 · "Dramatic sky now" fired only from 4:31 PM on 6 Dec
- What: the 6 Dec fixture (fixtures/truth/2026-12-06-norfolk-sunset.json) said nothing 4:15-4:30 PM though the deck, the gap and the low sun were all there.
- Why: the motion gate used deckMotion.ts FAST_CLOUD_KT = 20 kt; the models' wind at the deck's layers for the 4 PM hour was 18.7-18.8 kt. 20 kt was the batch's arbitrary number (SIMPLE-7 Section 0.2).
- Introduced: d7e502f (SIMPLE-6 H10 + H9), which reused the stale-deck rule's FAST_CLOUD_KT.
- Evidence ($S/s0small/probe-h9.ts, per minute 15:00-18:30 EST, the test's own inputs):
  - before (20 kt): `6 Dec fires: 16:31-16:58 (28 min)`; `4 Dec fires: never`
  - after (15 kt):  `6 Dec fires: 16:15-17:44 (90 min)`; `4 Dec fires: never; 4 Dec wind aloft 38 kt`
  - 16:15 is the KCPK 4:15 PM report (the first with the deck); 16:14 has no deck: nothing.
- Finding, NOT fixed (outside the piece): there is no lower bound on the sun. dramaticSky.ts only checks sunAltDeg < SUN_UNDER_DEG. With 15 kt the 6 Dec fixture now fires until 17:44, sun about -10.5° (suncalc in this app returns degrees; sunset 16:48). Before, the 5 PM hour's winds hid this only by luck (it stopped at 16:58). "bright gap" toward a sun 10° down is not a thing the app knows. Suggest a floor (e.g. civil dusk, -6°) as a separate decision.

## D1.3 · the Wind tile had no calm word
- What: 3 kt WSW at Virginia Beach showed "offshore" (or "offshore at Virginia Beach") as if the wind blew; the addendum asked for "Calm · offshore" under 5 kt.
- Why: never built (simple6-decisions.md: "D1.3 ... not done"). windTileLine (0bd0686) takes the side word as is.
- Evidence: tests/windCalmWord.test.ts, 3.2 kt from 247.5° at a 95° beach: side 'offshore', line now [{ 'Calm · offshore' }, { '· gusts 6 kt', give }].

## D1.5 · a dot on a grid line read whichever cell the floor picked
- What: between a 200 and a 300 ft cell the ceiling was the floor's cell (src/core/faaGrid.ts lookupCell, f3b9500), so a dot a few metres east of the line read 300; nothing said it was on a line.
- Introduced: f3b9500 (baked FAA grid, floor lookup); headline words d31e85f.
- Evidence (tests/gridLine.test.ts, a real baked line, KORF, lon -76.175 at 36.8292 N): `lookupCell(... line + 5 m)` = 300 (the bug); `facilityCellAt` now 200 for -20..+20 m, line [200, 300]; headline "Class … · on a grid line · using the lower 200 ft"; 60 m east: "max 300 ft here".

## speed (agent notes)

### speed (SIMPLE-7 Section 0.1, H7 cold speed) · causes

## 1. The ASOS station list was in the home's boot code
- What: src/data/asosStations.ts (104 KB raw, 38.7 KB gzip -9; 36.5 KB as built) shipped inside boot-*.js, downloaded before the first number.
- Why: nine of its ten importers already used import(), but src/lib/dramaNow.ts imported it statically, and dramaNow is reached from TileHome (useBriefing). vite.config.ts's manualChunks puts the static closure of src/main.tsx in 'boot', so the one static edge pulled the whole list in, and every dynamic import of it resolved into boot too.
- Introduced: d7e502f (SIMPLE-6 H10 + H9, "Dramatic sky now"), `git log -S"import { ASOS_STATIONS } from '../data/asosStations.ts'" -- src/lib/dramaNow.ts`.
- Evidence: $S/speedtools/graph.mjs (static closure of src/main.tsx from source) listed asosStations only via dramaNow; the built boot chunk after the fix ($S/speedtools/analyze.mjs -> after.json) has no asosStations module and dist/assets/asosStations-*.js is its own file. boot-*.js gzip -9: 350,867 B at 98ddb6c -> 312,349 B after.

## 2. The speed measurement dropped /api/home's answer (the check pointed at the wrong object)
- What: every cold run of scripts/measure-home-speed.mjs since b5ccf3a timed a home that threw away the boot answer from /api/home and asked Open-Meteo again after the code came down (4 api.open-meteo.com forecast requests + marine in every cold run's log, at ~3.75 s).
- Why: the script moves the page's Date back to the fixtures' week (2026-11-02); api/home.ts stamps `at` with the server's real clock (7 Dec); src/lib/homeBoot.ts bootAnswers drops an answer stamped more than 60 s ahead of the phone (`a.at > now + 60_000`). On a phone the two clocks agree, so the measurement was slower than a phone and was not timing H7 part 2's main change.
- Introduced: the clock shift in 2d67d6b (H7 first part); the stamp check with /api/home in b5ccf3a (H7 part 2). Neither is wrong alone.
- Fix (harness only, no app change): scripts/gate/homeSpeedProbe.mjs shiftHomeAnswer moves the answer's `at` by the same offset as Date. Evidence: see the probe lines in the decisions file (open-meteo requests with and without the shift).

## surfacc (agent notes)

### surfacc · S2.2 (surf call too small) and S2.5 (contradictions between surf words)

Evidence printed by throwaway scripts in $S/surfacc-diag/ (diag.mts, diag2.mts,
diag3.mts), run with node 25 against the worktree's own src. Data fetched the
evening of 7 Dec (identity header `ScoutNGo (+https://github.com/Jwillyah/scoutngo)`,
nothing else): Open-Meteo Marine at 36.72,-75.93 with the app's MARINE_NAMES and
past_days=1, Open-Meteo wind there, NDBC realtime2 44099/44100 .txt and .spec.
Kept as the fixture tests/data/surf-2026-12-07-sandbridge/.
Spot: Sandbridge (src/data/surfSpots.ts), facing 73°, VB region factor 0.833.

## S2.2 · The surf call is too small

### The batch's cause, checked: half right

"The 8 s SE energy is labeled 'wind waves' and left out of surf height."

- **Labeled wind waves: TRUE.** 44099 at 13:26Z (8:26 AM EST): WVHT 1.5 m (4.9 ft),
  DPD 8, split `SwH 0.1 SwP 10.5 E · WWH 1.5 WWP 7.7 SE`. 7.7 s sat between
  WIND_SEA_MAX_S (6) and SWELL_FROM_S (8), where seaKind kept the source's own
  name, so it was "Wind waves" and the 0.3 ft 10.5 s E swell was "Swell":
  ```
  seaNow parts [["Swell",0.33,10.5,90],["Wind waves",4.92,7.7,135]]
  ```
  That is the "swell 0.3 ft 11 s E" on the page, and seaNow's period ("11 s at 44099")
  read that part too. Introduced by d9f5f4b (FIX Section 3, 17 Nov: the "between"
  band in seaKind and the named() "Wind waves" join).
- **Left out of surf height: FALSE.** Every part goes into the face by energy
  (surfTransform seaFaceFt), the buoy's too:
  ```
  buoy face at beach (all parts) 2.17
    buoy part {"heightM":0.1,"periodS":10.5,"fromDeg":90} face 0.26
    buoy part {"heightM":1.5,"periodS":7.7,"fromDeg":135} face 2.15
  ```
  The forecast's own parts are all in too (forecastSeaParts includes wind_wave and the
  remainder of wave_height).

### The real cause of 1–2 ft: the lean to the buoy was capped at 1 ft

- The forecast itself had the sea short: at 13:30Z swell 0.52 m **5.2 s** SE, secondary
  0.26 m 6.55 s ENE, wind waves 0.6 m 2.8 s; the face at the beach 0.70 ft.
- The buoys disagreed with it by 1.47 ft, and cappedMiss held the lean to LEAN_CAP_FT
  (1 ft) whenever **the buoy and the forecast** disagreed by more than DISAGREE_FT:
  ```
  lean { at: 1796649960000, missFt: 1 }
  UTC 13:30  forecastFt 0.70 centre 1.69 lean 0.99 range 0.99 2.69 windKt 11.4 side Offshore chop false wsDom true => 1–2 ft Poor | clean, offshore
  ```
  So exactly when the buoy says the forecast is more than a foot off, the app followed
  it only a foot. Introduced by 8223446 (DRONE Section 1, 16 Nov), aimed at 14 Nov's
  bay-mouth NW wind sea; that case is now handled by seaReach weighting and the
  FLOOR_SHARE floor.
- 44100 (Duck FRF, 60 km) agreed with 44099: 13:30Z 1.6 m, WWH 1.6 m 7.1 s SE.

### The fix, and the case it must not break
cappedMiss now follows agreeing buoys the whole way only when their sea at the beach is swell
(no buoy wind-sea dominated). Uncapping on agreement alone broke 16 Nov (tests/surfNoBoundary.test.ts):
```
44099 15:26Z split {swellM 0.2, swellS 11.8, windWaveM 1.1, windWaveS 5.6 NE} face 2.12
44014 15:20Z (no split) face 2.30 · 44100 15:30Z windWave 1.4 m 5.7 s NNE face 2.28
facing 80 forecast 0.98 lean 1.25 centre 2.23   (truth knee to thigh, 1–2; capped: 1.97)
```
### After the fix (same scripts)
```
lean { at: 1796649960000, missFt: 1.4651879737628382 }
seaNow parts [["Short-period swell",4.92,7.7,135],["Swell",0.33,10.5,90]]
UTC 13:30  forecastFt 0.70 centre 2.15 lean 1.45 range 1.45 3.15 windKt 11.4 side Offshore chop false wsDom false => 2–3 ft Poor-Fair | clean, offshore
```
Surfline 2–3 ft Poor–Fair. The fixture test asserts 2–3 ft at 8:50 AM with both buoys
(tests/surfSandbridge7Dec.test.ts) and 0–1 ft with no buoy (the model alone).

## S2.5 · Contradictions between surf words

### 11 kt offshore labelled "choppy"
diag2.mts, a SW 220° 11 kt station report at 10:30 AM over the fixture, buoy split as above:
```
2026-12-07T15:42:00Z home windKt 11.1 side offshore chop true shape Bumpy => 1–2 ft Poor · choppy | bumpy, offshore
```
"offshore" and "choppy" at once. Two definitions of offshore: the side every screen says
(coastFacing windSide: within 45° of straight offshore; 220° is 147° off a 73° facing)
and seaChop's nearOffshore (within OFFSHORE_HALF_DEG, 30°; 220° is 33° off 253°). With
the 7.7 s sea counted as wind sea, windSeaDominates was true and seaChop fired at 11 kt.
Both introduced by d9f5f4b (FIX Section 3). After the fix: `chop false shape Clean => 2–3 ft Poor-Fair | clean, offshore`.

### "Choppy · cross-offshore" on the Surf page while home said "offshore"
Code paths, two sources for the side word (failure-modes A):
- Home Wind tile (src/components/TileHome.tsx): `windSideAt(wind?.fromDeg, brief.facing, …)`,
  the minute's wind (windAt, station-nudged) against the briefing's facing.
  windSideAt from b56e824 (7 Dec), the side word from SIMPLE-5 2.3.
- Surf page hero (src/lib/surfTapIn.ts surfSub): `sideWord(head)`, the surf hour's
  half-past wind against the surf beach's facing (sea.facing).
- And the Surf page worked its own read: `surfNowFrom(sea, stats, now, tz, station)` with
  the station passed again, while useSurfNow (the home's) passes `measured = null` once the
  hourly wind already leans to that station ("One lean, not two"). Same object in name,
  different inputs (d9f5f4b introduced the page's call with station).
A wind near the 135° line (205–215° at a 73° beach, 1 Dec–7 Dec SW winds) reads offshore
on one and cross-offshore on the other. Not reproduced to the exact minute (the phone's
station report is not archived); shown by the code path.

### "clean 8a–9a" beside "BEST 10a–12p"
Code path (src/components/SurfTapIn.tsx, since 38491e2, 24 Nov): the bars start an hour
before now (BARS_BEFORE_H) and were lit with every surfRuns run in them, past ones too;
the Best row is surfWindow, the first run *not yet over*. At 9:20 AM with clean 8–9 and
10–12: the chart lit and labelled "clean 8a–9a" (over), Best said 10a–12p. Replayed in
tests/surfOneWord.test.ts ("before" case prints both runs and Best = the second).

## w1 (agent notes)

### w1 · SIMPLE-7 Section 1 (W1) · causes

W1 is a new screen, not a bug fix; no defect was diagnosed in this piece.

One finding while building, checked and NOT a bug: `getPosition(...).altitude > -0.8` in src/components/WeatherPage.tsx and WeatherHome.tsx looks like a radians/degrees slip, but this repo's suncalc 2.0.2 returns degrees and a compass azimuth. Evidence:
`node -e "const s=require('suncalc'); console.log(s.getPosition(new Date('2026-12-07T17:00:00Z'),36.85,-76.0))"` -> `{ azimuth: 181.19152333497698, altitude: 30.509486406629133 }`.

## s2small (agent notes)

### s2small · SIMPLE-7 S2.4, S2.6, S2.7 · causes

## S2.4 · Buoys tab said the same number twice
- **What.** The header drew the buoy's height as a big number (`dhead__big`, "4.9 ft"), then "44099, the forecast's buoy", then the forecast line "…as faces ≈ 2.3 ft, forecast …", then a separate faces line "44099 as faces at this beach ≈ 2.3 ft". The map pill and the list row repeat the buoy's height below. So 4.9 was in the big number, and 2.3 twice in the header.
- **Why.** Three batches each added a line to the header and none took one away: the big raw number (3e182a7, NOW Section 2), the faces line (e60c752, Beach Section 2, "one buoy→beach number"), the forecast line's "as faces ≈" (NOW Section 2.3).
- **Evidence.** Rendered on bed0b29 with facing 80 (fixture of buoysPageV2.test.tsx): `Near Sandbridge 2.3 ft 44099, the forecast's buoy · 8 s from the ESE … 44099 as faces at this beach ≈ 1.4 ft` (the old test asserted both strings).
- **Where the "≈ at this beach" number comes from.** It exists: `buoyFaceFt(reading, facing, factorHere(venue))` (src/core/spotSkill.ts), the Surf page's own buoy→beach function. Used as is; null facing → no beach number.

## S2.6 · Home tiles
- **Drone "28 kt" over "28 kt at 400 ft".** With no drone (no tag) the value was `dSpeed` and the line `${dSpeed} at 400 ft`: the same speed twice by construction. Since 38491e2 (value) / a9abd70 (line).
- **Drone chart, no scale, empty area.** `BarsPic … floor={15}` (a9abd70): top = max(15, limit, hours) × 1.12, no label. At 5 kt the bars filled a third of the box; with no drone the 15 kt floor kept room for a limit line that is not drawn.
- **"RAIN IN 6 M".** `leadWords` wrote minutes as "m" (a9abd70) and `.hmoment__eyebrow` set every eyebrow `text-transform: uppercase`. The rain comment in homeTiles.ts always said "Rain in 20 min"; the code never did.
- **Skeletons over saved numbers.** Two paths, both in the snapshot rule (38491e2, src/lib/homeSnapshot.ts):
  1. A failed refresh SETTLES with nothing: `watchBriefSea` puts `{ marine: null, wind: null }` when both fetches fail on the first ask of a session (`w ?? had?.wind ?? null`, 098741a), `settled.sea = s !== null` is then true, and `choosePart` shows a settled live value over the held one, and `useHomeParts` HOLDS it, overwriting the saved good one on the phone. Weather tile: `tempC/hiC/loC` null → "— · H— L—"; `strip` null → `stripState` 'none' → "The hours didn't load".
  2. Not settled and the held part older than `SAVED_MAX_MS` (6 h) → skeleton (grey bars), then after 8 s the empty live value (path 1's words). On cellular all day (S2.1), the morning's numbers were past 6 h by 10:42 / 1:54.
- **Evidence.** New test src/components/homeLastSaved.test.tsx renders TileHome with a weather part held 8 h earlier the same day: before, the 6 h rule returns null (asserted: `choosePart(weather, false, held 8 h, false, now) === null`, the skeleton); now the tile shows "Partly cloudy · H57° L43°" and its hours.
- **Surf tile colours.** D1 (4aac1c7) colours each bar by `surfQualityTone`; deploys failed from b5ccf3a until bed0b29 (S2.1), so phones never got it. No code change here (surfacc owns the surf files). Screenshot check: see the report.

## S2.7 · "How we got this" leaked code
- **What.** WeatherPage's how-text ended "(src/core/nowcast.ts)" (67e03c3, Pages Section 2). The scan found three more on screens: About/How's computed list printed seven `src/core/*.ts` paths beside the words (fdb76c1, deliberate then: "a list somebody can check against src/core"); the How page said "in public/skill" (a0c4173); the Airspace panel's superseded-chart note said "Re-bake with: node scripts/bake-faa.mjs" (f3b9500).
- **Why.** Nothing checked user text for paths; comments in this repo cite paths constantly and the habit leaked into strings.
- **Evidence.** `grep -nE "\(src/core/[a-z]+\.ts\)" src/components/WeatherPage.tsx` on bed0b29: line 275. The new scan (src/components/noPathsInUserText.test.tsx) parses every src file with the TypeScript parser and lists every string/JSX text matching a path; its first run listed HowPage, chartCycle, and the non-user strings now on its NOT_SHOWN list (thrown error, unrendered credits note, fixture labels, the ?probe debug page, GLSL).

## skytruth (agent notes)

### skytruth · causes (SIMPLE-7 S2.9, S2.11)

## S2.9.1 "overcast now" on the Sky tile chip
- What: the tile's cloud band said "overcast now" under a mostly blue sky with contrails.
- Why: TileHome built the band with `cloudBand(at('cloud_cover', now), …)` (src/core/homeWeather.ts): its head is
  `${coverWord(nowPct)} now` from the MODEL's total cloud_cover at this hour; the model's total counts thin high
  cloud (the 6:53 PM run for 36.85,-76.29 had 23Z at 98% total, all of it high: measurements/2026-12-07-cloud-bar-gaps.md).
  No station or satellite was consulted, against A1/H13's rule (src/core/skyFace.ts nowSky).
- Introduced: a548072 (24 Nov, "Home: the scrolling 48 h weather strip…") — `git log -S"head = \`\${coverWord(nowPct)} now\`"`.
- Fix: `bandHeadSeen` (homeWeather.ts) takes nowSky's answer; only 'station' (≤ NOW_STATION_MS = 45 min) or
  'satellite' (≤ NOW_SAT_MS) may say now; 'forecast' → null → `cloudBand(..., seen=null)` returns null (nothing said).
  High cloud with no low/mid deck (< 25%) is "thin high cloud".

## S2.9.2 "peak ~5:08–5:18" outside the colour window 4:47–5:08
- What: the trend phrase's peak window was after the colour window, inside blue hour.
- Why: the home tile and Sky › Now call `peakOf(call.read, call.verdict)`. `call.read`, `call.from`, `call.to`
  are HELD by src/core/skyCallHold.ts (`shownOf` keeps read/call/word/from/to/doubt/fog for SKY_CALL_HOLD_MS) while
  `call.verdict` is NOT in `Shown`, so it is always the fresh one. peakOf took the fresh verdict's deepest red,
  the window came from the held read: two runs of the strips side by side. Also skyTrend never clipped its ±5 min
  range to the window, so even a peak at the window's end said minutes past it.
- Evidence: `type Shown = Pick<SkyCallFull, 'read' | 'call' | 'word' | 'from' | 'to' | 'doubt' | 'fog'>` (no 'verdict');
  TileHome `peak: peakOf(call.read, call.verdict)`. tests/skyTruth1207.test.ts builds that exact shape (held window ending
  5 min before the fresh deepest red) and checks the peak lands inside.
- Introduced: d7e502f (7 Dec, H10, peakOf with the verdict) on top of 71880e8 (1 Dec, the hold).
- Fix (src/core/skyTrend.ts): peakOf keeps the peak inside the read's colorFrom–colorTo (the reddest glowing minute
  of the firing layers' strips inside it; none → no peak said); skyTrend takes `color` and clips the range to it, and
  says nothing for a peak outside it. Callers (TileHome, SkyPage) pass the window.

## S2.9.3 Home background grey at sunset
- What: the home was grey at sunset with Weather "Partly cloudy".
- Why: src/core/liveSky.ts liveSkyOf checked `pct >= DECK_PCT → 'overcast'` BEFORE `sunDeg < GOLDEN_SUN_DEG → 'golden'`,
  and `pct` is the max of the three layers, so the model's high 100% (thin cirrus/contrails) made it overcast/grey.
- Introduced: ea8ea39 (14 Nov, LIVE Section 7).
- Fix: the sun first: golden (sun < 8° and above civil dusk) wins over the deck; the cloud is drawn over the warm
  gradient as shapes (`clouds`), toning it. Rain/fog still win. Minimal; no second engine.
- WHERE THE HOME BACKGROUND STATE IS COMPUTED (for joining w1's engine): src/core/liveSky.ts `liveSkyOf`
  (state + ground), called by src/lib/useLiveSky.ts `useLiveSky`, called from src/components/TileHome.tsx (~line 280,
  `live.ground` → `home--${ground}` class at ~line 505; fallback `groundOf` in src/core/homeDay.ts) and
  src/components/Home.tsx:185; drawn by src/components/LiveSky.tsx + src/styles/live-sky.css, gradient in look-d.css.

## S2.9.4 / S2.9.5 (new lines, not bugs)
- Built on Color tonight's own scored grid (src/core/bestSky.ts scoreGrid / rankSpots), read from the page's kept
  answer (src/lib/bestSkyKept.ts useKeptBestSky; the home never asks). Added `oppositeLow` to ScoredPoint (mean low
  over the opposite sky). New src/core/colorTonightLines.ts: pinkOverOcean, betterAt.

## S2.11 "100% cloud · high 100%" on the clouds map; high cloud drawn solid; bar "missing hours"
- Label: PlanMode's markerLines wrote `percentLine(total)` + layers whatever the layers (aae0d73, 16 Nov).
  Fix: src/core/markerReadout.ts cloudLines → "Thin high cloud · sky shows through" when low and mid < 25, high ≥ 25.
- Drawing: src/core/cloudGrid.ts cellCover = max(low, mid, high) (a2c9173, 15 Oct): high 100% drew a full sheet.
  Fix: high counts at HIGH_DRAW_SHARE (0.4).
- Missing hours: NOT missing data. One live request (briefing URL shape, Norfolk, 6:53 PM run) had all 168 hours,
  0 nulls; the "gaps" are hours of 0–10% cloud: 12, 2, 3, 4, 5 PM and 10 PM (measurements/2026-12-07-cloud-bar-gaps.md).
  percentBand (aae0d73) draws a 0% hour 0 px high, so it reads as a gap. Caveat: the run fetched is not the one the
  phone drew at 5:02 PM. Fix: src/core/layerTimeline.ts cloudHourBand: a known hour draws at least CLOUD_BAR_FLOOR;
  a null hour draws a dashed "no data" outline (and the hour line says "cloud cover: no data"); nothing known → no bars.

## surfpage (agent notes)

### surfpage (SIMPLE-7 S2.3) — causes

S2.3 is a build (the Surf page to mockup surf_A.png), not a bug hunt. Three
things in it are defects of the old page, each with its origin:

1. Quality colours differed by screen and only 2 of 4 words had a colour.
   - What: the home's Surf tile, the Week bars and the pill used
     `surfQualityTone` (src/core/surfWeekRows.ts): Good amber "firing", Fair
     teal "fun", everything else plain ("small"). Poor, Poor-Fair and the chop
     calls were all the same grey, so "Very poor" and "Poor-fair" could not be
     told apart; the mockup asks for five colours, the same everywhere.
   - Introduced: 0860237 (SIMPLE-5 F3, the Week bars' mapping) and 4aac1c7
     (SIMPLE-5 D1, the home tile borrowing it); the colours themselves were
     hard-coded hexes in app.css (.dsurf__bar--fun #5ee0d0, --firing #ffd166)
     and tokens (--good/--caution) in home-tiles.css: two colour sources.
   - Evidence (before): `surfQualityTone('Poor') === surfQualityTone('Poor-Fair') === 'small'`
     (old tests/surfWeekRows.test.ts line 68 asserted exactly that).
   - Fix: `surfQualityStep` (1..5) + `SURF_QUALITY_STEPS` in surfWeekRows.ts,
     tokens --sq-1..5 in tokens.css, src/styles/surf-quality.css the only
     step→colour mapping via data-sq. tests/surfQualityColours.test.ts holds it.

2. The cam rows' little horizon drawing (confusing).
   - Introduced: cea8cac (SIMPLE-5 F4, "a drawn sun/moon horizon").
   - Fix: hidden behind src/config/flags.ts CAM_HORIZON_ART=false (code kept).

3. "The map" in "same colours everywhere (home tile, week, map)": no map layer
   colours surf by quality today (grep of `.quality` consumers: markerReadout.ts
   and spotLiveLine.ts print the word only). Nothing to change there; noted,
   not invented.

## pages (agent notes)

### pages · SIMPLE-7 Section 0 items 3 and 5 (E2, D3, D2) · causes

## E2 · two Wind data pages
- What: the home's Wind tile opens Map | Charts (WindCharts); the Surf · Tide · Wind · Buoys tabs' Wind opened the Wind page v2 ("Data": compass, 12 h strip, tiles) — a second data page for the same wind with a different layout.
- Why: PlanMode's DetailShell `onSwitch: (id) => setPage(id === 'tide' ? 'tides' : id)` sent the Wind tab to page 'wind' (WindPageV2) regardless of WIND_PAGE_OLD_FIRST; only the tile, the chip and the card's models were moved to openWind('charts') in SIMPLE-2 §5.
- Introduced: ab51278 (8 Nov, Surf page v2, the tabs' onSwitch); left in place by a9abd70 (20 Nov, "Wind on the map": Charts' More details → setPage('wind')).
- Evidence (printed): `git log -S "onSwitch: (id: DetailId) => setPage(id === 'tide' ? 'tides' : id)"` → ab51278, a9abd70; the line was at src/components/PlanMode.tsx:3260 at 98ddb6c.
- Compass circle: WindPageV2's `<Dial>` drew whenever the headline had a wind, with face === null (inland / tiles failed / asking) noted as "No beach within 4,921 ft to draw" — the circle with no beach. Introduced ad6f5a7 (8 Nov, Wind page v2). Now only when the facing is a number (src/core/windDial.ts dialShown).

## D3 · two Tide pages
- What: home Tide tile → TideTapIn ("Low 2:31a" big, curve −2 h…+16 h, one mark, rows Next high · Range · Mirror "Sat 12" · Station). Its "More details ›" → TideContent in DetailShell (with the Surf · Tide · Wind · Buoys tabs on top, so it reads as "Surf › Tide"): "Falling" big, today's midnight-to-midnight curve, tiles, "Mirror mornings · Sat". Different headline, chart and mirror date for the same water.
- Why: SIMPLE-2 §1 kept the old body behind More details ("hide, don't delete") instead of merging; the two pages computed their headline and mirror wording separately (src/lib/tidePage.ts vs TideContent).
- Introduced: 33ba638 (20 Nov, "One tap-in page for every tile, first on Tide … More details") — `git log -S "onMore={() => setMore(true)}"` → 33ba638.
- One tide object: both pages and the home tile already read useTide (src/lib/useBriefing.ts:478 calls useTide; the page calls useTide) — the same station; the difference was presentation, not data.

## D2 · no Test flight on Preflight for an iPhone
- What: Fly's door on Drone › Preflight was "Plan the flight", drawn only while Settings › Labs is on (`isPf && labs3D ?` / `{labs3D ? …}`); Labs is off by default on an iPhone (IOS_LABS_3D_DEFAULT_ON = false), so the iPhone never saw a door and the guard never got to decide.
- Introduced: a9abd70 (20 Nov, tap-in Drone page, `git log -S "isPf && labs3D ?"`); the Labs-only rule itself from SIMPLE-1 §1.
- PlanMode's pending-Fly effect only called startFly when labs3D (`if (labs3D) startFly(false)`), so a tap with Labs off silently stopped at the drone card; now startFly's no3D() decides (Labs line, memory card, WebGL 2 line).

## skypage (agent notes)

### skypage (SIMPLE-7 S2.10, E4.1–4.3/4.5, S2.9 item 3) — causes

This piece is mostly layout (mockups sky_A.png, sky_night_A.png). Defects found on the way:

1. **Three engines drew "the sky now".** The Weather page drew W1's engine (src/components/SkyGlass.tsx, staged in
   this run, never committed), the home drew src/components/LiveSky.tsx LiveSkyDraw (from a9abd70 "Home tiles, one menu
   list…", the LiveSkyDraw line in TileHome), and the Sky page drew no sky at all, only the CSS ground class
   (`home--${ground}` from src/core/liveSky.ts via TapInPage → PageShell). So "home and the Weather page always match"
   (S2.9 item 3) could not hold: two drawings from two rule sets.
   Evidence: `grep -n "LiveSkyDraw\|SkyGlass" src/components/TileHome.tsx src/components/WeatherGlass.tsx src/components/SkyPage.tsx`
   before this change: TileHome:544 `<LiveSkyDraw sky={live} />`, WeatherGlass:435/451 `<SkyGlass scene={scene} />`,
   SkyPage: none. Fix: src/lib/useSkyGlassNow.ts (skyGlassAt, the Weather page's feeding of the engine, pure), used by
   the Sky page's backdrop and by the home (flag HOME_SKY_GLASS); tests/skyGlassMore.test.ts holds 7 Dec 4:44 PM,
   partly cloudy, to band 'golden'.
   Not changed: WeatherGlass builds its own scene inline (also feeds fallingNow/fog/wind, which the home does not have);
   the home's ground CLASS still comes from liveSky.ts (only the drawing is the engine's).

2. **"The light" and the Moon would have read "—" before a call landed.** Sky › Sunset's times came only from the call
   object (`one[kind].event`), so with the forecast still loading the sun's own times (pure suncalc) were missing.
   Evidence: first static render (src/components/skyGlassPage.test.tsx, no forecast) printed
   "The light — · the sun's times are not known here … Moon —". Fix: the glass branch falls back to suncalc's next
   event for the light bar and the moon tile (SkyPage.tsx `sunEvent`). The old rows path is unchanged.

## surfcall · SIMPLE-7b item 1 · surf now OVER-calls (8 Dec 7:56 AM, VB)

Phone: 2–3 ft Poor · choppy, NE 11 kt onshore, swell line "1.0 ft 13 s ENE". Surfline North End 1–2 ft knee–thigh
(primary 3.2 ft 5 s from 39°). Buoys: 44099 5.6 ft 6 s NE, 44087 2.0 ft 3 s.

### The fixture, and what it is made from
tests/data/surf-2026-12-08-vb/, fetched 12:43 PM on 8 Dec with the identification header only:
Open-Meteo Marine at 36.90,-75.99 (North End, as marineUrl rounds it) with MARINE_NAMES and past_days=1, Open-Meteo
10 m wind there (past_days=1), NDBC realtime2 .txt/.spec for 44099, 44100, 44087 cut to 8 Dec 00:00–13:59Z.
The marine series is the model run as served at 12:43, **not** the copy the phone held at 7:56 (not kept anywhere).
The phone's "5.6 ft 6 s" is 44099's 11:56Z (6:56 AM) reading, 1.7 m: the newest one posted by 7:56.
44087 (Thimble Shoal) is in the bay; nearestBuoys for the oceanfront spots (same water, facing 80–100) returns
44099, 44100, 44056, so 44087 never entered the call. It is in the fixture for the record.

### Reproduced (throwaway $S/surfcall-diag/app.mts, the app path: surfNowFrom with factorHere + jettyHere, 12:56Z)
```
61c1f9b
vb-north-end         facing 100 factor 0.833 | forecast 0.87 lean 0.91 centre 1.78 => 1–2 ft Poor · choppy | line Swell 1.0 ft 13 s 67.5
vb-1st-street-jetty  facing 80 factor 1.111 | forecast 1.45 lean 0.91 centre 2.35 => 2–3 ft Poor · choppy | line Swell 1.0 ft 13 s 67.5
sandbridge           facing 73 factor 0.833 | forecast 1.15 lean 0.91 centre 2.05 => 2–3 ft Poor · choppy | line Swell 1.0 ft 13 s 67.5
```
1st St Jetty on this fixture is the phone's call to the word ("2–3 ft Poor · choppy", "1.0 ft 13 s ENE").

### Which parts, which buoys, what the correction did ($S/surfcall-diag/diag.mts, 61c1f9b's transform)
```
44099 11:56Z 5.6 ft 6 s split {swellM 0.3, swellS 13.3 ENE, windWaveM 1.6, windWaveS 5.9 NE}
   part swell 0.3 m 13.3 s from 67.5 face 0.81 · part wind 1.6 m 5.9 s from 45 face 2.27   (facing 80)
   face 2.41 weight 0.41 wsDom true
44100 11:30Z 6.9 ft 6 s split {swellM 0.4, swellS 10 ENE, windWaveM 2.0, windWaveS 6.5 NNE}
   part swell 0.4 m 10 s face 0.99 · part swell 2 m 6.5 s from 22.5 face 2.59   (6.5 s: "swell" by the 6 s line)
   face 2.78 weight 0.59 wsDom false
forecast @12:30Z [wind 0.34 m 5.6 s 57° face 0.49] [swell 0.22 m 6.75 s 45° 0.35] [wind 0.8 m 3.3 s 16° 0.77] [rest 0.40 m 5.25 s 0.46]
lean {missFt: 1}   (capped: 44099's sea is wind-sea dominated, so swellLed false)
```
Why 2–3: (1) the biggest part of the model's own sea at the beach was its 0.8 m **3.3 s** N wind chop (0.77 ft):
periodShare had a floor of 0.5 at 5 s and under, so a 3 s chop broke as tall as a 5 s sea; (2) the buoys' 5.9–6.5 s
N–NE windswell read 2.4–2.8 ft at the beach and leaned the call up by the full capped foot (0.91 after 34 min of fade).
The S2.2 uncap did not fire here (44099 wind-sea dominated), but 44100's 6.5 s NNE windswell already counted as
swell by the 6 s line: had 44099 read 6.0 s, the whole miss would have been followed.

### The fix (src/core/surfTransform.ts, src/core/surfNowcast.ts, src/core/surfReads.ts)
- **periodShare** is a smoothstep of T / PERIOD_LONG_S (0.22 at 3.3 s, 0.43 at 5 s, 0.57 at 6 s, 0.78 at 7.7 s,
  1 from 11 s): no floor, no corner. The angle part (partShare) is unchanged and already in every part's face.
- **Past the cap** a buoy is followed only by its sea's swell share at the beach (seaSwellShare: each part weighted
  by a logistic in the period, a half at 6 s, 0.5 s wide). Inside the cap nothing changed: every softer in-cap
  scaling tried (k = 0.3, 0.5) dropped 14 Nov 3:30 PM VB to 0–1 against its 1–2 truth.
- **The chop rule keeps its own line** (chopShare = the old straight line): with the smooth curve the 16 Nov forecast's
  2.6 s and 4.4 s chop fell to 1.9× the swell, under WIND_SEA_DOMINANCE, and tests/surfWindSea.test.ts failed.
  How rough a chop makes the water is not how tall it breaks.
- **The swell line** (swellOf) is the part that breaks biggest at this beach (height × periodShare × √partShare),
  wind waves included; the Surf page row is "Wind sea" when that is what drives it.

### After (same scripts, this tree)
```
vb-north-end         forecast 0.66 lean 0.91 centre 1.57 => 1–2 ft | line Wind waves 5.2 ft 6 s 45
vb-1st-street-jetty  forecast 1.05 lean 0.91 centre 1.96 => 1–2 ft | line Wind waves 5.2 ft 6 s 45
sandbridge           forecast 0.82 lean 0.91 centre 1.73 => 1–2 ft
7 Dec Sandbridge 8:50 AM (harness): 2.06 -> 2.15, 2–3 ft
14 Nov VB 1:30/2:30/3:30 PM: 1.28/1.25/1.07 -> 1.26/1.28/1.04, 1–2 · 13 Nov 12:30: 0.91 -> 0.86, 0–1
16 Nov 10:50 VB 1.27 -> 1.21, 1st St 1.89 -> 1.56 (harness; the app path 1.97 -> 1.62), 1–2
```
1st St Jetty at 1.96 ft is 0.04 under the 2–3 line: the capped foot from a windswell buoy is still most of it.
Pinned numbers moved: tests/surfNoBoundary.test.ts (0.92 -> 0.87, 1.97 -> 1.62), tests/surfNowcastLive.test.ts 4 PM
(0.949, pin 0.95 -> 0.94), and the 16 Nov swell line in tests/surfTransform.test.ts and
src/components/surfPageV2.test.tsx ("0.7 ft · 12 s" -> "3.6 ft · 6 s", the same defect as 8 Dec).
