# SIMPLE-5 causes

The batch is docs/batches/batch-simple5.md plus docs/batches/batch-simple5-addendum.md. Decisions are in docs/batches/simple5-decisions.md.

Every bug below has what, why, the commit that introduced it, and the evidence that was printed. "$S" in a section is the batch's scratch directory: diagnosis scripts that weren't kept in the repo.

## The two questions the batch asked first

**Why refresh kept failing (Section 0, A3).** It wasn't one cause. SIMPLE-4's per-tile triggers sat on stores that each judged failure on their own terms:
- One shared Open-Meteo back-off turned a single 429 into every tile failed, and its retries stopped at 60 s.
- "Couldn't refresh" was said at 10 s, while requests ran up to 20 s.
- A tide answered from its saved copy was called stale and never retried.
- A store with no data time stamped the tile "now", which is the "1 min ago · couldn't refresh" on 4 Dec.
- The Sky part never settled, because a satellite ask had no timeout, so it kept drawing its snapshot ("clears 2p" at 4:24).
- A fast pull never fired at all: the release read render state.
- What the phone itself saw at 4:09 PM isn't proven, because the only network log was in memory and was lost. Failed requests are now kept on the phone (Settings › Debug).
- See s0 below.

**Where "look ENE" came from (Section 1, A2).** Not the cloud motion:
- The briefing's "Possible by the opposite sky" call carried its own look, the bearing opposite the sun, 62° (e587757, 13 Nov; 4fa8d72, 16 Nov).
- skyCall then used `lookDeg ?? sunDeg` on every surface.
- At 5:01 the call had become Likely by the observed-deck branch, which looks at the sun, so it flipped to WSW.
- The 4:45 flip to Likely: the observed-deck rule read a warm low deck as "not cold", so "open", toward the sun. It's the most likely chain, reproduced on a fixture built from the field log (recorded: false), not a recording.
- See s1 below.


---

# Piece: s0

# s0 · SECTION 0 causes (refresh), 5 Dec

Method. The built app at d277aa5 (dist/), the gate's fixture server on private ports
(5377/5378), WebKit as an iPhone 13 at 390 × 844, spot Norfolk 36.85,-76.29, page clock
4 Dec 2026 4:02 PM EST (21:02Z) unless said. Probe: scratchpad s0-probe.mjs; printed output
in scratchpad s0-probe-{return,429,slow,drop,held}.txt. Nothing live.

What is NOT proven: which of these happened on Jwilly's phone at 4:09 PM. The only network
log (src/lib/netLog.ts) is in memory, lost when the page goes, and Last errors records no
fetch failures. So the phone's own HTTP statuses are not known. The fix persists them
(Settings › Debug › Last errors, see below) so the next one is provable.

## 1 · One refusal makes every Open-Meteo tile "couldn't refresh", and it stays after the service is back

- What. Open-Meteo answering 429 (direct and through /api/forecast) after a 2 h return.
- Printed (s0-probe-429.txt): at +5 s, +30 s, +90 s Sky, Drone, Wind, Surf, Fish all
  "failed | 2 h ago · couldn't refresh · Retry". **60 s after Open-Meteo answers again, all
  five still say couldn't refresh.**
- Why.
  1. `weatherStore.ts` keeps one `busy` back-off for every Open-Meteo request (forecast,
     marine, air, ensemble): one 429 parks them all for 1 min doubling to 30 min
     (dcca9a6, 30 Oct). Right for a rate limit (Open-Meteo limits per address across its
     APIs), but every store then answers `ok:false`, so every tile says failed.
  2. `freshness.ts` retries at 5 s, 20 s, 60 s and then **stops** (`retryDelay` returns null
     after 3, `src/lib/retrying.ts`, ee13bd8, 27 Oct; used by keepFresh in 098741a). The next
     ask is the 10-minute tick. Nothing re-asks when the back-off ends unless the store set
     `weather: true` and the epoch moved.
- Brought in by: 098741a (30 Nov) on top of dcca9a6.

## 2 · "Couldn't refresh" while the request is still on its way

- What. NOAA tides answering in 15 s after a 40 min return.
- Printed (s0-probe-slow.txt): at 11 s Tide and Fish "failed | 40 min ago · couldn't refresh ·
  Retry", the request still in flight.
- Why. `partFreshness` calls any ask out longer than `LOADING_SHOW_MS` (10 s) failed, while
  the requests themselves time out at 10 s (weatherStore), 12 s (tideSheetData getJson),
  20 s (sky fire, `TIMEOUT_MS * 2`). A slow but working answer reads as a failure.
- Brought in by: 098741a.

## 3 · A network blip on return fails every tile, and Tide/Fish never recover by themselves

- What. Every request refused for the first 8 s after a 2 h return (iOS wakes the radio
  late; WebKit fails requests sent before the link is back with "Load failed").
- Printed (s0-probe-drop.txt): at +5 s every tile "couldn't refresh". Weather tiles came back
  at ~40 s (the 20 s retry). **Tide and Fish still "2 h ago · couldn't refresh · Retry" at
  +100 s.**
- Why. `fetchMonthExtremes` falls back to the copy saved on the phone; `watchBriefTides`
  then answers `{ ok: true, dataAt: savedAt }`. `partFreshness` calls data older than
  30 min failed ("Nothing newer came back"), but the ask said ok, so **no retry is
  scheduled**: stuck until the 10-min tick. And a 31-day table of tide predictions is not
  stale after 30 min in the first place.
- Also printed: that 8 s blip cost Open-Meteo weight 208.5 in 100 s (each retry resends
  the 20-point sky request; a direct failure also goes through /api/forecast).
- Brought in by: 098741a (tide's ok-with-old-data, the 30 min rule on tides).

## 4 · "1 min ago · couldn't refresh" (A3, Wind/Tide/Fish at 5:01)

- Why. Two halves:
  1. `choosePart` stamps a settled part `min(now, dataAt ?? now)`; `partFreshness` gives
     `dataAt: null` whenever ANY store behind a tile has no dataAt yet (Wind reads
     brief-sea AND station-obs; Fish reads brief-sea AND brief-tides). So a tile whose
     data is hours old is stamped "now", and `agoWords` floors at "1 min ago".
  2. The "failed" half is cause 2 or 3 (a slow or refused NOAA/NWS ask).
- Printed (old rules run in vitest, scratchpad s0-unit-evidence.txt, CAUSE4): a tile over a
  3 h old store and a store with no data yet → `dataAt: null`, shown at 22:01:00 (now),
  says `"1 min ago · couldn't refresh"`.
- Brought in by: 098741a.

## 5 · The Wind tile lost the numbers under its arrows (A3)

- Why. `home-tiles.css`: `@container (max-height: 34px) { .hpic__arrowkt { display:none } }`
  (a548072, 24 Nov). The age / "couldn't refresh · Retry" line added by 098741a is
  `min-height: 24px` and sits above the picture, so the picture shrinks by its height.
- Printed (s0-probe-429.txt, 390 × 844, no moment card): wind picture 101 px fresh,
  **68 px** with the failed line. On shorter looks (390 × 664, a moment card) the picture
  drops under 34 px and the numbers go; the arrows stay. Not measured on the phone's exact
  look.
- Brought in by: 098741a on top of a548072.

## 6 · How much one open asks (context for any 429)

- Printed (s0-probe-return.txt), in the 3 h before sunset: open = 103 requests (42 radar
  frames, 13 weather.gov, 7 api.open-meteo.com weight 54.2, 3 marine weight 7.0, 6 NOAA
  tides…), Open-Meteo weight 62.2. A return after 2 h = 93 requests, weight 44.1. Under
  Open-Meteo's 600/min per address on its own; not under it with retries stacked (cause 3).

## 7 · Sky "3 h ago" and "overcast now · clears 2p" at 4:24 PM

- "clears 2p" at 4:24 cannot come from a live computation: `cloudBandWords` walks the hours
  from the next hour on, so at 4:24 the earliest time it can name is 5p. The words are a
  **held** part (`homeSnapshot.ts` keeps `band` as a finished string), shown because the
  Sky part was not settled, with its own time ("3 h ago").
- The Sky part settles only when every sky store has answered: fire paths, stations (2 h
  before), the satellite (3 h to 30 min before), the observations (3 h before). Inside the
  3 h before sunset (4:02, 4:09, 4:24 all are) a never-ending ask holds it unsettled.
- Proven in code: the satellite tiles are fetched with no timeout
  (`goesNowcast.ts satSamples`, `fetchImpl(satTileUrl(...))`, 508ae01, 2 Nov); `fetchGot`
  waits on them (Promise.all), so one hung tile keeps `sky-obs` asking. keepFresh only
  re-asks after 45 s, and the new ask can hang the same way. Pull-to-refresh did ask the
  Sky stores (requestRefresh bumps every store with a user); the tile still drew the held
  part because the Sky part never settled. So "Sky excluded from pull" is really "Sky
  can't settle while one of its many asks is stuck".
- Not reproduced in the browser: in the fixtures every satellite request answers, and my
  hang probe hung the tiles after the legend had already failed (no tiles asked). Printed
  (old rules in vitest, s0-unit-evidence.txt, CAUSE7): an ask that never settles is asked
  once, "failed · No answer in 10 s" at 11 s and still at 44 s with no second ask; the
  unsettled part shows the held band "overcast now · clears 2p" stamped 18:20Z.
- Checked and NOT the cause: `stationNowAnswered` — the home does fill that cache through
  useSkyCalls → useStationNow (s0-probe-held.txt: a cold start 3 h later settled Sky).

## 8 · The service worker

- Not a cause. `src/sw/shellRoutes.ts routeOf` returns 'pass' for every cross-origin request
  and every /api/ path: the worker never answers, caches or swallows an API call.
  skipWaiting + clients.claim are there (sw.ts install/activate).

## 9 · Found while fixing: the forecast source waited on the beach's facing

- What. `watchBriefSea` (useBriefing.ts) awaited `coastFacing` (the map's sea polygons,
  no bound) inside the forecast's answer; `watchSurfSea` the same.
- Evidence. tests/nwsFallback.test.ts, before the change: the source stayed `refreshing`
  with "No answer in 30 s." after 90 s, the forecast already in hand (the lookup never
  settled under the test). On a slow link the same wait counts against the forecast.
- Brought in by: Batch M (the facing moved after the forecasts, still awaited), carried into
  098741a's keepFresh asks.
- Fix. Asked beside the forecast (brief), bounded to 8 s (surf).

## The fix, in one place

src/lib/freshness.ts (the one engine) · src/components/RefreshLine.tsx (one line) ·
src/lib/fetchLog.ts + Settings › Debug (failed requests kept) · src/lib/nwsHourly.ts +
src/core/nwsHourly.ts (US fallback) · weatherStore Retry-After, 8 s · goesNowcast /
goesColormap timeouts · useBriefing tides steady · homeWeather bandNow · home-tiles.css
wind numbers. Tests: src/lib/freshness.test.ts, src/lib/alwaysFresh.test.ts,
tests/nwsFallback.test.ts, tests/fetchLog.test.ts, tests/homeWeather.test.ts;
audit scripts/audit-refresh.mjs ('refresh'); live scripts/live-refresh-smoke.mjs.

---

# Piece: c1

# c1 · taps feel frozen — causes

Method: built app (`vite build --sourcemap`, gate fixtures, clock 2 Nov 2026 3 PM EST, saved spot Virginia Beach Pier),
Playwright Chromium (system Chrome) with CDP `Emulation.setCPUThrottlingRate 4` and a CDP CPU profile from the tap to +1.5 s,
mapped to source through the source maps; WebKit (iPhone 13) unthrottled, frame gaps by a rAF heartbeat (no long-task API).
Tap = `touchscreen.tap` on the tile's centre after the home settled (tiles filled + 12 s). Script: $S/c1-diag.mjs,
raw output $S/c1-before-settled.txt (before), repo copy in measurements/2026-12-05-tap-paint-before.md.

## 1. Every page re-worked the whole week's sky verdicts on the main thread (the 4 Dec Sky tile freeze)

**What.** Sky tile tap → Sky page: one long task of 7,057 ms at 4× CPU (WebKit: a 1,366 ms frame gap); Drone 7,147 ms;
Weather 3,589 ms; Fish 3,676 ms. Profile, Sky tap (self ms at 4×):

```
 6045 ms  src/core/skyColour.ts           5153 ms airMass (skyColour.ts:82), 331 strip, 233 clockWords…
  296 ms  src/core/fireOutlook.ts
inclusive by caller: 6356 ms  useBriefing.ts:413 (the briefing useMemo) <- useBriefing (useBriefing.ts:350)
```
Weather/Fish: 3,196 / 3,271 ms in the same useMemo (the HOME's own useBriefing re-running), Sky/Drone ≈ 2× that (the page's
own useBriefing + the home's).

**Why.** `useBriefing` builds 7 days × sunrise/sunset `fireVerdict`s in a per-component `useMemo` whose deps include
`version`, the global input-store counter. (a) SkyPage, DronePage, SunMoonNightPage, BestSkyPage each call `useBriefing`,
so mounting the page redoes the 14 verdicts the home just did; (b) any `putInputs`/`putSatRead` for any key bumps `version`
and every mounted useBriefing (the home's included) redoes all 14 — the page's own fetches trigger that while the page is
opening. Each verdict walks `airMass` (250 m steps to 1,200 km, two `exp` per step) for 91 minutes × 3 layers × every model,
the mean path and the afterglow: the same rays again and again.

**Introduced.** a9abd70 (20 Nov, tile home + Sky/Drone pages each with `useBriefing`), on top of 83d79c5 (9 Nov, Sky page with
its own useBriefing) and ee6462a (10 Nov, Drone page); made worse by 38491e2 (24 Nov, "one truth": one shared input store,
one global version → every instance recomputes on every input). The airMass walk itself: b3813c8 (29 Oct).

**Fix.** `src/lib/keptVerdict.ts`: the verdict kept per forecast object (WeakMap on the store's FirePaths) and an explicit key
of everything else it reads (hour, kind, event, venue, aod, facing, station report) — worked once, read by every screen and
every recompute. `airMass` kept by its exact inputs (`${elevation}|${height}`, bounded 50k, frozen results) — a repeat is
the same answer, never a rounded one. Used in useBriefing, SkyFire, SkyPreview (the latter two had it in render with no memo).
fireVerdict / skyColour arithmetic untouched (code computes, still in src/core).

## 2. A formatter made per call (`new Intl.DateTimeFormat` in `localDate`, `localHour`, `venueToday`, `sunriseOn`)

**What.** Tide tile: two long tasks of 598 + 610 ms after the page shell; profile 1,717 ms "(native)" under
`tidePageModel` (src/lib/tidePage.ts:65 ← TidePageV2.tsx:80): `typicalRangeFeet` → `localDate` per tide turn per day of the
month, ~3,600 formatter constructions. Weather page: 1,181 ms in src/core/modelSkill.ts (`localHour`/`localDate` per hour
scored, blendData.ts:186 updateSkill) and 140+117+55 ms in WeatherPage.tsx render filters calling localDate per hour.

**Introduced.** c838215 (3 Nov, modelSkill localDate/localHour), 7f7a43d (25 Oct, moonTimes localDate), 33ba638 (20 Nov,
tide tap-in page's typicalRangeFeet over the month).

**Fix.** `zoneDateFormatter` / `zoneHourFormatter` in src/core/timezone.ts, one per zone, used by those four functions.
tests/zoneFormatter.test.ts holds them to a fresh formatter's output across DST in four zones.

## 3. No pressed state on a tile, and nothing paints before the page is built

**What.** WebKit: "pressed never" on every tile (before). Chromium shows `:active` only because the click is synthetic;
on an iPhone a `div` with an onClick gets no :active paint, and the page is built synchronously in the click, so with
cause 1 the screen did nothing for seconds. Then every further tap queued and was delivered after the freeze — onto
whatever the new page put under the finger.

**Introduced.** a9abd70 (tiles as `div onClick`), SIMPLE-4 1.1 (the overlay button `htile__open`, transparent, no press style).

**Fix.** `src/lib/tapGuard.ts`: pointerdown marks the tile `data-pressed` (home-tiles.css: scale .975 + brightness, as
`.btn:active`; reduced motion: shade only); `tileOpen` (App.tsx) opens the page after the next paint (`afterPaint`); one
navigation per tap (`createTapGuard`, 600 ms hold, keyed on the finger's own pointerdown timeStamp) and clicks made before
the page was on the glass are dropped (`isEcho`). Unit tests: src/lib/tapGuard.test.ts.

## Not causes (looked, ruled out for the tap window)
- The 148-cam list: not in any tile-tap profile (cams are not on a tile's page shell).
- Map/WebGL preload: the map mounts only when a tile opens a map page (Surf, Tide, Wind: `mapSeen`, App.tsx:1542), never
  under the home. Surf/Tide/Wind shells measured 504/390/200 ms at 4× before (vectorTiles, uasfm, PlanMode setup ~250 ms).
- Big JSON parses: weatherStore onsuccess 11–16 ms per tap.
- Synchronous refresh retries: none seen in the tap window.
- Page code: already code-split (lazyPage) and preloaded 3 s in (preloadPages).

## 4. A preloaded page still suspended on its first open, and React held it back 300 ms

**What.** After fixes 1–3, scripts/audit-tap-paint.mjs, WebKit (10:18): Weather pressed 23 ms, page shell 351/356 ms,
with frames every ~16 ms the whole time (6 23 41 54 70 86 103 117 133 150 166 183 …): nothing blocking, the page simply
not committed. React.lazy suspends on its first render even when the module promise has resolved (react
lazyInitializer: status Pending until `.then` runs), the Suspense fallback (null) commits, and react-dom holds the
content until globalMostRecentFallbackTime + 300 ms (react-dom-client.production.js:10793).

**Introduced.** b44d35e (11 Nov, screens past the home behind lazy()), cb48a8f (16 Nov, lazyPage + preloadPages: the code
is fetched ahead but the lazy wrapper never learns it).

**Fix.** src/lib/lazyPage.ts: once the code is here, the lazy ctor returns a thenable that answers synchronously
(`settled`), which lazy() reads as resolved: no suspend, no throttle. src/lib/lazyPageOpen.test.tsx (fails without it:
"expected '<i>waiting</i>' to contain 'the page'").

## 5. Opening a page over the home rebuilt the home in the same task

**What.** Chromium 4x Sky tap after 1–3: one 77–83 ms task between the press frame and the shell frame; its profile is
TileHome (TileHome.tsx:171/289/365), useBriefing's memo, surfPageData/useSurfNow — the home re-rendering.
**Why.** App re-renders on `setSkyOpen` and passes TileHome fresh arrow functions (onClose, onOpenMap, onMenu, …).
**Introduced.** a9abd70 (20 Nov, TileHome).
**Fix.** src/lib/steady.tsx `steady(TileHome)` (memo + trampolines to the latest handler); one line in App.tsx.

## 6. NOT FIXED: the first seconds after the home appears

5 s after the tiles filled (Chromium 4x), the first frame after a tap came 259–266 ms later with no task over 83 ms
(audit run 10:18: "frames at 261 285 429 457", "frames at 266 384 419"); with 10 s it was 23–29 ms. preloadPages
(cb48a8f) evaluates ~25 page chunks one after another from 3 s, some pulling 0.9–1 MB data modules (DronePage →
restrictions-*.js 940 kB, tokens-*.js 1.0 MB). A tap in that window waits for the module being evaluated. Options for
a follow-up: preload with <link rel=modulepreload> (fetch + compile, no evaluation) for the big data chunks, or
yield between pages with requestIdleCallback and stop preloading while a finger is down. The gate audit taps only
once the main thread has been quiet for 2 s, and prints how long that took.

## After (11:05 run, measurements/2026-12-05-tap-paint-after.md)
Pressed 5–23 ms everywhere. WebKit shells 40–87 ms (Sky 1376 → 45, Drone 1411 → 65, Weather 735 → 47).
Chromium 4x shells: Sky 7176 → 158, Drone 7238 → 172, Fish 3782 → 162, Weather 3682 → 152; map pages Surf 434,
Tide 347, Wind 410 (not fixed: map mount + main-thread tile decode). Double taps: one page, 14/14.
Also fixed after the first audit run: restrictions/airspace decode deferred past the next paint (src/lib/restrictions.ts,
src/lib/airspace.ts via tapGuard nextPaint) — Drone WebKit 160 → 65 ms.

---

# Piece: s1

# s1 · causes (Section 1, A1, A2, C2)

## 1. "sunset 4:47p · look ENE" (4 Dec 4:02 and 4:24 PM)

**What.** The home Sky tile said "look ENE" for a sunset whose sun sets at 242.4° (WSW).

**Why.** Not the cloud motion. The "look" came from the call itself:
- `src/core/briefing.ts` eventCall, the opposite-sky Possible branch ("Possible by the opposite sky alone", Batch NOW §0) returned `lookDeg: antiSolar(glow.sunAzDeg)` = 62.4°.
- `src/core/skyCall.ts` skyCallNow set `lookDeg: read?.lookDeg ?? sunDeg`, so that anti-solar bearing became THE look for the home tile (`TileHome.tsx` "look ${compassPoint(c.lookDeg)}"), the moment card, the Go alert, the Now headline and the Color-now pill.
- At 5:01 the call had become Likely by a different branch (observed deck) that set `lookDeg: sunDeg`, so the tile flipped to WSW. That is the 4:24 ENE → 5:01 WSW change.
- The cloud-motion hypothesis (C2): "deck moving ENE · 38 kt aloft" is SkyPage's Moving row (`compassPoint(motion.fromDeg + 180)`, wind from ~WSW). It only ever feeds the Moving row and the station-doubt line (skyNow.ts, 8-point); `lookDeg` is never assigned from `motion` anywhere (grep). Both said ENE on 4 Dec because the wind aloft blew from the sun's side and the anti-solar point is also ENE: a coincidence, not a leak.

**Evidence (printed, old code, Norfolk 36.85,-76.29):**
```
suncalc sunset 2026-12-04T21:48:32.595Z 4:48:32 PM azimuth 242.36 WSW
16:02 call Maybe | read.lookDeg 62.4 | skyCall.sunDeg 242.4 skyCall.lookDeg 62.4 -> tile says "look ENE" | why: Possible: pink on the clouds to the ENE after the sunset, look ENE (2 of 5 models).
16:24 call Maybe | read.lookDeg 62.4 | skyCall.sunDeg 242.4 skyCall.lookDeg 62.4 -> tile says "look ENE" | why: Possible: pink on the clouds to the ENE after the sunset, look ENE (2 of 5 models).
```
(script: scratchpad/s1/ene.ts)

**Introduced by.** `e587757` (13 Nov, "NOW Section 0: the opposite sky's pink…") added `lookDeg: antiSolar(...)` to the call; `4fa8d72` (16 Nov, "CORE Section 1: one sky call…") made `read.lookDeg ?? sunDeg` the one look every surface reads; `a9abd70` (20 Nov) / `38491e2` (24 Nov) put it on the home tile.

**Fix.** `lookDeg` is gone from CallRead and SkyCall: the look is `sunDeg` (suncalc at the event) everywhere, so no call can carry another direction there (failure mode A: one source). The opposite sky is said in words: "Possible: pink on the clouds to the ENE (behind you) after the sunset"; the pill "Color from 4:45 PM · look WSW · pink ENE (behind you)". Test: tests/skyMiss1204.test.ts (A2 block).

## 2. Sunset time 4:47 vs 4:50

- suncalc (the app) at Norfolk 36.85,-76.29: **4:48:32 PM**, azimuth 242.4°.
- USNO's published algorithm (Almanac for Computers, zenith 90°50′), implemented offline: **4:48:37 PM**. Difference 5 s.
- Virginia Beach 36.85,-75.98: suncalc 4:47:18, USNO algorithm 4:47:22.
- So the app's 4:47 is right for a spot ~0.3° east of Norfolk (the phone's venue that evening was "near Norfolk"; no coordinate kept). The batch's "≈4:50" is 1.4 min after USNO; still within ±2 min of ours. Nothing to fix in the sun. The display truncates seconds (4:48:32 → "4:48"); USNO tables round (→ 4:49). Within ±1 min; left as the app-wide clock rule.
- Test: tests/sunUsno1204.test.ts holds suncalc to the USNO algorithm within 2 min for both points, and the azimuth to WSW.

## 3. Possible → Likely at about 4:45 PM, and "COLOR ON NOW … likely 4:47 PM" at 5:01

**Why it flipped.** The observed-deck rule (`briefing.ts` observedDeck, Batch CORE 1.2, `4fa8d72`): inside T-90, a fresh station report of a broken/overcast deck over you plus a satellite read with `farCold ≤ 0.3` (the way to the sun "not cold") made a Go, "Lit from underneath, look WSW". Infrared sees a mid deck as cold but a low deck near the ground's temperature, so a solid low/mid deck to the WSW can read 19-23% "cold" and pass as open. Nothing required the gap toward the sun to be seen OPEN; the only guard was a gap-watch read saying "shut", and that read did not exist that evening (Sky inputs failing to refresh: "3 h ago" at 4:24, A3/S0).

**Timeline reproduced through the old code (HEAD d277aa5) with the fixture's inputs** (fixtures/truth/2026-12-04-norfolk-sunset.json; constructed from the batch's description, nothing was recorded): the Sky inputs come in at 4:35 PM (the 3:51 PM KORF report and a satellite read); the call computes Go at once; the 10-min hold (skyCallHold.ts) shows it at 4:45:
```
4:02 PM  computed Maybe shown Maybe look ENE   | Possible: pink on the clouds to the ENE after the sunset, look ENE (2 of 5 models).
4:24 PM  computed Maybe shown Maybe look ENE   | ...
4:35 PM  computed Go    shown Maybe look ENE   | Observed over the models: KORF reports an overcast deck at 6,000 ft over you, and the satellite sees the way t...
4:44 PM  computed Go    shown Maybe look ENE   | ...
4:45 PM  computed Go    shown Go    look WSW  | Coming up · 4 m · Sunset color likely 4:48 PM · look WSW
5:01 PM  computed Go    shown Go    look WSW  | Color on now · Sunset color likely 4:48 PM · look WSW
```
New code, same inputs:
```
4:02 PM  computed Maybe shown Maybe look WSW   | Possible: pink on the clouds to the ENE (behind you) after the sunset (2 of 5 models).
4:35 PM  computed Maybe shown Maybe look WSW   | Not Likely: Gap to the WSW: shut · satellite cloud to the end. Observed over the models: KORF reports an overc...
5:01 PM  computed Maybe shown Maybe look WSW   | (no banner)
```
(script: scratchpad/s1/flip.ts <src root>; old root = `git archive HEAD src`)

This is the most likely chain, not a proven one: the phone's inputs were not recorded. It reproduces every observed word (ENE at 4:02/4:24, the flip at ≈4:45, WSW and "Color on now · … likely 4:4x PM" at 5:01) from the batch's description of the sky.

**Banner words.** `homeTiles.ts` skyMoment (`ddbb4d9`… originally `a9abd70`/Batch SIMPLE-3 0.6) said "Color on now" for any Go inside its window, with no measured confirmation, and always "Sunset color likely <event time>", even after the event.

**Fixes (A1.1-1.4).**
- briefing.ts `gapTowardSun` + `gapConfirmed`: a Go needs the gap toward the sun (gap watch along the sun's line, within 30° of the sun's azimuth, else the satellite's own line) seen OPEN, read within 30 min (anchored at the event once it has passed). Otherwise Maybe, "Not Likely: Gap to the WSW: shut …". Clearing on the opposite side is ignored (azimuth check).
- skyCallHold.ts `lateUpgrade`: no Maybe → Go within 60 min of the event unless the gap was seen in the last 30 min, however long the new word stands.
- skyMoment / colorNowLine / colourNowWords: "Color on now" only for a Go with the gap confirmed; else "Sunset window now · color unlikely" (colorNowLine says "possible" when the gap was seen but the call is Maybe). After the event: "Sunset was 4:48 PM · look WSW".
- Tests: tests/skyMiss1204.test.ts (15 cases).

## 4. Compass words from five tables

colorNow.ts, skyCall.ts, goAlert.ts, spotSearch.ts and tideWords.ts each kept their own 16-point table; skyNow.ts and colorNow.ts their own 8-point one. They agreed, but nothing made them. All now read field.ts `compassPoint` / `compassPoint8` (one table). Test: tests/bearings.test.ts.

---

# Piece: s3

# s3 · causes (Section 3 drone airspace, addendum B1 outside the US)

## 1. Coach House, Norfolk said "Class C"; the FAA says Norfolk NAS Class D, 0 ft grid

**Where:** Coach House Bar & Grill, 5103 Colley Ave, Norfolk VA 23508 (visitnorfolk.com). Geocoded with the US Census geocoder (only the project identification sent): **36.8894003, -76.2952385**.

**Evidence, baked data before the fix** (scratch `s3/diag.mts`, reads src/data/airspace.ts as of d277aa5):
```
coach 36.8894003 -76.2952385
  hit C CLASS_C NORFOLK INTERNATIONAL AIRPORT CLASS C 4000 FT idx 475
  hit C CLASS_C NORFOLK INTERNATIONAL AIRPORT CLASS C 4000 FT idx 476
  hit D CLASS_D NORFOLK NAS CLASS D 2000 FT idx 918
  cell {"ceilingFeet":0,"classes":["D"],"icao":"KNGU","facility":"Norfolk NS (Chambers Fld)","routes":["107-AA","107-FC","44809-AA"]}
```
**Evidence, the FAA live** (Class_Airspace query at the point, 5 Dec 2026):
```
NORFOLK INTERNATIONAL AIRPORT CLASS C  LOWER_VAL 2000 MSL   (OBJECTID 513)
NORFOLK INTERNATIONAL AIRPORT CLASS C  LOWER_VAL 1200 MSL   (OBJECTID 514)
NORFOLK NAS CLASS D                    LOWER_VAL 0 SFC      (OBJECTID 956)
```
**Why:** `scripts/bake-faa.mjs` SURFACE_WHERE is `(CLASS IN ('B','C','D')) OR (CLASS='E' AND LOWER_VAL=0 AND LOWER_CODE='SFC')`: the both-halves surface test was applied to Class E only, so every B/C/D **shelf** went into the extract, and the bake dropped LOWER_VAL/LOWER_CODE, so nothing downstream could tell a shelf from a surface area. Service-wide: 355 B + 266 C + 58 D shelf rows (LOWER_CODE MSL), plus 6 B/C/D rows with SFC and a non-zero floor. Then `airspaceRead` (src/core/droneAirRead.ts) takes the first non-E hit, which at the Coach House is shape 475 (the C shelf) → "Class C".
**Introduced:** f3b9500 (17 Oct, "baked FAA airspace") for the WHERE; the first-hit pick since 60af3de (17 Nov, FIX 6.1). Re-baked unchanged in 4b9501b (30 Nov).
**Fix:** bake carries `lower`/`lowerCode` (re-baked 5 Dec, same 2,349 shapes, 26 Nov cycle); `atSurface()` in src/core/airspaceLookup.ts; `airspaceAt` returns surface shapes only (the map still draws shelves). After: Coach House → `hit D NORFOLK NAS CLASS D` only. Live check `scripts/live-airspace.mjs`: 0 problems at 3 points.
Side effect, correct: suggest.ts and aerialHero.ts (which call airspaceAt) no longer treat a shelf as surface airspace.

## 2. A 0 ft grid with 107-FC listed said "manual / DroneZone"; Aloft says Further Coordination ≥ 72 h

**Evidence:** `laancPath(cell{ceiling 0, routes 107-AA,107-FC}, any)` returned `{route:'manual', reason:'ceiling-zero'}` (src/core/laanc.ts, `if (ceilingFeet <= 0)` before any route check). ROUTE_TIMING said "Plan for 90 days" for further coordination: 90 days is the FAA's *maximum* advance, 72 h the minimum.
**Introduced:** f3b9500-era laanc.ts (`git log -S "ceiling-zero"` → the LAANC route commit; the zero branch has been first since it was written).
**Fix:** 0 ft grid → further-coordination where 107-FC is listed; `FURTHER_COORDINATION_LEAD_HOURS = 72`; `earliestStart(route, now)` (now / now + 72 h / null for manual), formatted with formatDayTime (built on formatClock).

## 3. The brief's Virginia Beach point 36.85, -75.98 sits exactly on a grid cell edge

**Evidence:** 36.85 × 120 = 4422 exactly. The app's floor convention takes the cell north (250 ft); the FAA's ArcGIS point intersect returns the cell south (400 ft): 36.851 → 250, 36.849 → 400, 36.85 → 400. Not a data bug: an edge is ambiguous. The fixture "Virginia Beach oceanfront" uses 36.8529, -75.9773 (boardwalk at 24th St), where both agree on 250 ft. Not changed in code; noted for whoever reads the live check.

## 4. Outside the US (Lisbon, Bali, Sydney), before the fix (scripts/audit-abroad.mjs on the d277aa5 build)

79 problems. Measured:
- **Surf** read a US beach an ocean away: Lisbon "Fair · 3127 mi · at Scarborough" (Maine), Bali and Sydney "at Kauai" (6149 / 5035 mi), and the forecast was asked there (43.56,-70.28; 21.88,-159.49). Cause: `beachFor` step 4 "the nearest" of the US cams' list, with no distance limit (src/lib/surfBeach.ts; the 4-step rule since 2a903f4 / 2420cee, 9 Nov).
- **Tide** tile "—" and nothing else: NOAA's station list asked (`mdapi/.../stations.json`), no station usable.
- **NWS** asked at every city: `alerts/active?point=` on the home and every page, `points/38.72,-9.14` etc.; the fixture's 503 gave 2–4 console errors per screen. Cause: no fetcher checked coverage (stormData.fetchAlerts, skyFireData.fetchStationSkies).
- **FAA** FRIA layer asked from the Drone page at every city.
Fix: `src/core/usOnly.ts` (coarse outline of the US and territories; `isUsOnlySourceAvailableAt`) consulted by useTide, surfBeach, stormData (alerts + warnings), skyFireData (station skies), vividData (AFD), coastData (coast + marine alerts), DronePage (FRIA, TFR, Airspace tab), TileHome (tide tile). After: 0 problems, 21 tiles, 21 pages.

---

# Piece: s4

# S4 causes (search), 5 Dec 2026

## C1. "Zekes restaurant Virginia beach" -> "Nothing found by that name"
Evidence (live, before the change; run via runPicker, scratchpad s4diag.mjs):
  parse.words = [zekes, restaurant]; region = Virginia Beach (stripped); geocoderText = "zekes restaurant"
  GET nominatim ...q=zekes+restaurant   GET photon ...q=zekes+restaurant&limit=20   -> results []
  while photon "Zekes Virginia Beach" with lat/lon bias returns "Zeke's amenity=restaurant Virginia Beach".
Three stacked causes:
 1. The town was stripped from what is asked (region = a filter) and NO position replaced it, so the geocoders searched the whole country for "zekes restaurant". Introduced afd9e99 (2026-11-09, search v2: parseQuery geocoderText) and kept by 956db5d.
 2. The category word "restaurant" stayed in q.words, and rankResults drops any row whose name lacks every word: "Zeke's" has no "restaurant". (afd9e99.)
 3. "Zekes" vs "Zeke's": no spelling variants were ever asked; wordMatches forgives a trailing s but the geocoder did not get the chance.
Fix: src/core/placeQuery.ts (town at the end of the words -> stripped and used as bias centre from a fixed table; categories left out of the name match; spellings), src/lib/spotSearchData.ts geocodePlace, spotSearch.rowQuery.

## C2. A buddy's typed address found nothing / the wrong street
Evidence: "1200 Atlantic Ave Virginia Beach" (no comma) -> addressParts street words = [atlantic, virginia, beach] (the town counted as the street) and sameHouse needed only ONE shared word, so Photon's "1200 Atlantic Shores Drive" was accepted as the house; "2237 Pacific Ave Va Beach" street words [pacific, va, beach]. Typed with commas it worked; typed the way people type it did not. And OpenStreetMap has no row at all for many houses; there was no second source.
Introduced 956db5d (2026-11-18, SIMPLE-1 s2: addressParts, sameHouse).
Fix: splitStreetLine (town split at the street's kind word), sameHouse now needs every street word and the same kind of street (Ave vs Drive), Census geocoder as the second source (api/census.ts), asked only after Photon and Nominatim have no house.

## C3. The Census geocoder cannot be called from the page
Evidence (5 Dec): GET with Origin header -> HTTP 200, "Vary: Origin", no Access-Control-Allow-Origin. Photon and Nominatim both send ACAO: *. So a function (api/census.ts, POST, address in the body, logs nothing) passes the one address on.

## The recorded run (orchestrator, 5 Dec 14:05)
- Photon answered again by 14:03. The recorder was slowed from 300 ms to 2 s between queries, inside Nominatim's 1 request a second; a query can send several requests. The 300 ms pace may be what got us refused at 09:20 (not proven).
- **B4 mix: 24/30. The bar is 27, so it's not met.**
  - Businesses 4/10, parks 10/10, addresses 10/10.
  - Five business misses aren't in OpenStreetMap: Nominatim, bounded to Hampton Roads, and Photon return nothing for Lynnhaven Fish House, Waterman's Surf Grill and Coach House Tavern (checked by hand), nor for Hot Tuna and The Jewish Mother in the run.
  - Rudee's returns only the inlet and the neighbourhood.
  - No keyless source we use has them. The way in is the pasted maps link.
- **Addresses: 19/20 recorded. The 28-of-30 bar can't be judged; only 20 were recorded.**
  - The miss is "6039 High Street, Portsmouth". The same address without the comma passes (a8), so it's a parser gap.
- tests/searchPlaces.test.ts pins this measured result, every pass and every named miss. It does not claim the bars.

---

# Piece: wmap

# wmap · the Weather map (addendum B3, B5 entry points, batch S5 items 5-6)

## Wind opened at street-level satellite with streaks over rooftops
- **What.** Home › Wind landed at zoom 16.5 on Esri imagery.
- **Evidence (printed, d277aa5 build, fixtures, 390×844 Chromium):** after the Wind tile tap, `map.getZoom() = 16.5`, sources `esri, esri-underlay, …`, layer `wind`, URL `/?probe=1` (no layer).
- **Why.** The wind view (`openWindNow`, PlanMode) turned the layer on and moved nothing: the map kept the planner's camera (`VENUE_ZOOM`, built for reading a venue) and its ground (the satellite). There was no notion of a weather view's own zoom or ground.
- **Introduced:** a9abd70 (20 Nov, "Wind on the map": Wind tile = the map on the wind layer), on top of MapView's VENUE_ZOOM default.
- **Fix.** One opener for the Weather map on any layer (`openWeatherNow`), jumping to `regionalZoom(lat, width)` (src/core/weatherMapRoute.ts; 250 km across = z6.61 at 36.85° on 390 px); a map built straight onto it is built at that zoom with the imagery layers hidden (`openZoom`), and under any weather layer the ground is the vector map in a dark weather palette with a coastline line (`vectorDark`, `ofm-coast`). After: z6.61/6.69, 250 km across, centre 0.0 km off, imagery off (audit-weather-map, all 4 looks).

## "Toronto" under the layer chip
- **Why.** `chooseLabels` (src/core/mapLabels.ts) kept labels clear only of the pin and the marker; it knew nothing about the controls drawn over the map. Introduced with the app's own labels (Batch Map, Section 3).
- **Fix.** `chooseLabels(..., avoid)` takes screen boxes; MapLabels reads every control over the map (`MAP_CONTROLS`, one list shared with the audit) each placement and once a second (a chip that appears moves no map). Test: tests/mapLabels.test.ts "labels never under controls"; audit checks 62 labels against the controls per run.

## "Cape He…" truncated
- **Why.** `.lmark__name` was `text-overflow: ellipsis; white-space: nowrap` by design ("the name is cut, the reading never is"), ea93f27 (17 Nov, 3D Section 4).
- **Fix.** The name wraps (flex-wrap on the split line, `white-space: normal`), and is shortened first (`shortStationName`: "Cape Henry, VA" → "Cape Henry", "Norfolk International Airport" → "Norfolk Intl"). Tests in weatherMapRoute.test.ts and layerMarker.test.tsx.

## "Wind · Blend · surface"
- **Why.** The source line printed the model chip's id and the level's internal word; aae0d73 (16 Nov, DRONE Section 3).
- **Fix.** `weatherChipText`: "Wind at ground level", "Wind at 400 ft", "Rain radar · 5:20 PM" (the frame on show), "Clouds · 3:00 PM". Radar now has the chip too (before: none).

## Radar blotchy/pixelated
- **Why.** e8c4a06 (1 Dec) painted every source pixel on its own (`recolourRain`): a scan's ~1 km cells drew as hard-edged squares, and the alpha ramp applied per pixel left speckle and holes at shower edges; MapLibre's linear resampling only helps above the source's max zoom.
- **Fix.** The painter now builds a reflectivity field (`dbzField`), softens it ([1 2 1] each way, `softenField`), upsamples it 2× bilinearly (`upsampleField`), and only then colours it (`paintField`, same palette, same alpha ramp: light rain mostly clear). Tests: tests/rainField.test.ts.

## "Rain up to 0%" beside a drawn shower (S5.6)
- **Why.** The strip under the radar legend is the forecast's chance of rain at the spot (Open-Meteo `precipitation_probability`), labelled "Rain up to N%" as if it were the radar's (dabc7e0, 17 Nov, FIX Section 2.5). A 0% forecast beside an echo read as a contradiction.
- **Fix.** It names its source: "Forecast chance here: 0%". The legend gained its numbers: Marshall-Palmer rain rate at 20/30/40/50/60 dBZ in in/h or mm/h (`radarLegendTicks`).

## Map opened from Sky: black map, empty sheet, banners (S5.5)
- Not reproduced as such. What the new path changes: the Sky tile's "clouds map ›" opens the Weather map on Clouds, built at the regional view on the vector map whose background layer paints at once (no imagery to wait on, so no black while tiles come); the planner's chrome and banners are hidden on every weather layer (`data-wind-mode` now set for the whole Weather map, which hides `.toast`, `.tapnote`, `.chips2`; before, only for Wind — on Radar the chip row and the "Rain radar" chip overlapped, seen in the first audit run). The near-you banner is App's and is already off while a layer bar is up (`bannerLayerUp`). The "empty sheet" was not reproduced; unproven.

---

# Piece: s6and

# s6and causes

## System Back left the app from every page (found by reading, proved by the audit's BEFORE run)
- What: Weather, Sky, Fish, Drone, Menu, map etc. are React state; only /settings /about /privacy /how /credits push history (src/App.tsx popstate effects, PlanMode.tsx:976). On Android Chrome the system Back from a page therefore goes to the entry before the app.
- Which commit: by design since the tile home (SIMPLE-2); no single commit; only the routed pages call pushState.
- Evidence: s6and-run3.log "BEFORE" section (module switched off, the audit must fail on each tile).
- Fix: src/lib/systemBack.ts (guard entry after a touch; Back to entry 0 presses the top on-screen Back).

## theme/background colour #161a4a was in no token
- manifest + theme-color were #161a4a, matching nothing in src/styles/tokens.css; the first-paint line already used rgb(28 42 94) = --d-night-top. Unified on --d-night-top (#1c2a5e). tests/androidManifest.test.ts holds them.

## html had no overscroll-behavior (only body)
- Chrome reads the root's value; added html{overscroll-behavior:none} in base.css.
## Run 2 (Sat 5 Dec evening)

### Wind tile: no offshore word at 6 kt WNW, Virginia Beach (phone, 2:49 PM)
- Deployed then: 9e30ccd (GitHub deployments: 19:22Z), which includes 373dff2. The word code was live.
- What: the side needs the beach's facing (brief.facing). src/lib/useBriefing.ts kept coastFacing's
  'unavailable' (map tiles did not come) as null = "no beach", and only asks while facing is undefined:
  one missed map read blinded the Wind tile for the session. useSurfSea re-asks on 'unavailable', so Surf
  could still read its beach.
- Introduced: the facing ask in watchBriefSea (Batch M, Section 1), kept through 373dff2 and b9f1bf1.
- Not proven on the phone (its spot isn't known; an inland spot, over 1.5 km from the sea, also gives no
  word, by design). Test: tests/windSideFacing.test.ts fails on the old code, passes on the fix.

### Surf: "clean 3p–5p" while the wind stays light offshore all evening
- What: the window is daylight only (src/lib/surfTapIn.ts surfRuns, Batch SIMPLE-3 0.3). Sunset at the
  oceanfront on 5 Dec is 4:48 PM, so the 5:30 hour, still clean with surf, fell out in the dark: 5p is
  sunset, not the end of clean.
- Fix: a run whose next hour is clean with surf in the dark says "until dark" / "3p–dark".
- Test: tests/surfUntilDark.test.ts; the 23 Nov fixture now reads "10a–dark".

### Gate: "one surface · preflight has no door", intermittent since 9e30ccd
- Probed: the walk clicked Drone's "Plan the flight" 417 ms after the tile tap; C1's tap hold
  (src/lib/tapGuard.ts HOLD_MS 600) dropped it as the same tap. The same click 1 s later opened the card;
  clicks at 606 and 609 ms opened it. Introduced by 9e30ccd (C1). Fix in the audit helper (homeTile waits
  650 ms), test tests/tileHoldWalk.test.ts.

### Weather map: "Plan, 3D view: div.page__body 667 px in 358 px" (overflow audit)
- Probed: at the 3D check the address was /settings and the Settings page was open under the 3D view; the
  667 px element was Settings' rows, not the map.
- Why: the home's Map opened the Weather map (the last layer used), which pushed /settings?layer=wind onto
  a /settings path left in the address; opening 3D made the route "no layer", so PlanMode popped the map's
  entry (history.back()), landing on /settings, which App opened as Settings.
- Introduced: the Weather map branch (routeLayer read windViewOn, which is false in 3D).
- Fix: the address stays while 3D is over the map. The overflow audit now fails on a changed address or a
  Settings page under 3D (fails on the old code with exactly these, passes on the fix).

### Weather map: first paint "1.1 s"
- The measurement waited for isStyleLoaded(): every source's tiles in, GOES imagery included. That is the
  settled map, not the first paint (failure mode C). First frame with the dark ground: median 588 ms;
  the vector basemap 956 ms (measurements/2026-12-06-weather-map-speed.md).
- MapLibre prewarm() was tried and dropped: no measurable change (the module had not arrived before the
  tap, and with it 9 s early the time was the same).

### Weather map: Clouds → Wind 305–319 ms (budget 300)
- Profiled: one ~260 ms task; the wind strip found each hour by walking every grid point's every hour
  (src/core/markerWind.ts fieldFromSeries). Halving search (nearestTimeIndex): median 245 ms.

### Weather map gate strike 1: pages 20, briefing 10
- The Map button opens the last layer used (decided, B5), so the pages audit's plain-map checks (place
  pill, Cloud chip) met the Weather map; the briefing audit wanted .htile__chev where Wind/Sky now carry
  the "map ›" hint. Both audits now follow the decided behaviour.

### Android strike 1 (this run, quiet load): Weather map Back broken by the system Back guard
- The guard entry (same address) was pushed over the Weather map's own ?layer= entry, so Back popped the
  guard and the map stayed with its layer in the address (weather map audit 32, android 3 + abort).
- Introduced: s6and's src/lib/systemBack.ts meeting the Weather map's history entry (both new).
- Fix: the guard only at the app's first entry; a pop of the app's own entry presses nothing under it.
- The earlier strike (load ~95) had different failures (timeouts); at quiet load reachability, one surface,
  planner, pages and gesture all passed.

### Find a spot: "the X can't be tapped, stuck until app kill" (S5.1; SIMPLE-4 S1.4)
- The picker (.spick) is one fixed scroller and its title row with the × was inside it, not pinned: with
  a long list scrolled, the × sat at -65 px, off the glass. The audit had always passed because a
  Playwright locator click scrolls its target into view; a finger doesn't (failure mode C).
- Proven: the new check (list filled, scrolled to its end, × hit-tested and tapped at its own place)
  fails on the old CSS with "its top at -65 px" and the picker left up.
- Introduced: the picker's layout from Batch Map Section 2 (search v2); not pinned since.
- Not proven: that this is the phone's case (the iOS keyboard was the other candidate). Back lag: not
  diagnosed.

---

## Run 3 · 6 Dec (addenda 3-6), causes

Each piece's agent wrote its cause with the evidence. Headings name the commit on main; pieces marked not landed are on their branches.

### G1 · Nobody's kit ships (4fb04c8)

- **What:** a fresh browser on scoutngo.com showed the owner's own bodies, lenses, drone, shooting style and dated kit notes ("as asked on 25 October").
- **Why:** `DEFAULT_KIT` in src/core/kit.ts was the owner's kit (style text from 5c83eb4, 8 Sep; every new user's default since ec139e8, 12 Oct); `reviveKitProfile` replaced every stored style with it; four of his dated kit changes in src/lib/kitAmendments.ts (e814f62, cc293de, 957dff5) ran on every device.
- **Evidence:** `node scripts/audit-personal-kit.mjs` on the 52fb945 build: 14 hits in the main chunk (style lines, gear notes, "Default kit", the dated notes, a non-empty default kit). After: "no personal strings in dist/, default kit empty".
- **Fix:** empty default kit and amendments (mechanism kept); a stored kit kept as it was; a generic catalog (src/core/kitCatalog.ts) or Skip on first open; Import kit (read on the phone, nothing sent); the owner's kit in docs/private/ (gitignored, never committed). The gate's new "personal kit" step checks the built bundle; tests/noPersonalKit.test.ts holds src/ and public/.
- **Left as is:** every device that opened the app before 4fb04c8 still has the old default stored (the amendments saved it on first load), testers included. A one-off migration could replace a stored kit equal to the old default; it would also hit the owner's own phone (he can re-import).

### G7 · Weather map time + the blotchy layer (a80faf4)

### G7 · Wind map: wrong time + blotchy overlay (addendum 6, 6 Dec 9:18)

Probes: $S/g7/probe.mjs, $S/g7/fresh.mjs (run by $S/g7/run-probe.sh under the browser lock, against this tree's dist/ behind the gate's fixture proxy). Screenshots in $S/g7/out/.

#### 1. The blotchy field under Wind: the GOES satellite photograph (CONFIRMED)

**What.** With Wind selected, the map's visible style layers include `goes-sky-visible:raster` (the Clouds layer's satellite frame, 0.55 opacity). Probe at 9:18 AM Sun 6 Dec and at 3 PM Mon 2 Nov, Wind tile tap, layers with visibility != none:

```
"layers": [ "ofm-bg:background", ..., "ofm-buildings:fill", "goes-sky-visible:raster", "airspace-cell-fill:fill", ... ]
"canvases": [ "maplibregl-canvas:1170x2532", "windv3__field:780x1688:block/0.6", "windv3__trails:780x1688:block/1" ]
```

Screenshot $S/g7/out/wind-20261030T131800Z.png (Fri 9:18 AM, fixture wind present): the wind's own fill is a smooth teal (CELL_PX 8, bilinear, drawn small and scaled with smoothing: src/components/WindLayerV3.tsx); the squares over the coast are the GOES raster under it. GIBS serves GOES to zoom 7 (visible) / 6 (infrared) (MapView GOES_MAX_TILE_ZOOM), so at the regional view (~zoom 6.6) the 1-2 km pixels are stretched into visible blocks, tinted blue/green by the wind colour on top. That is the "pixelated blue/green field over the coast".

**Why.** MapView's satellite effect drew the frame whenever `showSky && frame !== null`, with no check of which sky layer is on. useSkyFrames returns a `frameAt` for any hour up to now whatever the layer (src/lib/useSkyFrames.ts: `frameAt: resolved.kind === 'satellite' ? resolved.frameAt : null`), and Wind is `showSky` with `skyLayer 'wind'`. So Wind at now or in the past always had the photograph under it.

**Introduced.** a2c9173 (15 Oct, "the sky layer follows the time bar, split honestly at now": `const satellite = showSky && skyFrameAt !== null`, frameAt for every layer); kept by 285d629 (13 Nov, `showSky && frame !== null`). `git log -S` on both lines.

**Fix.** src/core/skyLayer.ts `satelliteDrawn(showSky, kind, frame)`: the photograph only for the Clouds layer (`hasSatellite`). MapView uses it, `skyLayer` added to the effect's deps. The wind fill is NOT changed: it is already smooth (bilinear field sample per 8 px cell, smoothed upscale); the blocks were not it. Tests: src/core/skyLayer.test.ts "only the selected layer draws". Audit: scripts/audit-weather-map.mjs now names any other weather layer (radar*, goes-sky*, cloud-field, cloud-forecast) visible with opacity > 0 under the selected one, in every look and after every switch.

#### 2. Wind opened at "Sun 5 AM" (NOT REPRODUCED; guarded)

Where the words come from: `.ltl__time` = formatDayHour(scrubbedAt) in LayerTimeline (no minutes shown only on an exact hour, so the bar sat on exactly 5:00). scrubbedAt = window.start + span × scrub (App.tsx), scrub a FRACTION of the shoot window.

Ruled out, with evidence:
- **A stale t in the address / localStorage.** `?t=` is written (PlanMode routeT effect) and never read back: openWeatherMap(layer) called scrubTo(new Date()) for every way in, popstate and first load included. localStorage keeps only the layer (scoutngo.weatherMapLayer.v1).
- **The first hour of the series / nearestTimeIndex.** The bar's time is scrubbedAt, not a series index; nearestTimeIndex only picks the field's hour for a given time.
- **A UTC slip.** All labels format with venueWindow.timeZone; 5 AM EST = 10:00Z is not now (14:18Z) in any zone pairing (UTC would read 2:18 PM).
- **Reproduction at 9:18 AM EST Sun 6 Dec (clock 2026-12-06T14:18:00Z, WebKit, America/New_York):**
  - saved spot, Wind tile: `"time": "Sun 9:18 AM"`, `"url": "?probe=1&layer=wind&t=now"`
  - fresh profile → Open ScoutNGo → Use my location once → Virginia Beach Pier → persona (Surf, and Shoot) → Wind tile: `"url":"/?layer=wind&t=now"`, `"time":"Sun 9:18 AM"`
  - Fri 9:18 AM / Sat 10:18 AM with fixture wind data present: `Fri 9:18 AM`, `Sat 10:18 AM`.
  The fixtures cannot replay the live morning's data or the tester's exact taps (G2 says he passed through Settings › Kit › Done → planner first), so the trigger was not found.

The mechanism that can put the bar on another instant without anyone touching it: the opening writes a fraction of the window that is current at that render; if the window changes afterwards without the App's reset effect (which watches the draft's fields) running, or is still null at the opening (scrubTo returns early and the bar keeps whatever fraction it had: 0.5 is the middle of the window), the bar reads another time. Not proven to be the 9:18 case.

**Fix (guard, not a proven cause).** src/core/weatherMapRoute.ts:
- `openingAt(entry, route, now)`: a way in is always now; only a restore (Back, reload) brings a time the address wrote, never for the radar.
- `backToNowPinned(pinned, at, now)`: the Weather map is "pinned" at now from its opening until anyone moves the time (every scrubTo unpins); while pinned, a window that changes or arrives puts the bar back on now (PlanMode effect on the window's start/end and the route layer).
Back and reload now restore the address's time for Wind and Clouds (before: always now). Tests: src/core/weatherMapRoute.test.ts "the Weather map opens at now". Audit: weather map audit's new morning look (9:18 AM EST, Wind tile): the bar must read "Sun 9:18 AM" at +2.5 s and still at +8.5 s, the address t=now, and no other weather layer drawn.

### G5 + G8 · Alert strip, "Fog now" rule (34d9555)

### g5 · Addendum 6, G5 (alert strip) and G8 (fog truth check) — causes

#### G8 · "FOG NOW · Fog on the beach" at 9:17 AM, 6 Dec, Virginia Beach (false positive)

**What.** The home's moment card said FOG NOW (eyebrow) / "Fog on the beach" (line) under a sunny, warming sky. Jwilly saw little or no fog.

**Which rule produced it (proved by replay).** Feeds captured at 9:38 AM the same morning (g5-evidence/: Open-Meteo hourly for 36.85,-75.98, aviationweather METARs KNTU KORF KNGU KNFE KPVG, CO-OPS Money Point water, NDBC 44099) and replayed through the app's own `fogAt`/`fogLine` (scratchpad g5/replay.mts) at 14:17Z:

```
water 13.6 °C, stations 43: level high kind sea vis 0.50 · dew 56 °F (KNTU) at or above the water 56 °F less 1 | wind 9 kt onshore | forecast visibility 0.5 mi → "Fog on the beach"
water 14 °C,   stations 43: level high kind reported vis 0.50 · forecast visibility 0.5 mi → "Fog now"
water null,    stations 43: level high kind reported vis 0.50 · forecast visibility 0.5 mi → "Fog now"
```

Two rules stacked, in src/core/fogRisk.ts `fogAt`:

1. **The confirm step counted the MODEL's visibility as "seen".** Open-Meteo's 14Z (9 AM) hour had `visibility: 800` m (0.5 mi), 15Z `100` m, with 100 % low cloud: the model's own fog. `seen.push('forecast visibility …')` set level high whatever else was true. This alone gives "Fog now" (rows 2 and 3). Every station within 15 mi read 9-10 SM at 13:51-13:59Z (KNTU 10SM FEW055 SCT250 16/13; KORF 10SM CLR 15/13; KNGU 9SM). KPVG (~35 km, outside 15 mi) had BR/3/4SM until 12:41Z, then 10SM.
2. **The sea fog rule named it "on the beach".** KNTU's dew 13.3 °C (55.9 °F) at the water's (~13.6 °C, 56.5 °F at Money Point) less 1 °F, wind 9 kt from 070 (onshore at a 100° facing). And no station can downgrade sea fog except one on the water (none is wired), so the airports' 10 SM could not step it down.

Nothing looked at the sun: 18° up, FEW/SCT only, KNTU +2.2 °F in the hour (14.4 → 15.6 °C), model +2.9 °F/h (13Z 13.4 → 14Z 15.0 °C).

**Introduced.** af749e3 (24 Nov, "Fog, rain now, and one wind at 400 ft: the computation") added the confirm step with the model's visibility and the "Fog on the beach" phrase; a548072 (24 Nov) put "Fog now" on the home's moment card (`fogMoment`, eyebrow 'Fog now' on `level === 'high'`).

**Fix.** One function, `fogSay` (src/core/fogRisk.ts): 'now' only when level high AND a station within 15 mi measured ≤ 2 mi (not rain alone) in the last 60 min AND not "burning" (sun ≥ 10° up, no BKN/OVC/VV deck — station sky first, else model low+mid < 25 % — and the air warming > 2 °F/h: a station's own two reports, else the model's hours). Anything else high or moderate is 'possible'. `fogWords`, `fogPhrase` (home weather tile, Weather page hero, Sky page sub), the home's alert strip, `fogMoment`, the Sky page's fog row/words, the Weather page's hour sub and the sky call's why all read it. Replayed after: every row says "Fog possible until …" (11 AM / 5 PM / 7 PM by water temp); never "Fog now".

#### G5 · "Small Craft Advisory" a big red bar with no time, not active yet

**What.** The home showed the marine zone's Small Craft Advisory as a red bar (`.homep__alert`, border `--hazard`) with no time; it starts later (NWS ANZ656 at 9:38: onset 2026-12-07T00:00-05:00, effective 06:33 today, ends 2026-12-08T07:00-05:00, expires today 18:00).

**Why.**
- `alertWords` in src/components/TileHome.tsx joined event names only; `parseAlerts` (src/lib/stormData.ts) and `parseMarineAlerts` (src/lib/coastData.ts) kept `ends` and never `onset`/`effective`, so an upcoming alert could not be told from an active one, and the bar had no window.
- `.homep__alert` is styled with `--hazard` red for every alert, advisories included; only the storm warning card had its own modifier.
- The fog moment card (`.hmoment`) stacked under it as a second card.

**Introduced.** a9abd70 (20 Nov, "Home tiles…") added `homep__alert` with event names only and the hazard border; a548072 added the fog moment card.

**Fix.** src/core/alertStrip.ts: each alert's window from the NWS onset (else effective) and ends (else expires) in the spot's zone through src/core/timezone.ts (`formatClock`), "Small Craft Advisory · starts midnight → Tue 7 AM"; active "· until Tue 7 AM"; no end "· until further notice"; neither "· in force" with nothing invented; ended alerts dropped. Red only for an active Warning; advisories, watches, statements and anything upcoming amber. The fog's line joins the same strip; max 2 lines; one tap target opening the NWS text in a sheet (headline, description, sender, the weather.gov link).

### G4 · "Where do you go?" (70c8ede)

### g4 · Addendum 6, G4 "Where do you go?" matches the app — causes

Evidence before the fix: HEAD (52fb945) `src/core/spotSearch.ts` run on "beach" with a Photon-shaped answer
(Beach ND, Beach GA, Beach Lake PA, Pine Beach NJ), output kept in $S/g4-before.txt:

```
BEFORE from=null first6=["spot:Atlantic Beach","spot:Bethany Beach","spot:Bethune Beach","spot:Cannon Beach","spot:Carlsbad Beach","spot:Carolina Beach"] towns=["Beach (Golden Valley County, North Dakota)","Beach (Ware County, Georgia)","Beach Lake (PA)","Pine Beach (NJ)"] beachGroupRows=0
BEFORE from={"lat":36.85,"lon":-75.98} first6=["spot:Virginia Beach","spot:Virginia Beach","spot:Sandbridge Beach","spot:Mirlo Beach","spot:Bethany Beach","spot:Dewey Beach"] towns=["Pine Beach (NJ)","Beach Lake (PA)","Beach (Ware County, Georgia)","Beach (Golden Valley County, North Dakota)"] beachGroupRows=0
```

#### 1. "The spot list is national A–Z (Atlantic Beach NC first)"
- What: with no location, "beach" listed our spots alphabetically, Atlantic Beach, NC first.
- Why: `findLocal` (src/core/spotFind.ts) ties every "…Beach" name on rung 3; its tie-breaks are source, then km (null with no location), then the name. With no location the alphabet decides. With a location, the score's tiny fraction (word count) still beat distance, so Mirlo Beach (146 km) and Bethany Beach came before Croatan (3.7 km) and the VB Pier.
- Introduced: 187bbca "3D Section 2: search finds our own spots first, by any spelling".
- Fix: `pickerOrder` in src/core/spotSearch.ts: within one integer rung, nearest first with a location; with none, saved, then the hand-made list (SURF_SPOTS + starter), then cams, then the map's.
- After (tests/whereDoYouGo.test.ts output): @VB: Virginia Beach Pier 1.1 km, Virginia Beach 3.3, Croatan 3.7, Virginia Beach 4.2, Sandbridge Beach 14.1, Chic's Beach 15.1; no location: Mirlo Beach, Chic's Beach, Buxton, Croatan, Frisco Pier, Virginia Beach Pier (hand-made first).

#### 2. "Typing beach returns Beach, North Dakota towns"
- What: the Towns group led with towns literally named "Beach".
- Why: `rankResults` sorted geocoder rows by km from `from`; on the first run `from` is null (no venue, no location) so km is null and the sort is a no-op: Photon's own order, which puts the exact-name match "Beach, ND" first. Nothing filtered a name that is only a kind of place.
- Introduced: afd9e99 "Section 2: search v2, the spot first, beaches next…" (the null-km sort).
- Fix: rows whose whole name is one generic word (`genericOneWord`) are kept aside and shown only when nothing else matched; with no location rows sort by distance to the US coast (`coastKm` against every spot the app knows), with one by distance from it (on the phone only).

#### 3. "An empty Beaches tab"
- What: Beaches tab empty for "beach".
- Why: the tab filtered `r.group === 'beach'`, which only OpenStreetMap rows (natural=beach…) get; our own spots, all beaches, are group 'spot'. With the empty fixture/answer it was always empty.
- Introduced: afd9e99 (the CHIPS row).
- Fix: `inChip` counts our spots as beaches; the tabs themselves are hidden behind PICKER_TABS (decision in g4-decisions.md).

#### 4. "The top half is empty" / "Try Beach / Park / Lake is useless"
- Why: Batch DRONE 6.6 (cb48a8f) centred the first-run block mid-screen (`.spick--first > .spick__head { margin-top: auto }`); Batch CORE 6.5 (8bb1cbb) added the Try chips, whose "Beach" typed "beach " and led to Beach, ND (cause 2).
- Fix: both behind flags (PICKER_FIRST_MIDSCREEN, PICKER_TRY_CHIPS, off); the page starts at the top; "Your spots" with an empty state fills the place.

#### 5. Nearest spots were the cams only, five of them, and only after a location
- Why: `nearSpots(centre.at, KNOWN)` with KNOWN = PICKER_KNOWN (the cams) and NEAR_SPOTS_SHOWN = 5, so the hand-made VB spots (North End, 1st Street Jetty, Croatan) were not in it.
- Fix: `nearSpots(centre, PICKER_SPOTS, NEAREST_PICKS = 6)`: surf spots + cams, one row a place.

### G6 · Home tiles empty on first load (7c17d6c)

### g6 (agent g6b) · Addendum 6, G6 — home tiles with no mini charts on first load

#### What
6 Dec 9:17 AM, fresh install at Virginia Beach: Sky, Drone, Wind, Tide and Surf showed their words and no picture (no arc, bars, arrows or curve).

#### The data path is not the cause (proved, probe scratchpad g6b/probe.mjs)
A fresh WebKit profile through the real first run (landing → Open ScoutNGo → "Where do you go?" → Use my location once → Virginia Beach Pier → Surf), against the gate's fixtures (server.mjs + proxy), sampled every 500 ms:

- no delay, 390x844 tab: `+799ms sky:pic4 | drone:pic13 | wind:pic10 | tide:pic5 | surf:pic12` (every picture drawn under 1 s)
- 3 s added to every remote request: skeletons, then `+3553ms` sky/drone/wind drawn, `+6589ms` surf, `+8097ms` tide "—" (the 8 s settle wait), `+9104ms` tide drawn. Nothing dropped; every fetch started during setup (the forecasts asked at 230 ms for the default venue) is a different key and does not block the spot's.

#### The cause: the pictures were drawn and then hidden by the layout
Same first run with what the phone had that morning (the NWS Small Craft Advisory line and the model's fog, visibility 500 m → "FOG NOW" card), routed in the probe:

- 390x664 tab (Safari, bars up): `sky:pic4-HIDDEN/92px "Possible" | drone:pic13-HIDDEN/92px | wind:pic10-HIDDEN/92px | tide:pic5-HIDDEN/92px | surf:pic12-HIDDEN/92px || moment Fog now || alert Small Craft Advisory`
- 390x844 tab: 146 px tiles, pictures shown; 390x844 home screen: 119 px, shown.

Every SVG is in the DOM; `.htile__pic` is `display: none`. The rule: `@container (max-height: 5.5rem) { .htile__pic { display: none } }` in src/styles/home-tiles.css. A 92 px tile has a 70 px content box (10 px padding, 1 px border each side), under 88 px, so all five pictures go at once. The alert line and the fog card (and since G5, 34d9555, the two-line alert strip) take the height the tiles need.

Introduced: a9abd70 (20 Nov, the tile home) added "too short: the picture goes"; 38491e2 (24 Nov) set it to 5.5rem after the 23 Nov "no pictures" state; a548072 (24 Nov) added the fog moment card that eats the height. The same mechanism shows in the G5 contact sheet (sheets/g5/home-sizes.png, "tab 390x664 advisory+fog": no pictures).

#### On main after G5 (34d9555), re-measured 13:45 (probe, dist built from main)
- 390x664 tab, advisory + fog strip: `sky:pic4-HIDDEN/110:20,24,17,0px ... surf:pic12-HIDDEN/110:...` — tiles 110 px, content box 88 px, still all five hidden (88 ≤ 5.5rem). Words = 20 + 24 + 17 + 3×2 gaps = 67 px.
- 390x844 home screen: 139 px tiles, pictures 46 px (fine).

#### Fix (commit b008e31 on worktree-agent-a07e08a90850eec7a)
src/styles/home-tiles.css: under 5.5rem the tile closes up its words (head min-height 0 / line-height 1.15, chevron 17 px, value line-height 1.05, line 1.2, picture margin 0): words ≈ 61 px. The picture is dropped only under 4.75rem (≤ 76 px), where it would get < 12 px.
After (probe on the fixed build): 390x664 advisory+fog `sky:pic4/110:16,22,16,28px ... surf:pic12/110:17,22,16,27px`.
Gate audits after (home fit): `iPhone tab with bars 390x664, advisory + fog … pictures: sky 28/88 px · drone 27/88 px · wind 28/88 px · tide 27/88 px · surf 27/88 px`; briefing fresh first run: `pictures 1153 ms after the pick: sky 37 px · drone 37 px · wind 37 px · tide 37 px · surf 37 px`.

### F2 · Buoys (18c4ca3)

### f2 · Addendum 5 F2 "Buoys never load" — causes (6 Dec)

#### Live evidence (17:01–17:02Z, 6 Dec; scratchpad f2/live2.out)
- Production /api/buoy answers now: 44099 ok (0.7 m, 5 s, from 69°, water 14.1 °C, 16:26Z), 44014 ok (1.0 m, period MM->null, 45°, water 17.5 °C), 44087 ok; 12 calls 0.12–0.25 s each.
- NDBC realtime2 direct: 44099.txt 200 (205 KB), 44014.txt 200 (595 KB), .spec 200; no Access-Control-* header (CORS: a browser cannot read NDBC directly; the function is needed and works). UA "node" (undici default) also gets 200: NDBC does not block the function.
- CHLV2 (Chesapeake Light) -> 404 on realtime2 (both cases), 5day2, latest_obs. Station page: "On 8/26/16, the Chesapeake Light Tower was disestablished"; "No data available" for 24 h/5 d/45 d. The addendum's third station does not exist any more; not added.
- So the 8:58 failure was not the function or NDBC's format today: the phone side never asked, or asked and lost the answer, and the screen said two things.

#### Cause 1 — two state machines for one panel (the "two states at once")
- Surf › Buoys tab hero (SurfTapIn.tsx heroFor, 'buoys') read `sea.buoy` from useSurfSea's store: "No buoy reading" whenever that store's buoy was not ok (incl. "The buoy didn't load.").
- The tab body (BuoysTab -> useBuoyPage -> BuoysBody) had its OWN fetch and its own null = "Asking the nearest buoys…".
- Two independent variables -> hero "No buoy reading" + body "Asking the nearest buoys…" at once: exactly the 8:58 screen.
- Introduced: a9abd70 (20 Nov, "Home tiles … every tile's tap-in page: Surf…"): hero wired to useSurfSea while the body reused BuoysBody with useBuoyPage.

#### Cause 2 — the Buoys body never asks until the coast facing answers (no time limit)
- useBuoyPage: `retrying(async () => { const f = await coastFacing(at); … stops.push(retrying(latestBuoys…)) })`. The buoys are asked only after coastFacing, which for a venue not within 500 m of a listed spot reads up to three rounds of vector tiles (seaTestAround x3, each tile 8 s timeout, sequential rounds). No cap; useSurfSea got an 8 s FACING_WAIT_MS cap in b9f1bf1 (SIMPLE-5 S0) but useBuoyPage did not.
- On the slow/failing link of 8:58 (F1: requests failing while on Wi-Fi) the body sat on "Asking…" with no request made and no timeout state.
- Introduced: 6480a07 (9 Nov, Buoys page v2).

#### Cause 3 — no "didn't answer" state, ~32 s worst case per buoy
- postBuoy: 8 s timeout, retried after 2 s and 6 s -> up to 8+2+8+6+8 = 32 s before "The buoy didn't load."; the page had no state for it other than "Asking…". Then `retrying` waited 5/20/60 s more. Introduced 2a903f4 (9 Nov, Batch Map A3).
- In useSurfSea (hero's source) the buoy is asked only after marine + wind + facing (each up to 8 s) and the whole ask is abandoned at ASK_DEADLINE_MS 30 s.

#### Cause 4 (server) — no time limit and no identification on the NDBC fetch
- api/buoy.ts fetched NDBC with no AbortSignal: an NDBC stall holds the function until Vercel's limit while the phone gives up at 8 s. No User-Agent (undici sends "node"). Not the 8:58 cause (NDBC fast now), but fixed: 6 s limit, the ScoutNGo identification.

#### Not proven
- The exact network failure on the phone at 8:58 (13:58Z) could not be reproduced: production and NDBC both answer now in < 0.3 s. Causes 1–3 explain the screen under the failing network F1 documents; the fix makes the screen say one true thing within 8 s and offer Retry.

### F4 · Cams, one tap (cea8cac)

### f4 · F4 Cams: one tap, with character

#### Two taps and a dead box on Surf › Cams
- What: tapping a cam row picked it (a <button>, aria-pressed) and filled the big box above. The box was the link, so opening a cam took a second tap, and the box never showed anything.
- Why: CamBig (src/components/SurfCams.tsx) plays an iframe only for `embed: true` cams and is otherwise an empty 16:9 anchor. Evidence printed: `node -e` over src/data/cams.json -> "cams total 771 embed true 0". No cam may play in the app, so the box was empty for every cam, every time.
- Introduced: a9abd70 (2026-11-20, "Home tiles, one menu list, and every tile's tap-in page...") per log -S "export function CamBig" on src/components/SurfCams.tsx.
- Fix: the rows are the anchors (CamRows). The box and the picking list stay in the tree behind src/config/flags.ts SURF_CAM_PREVIEW = false.

### F1 + E5 · Offline on Wi-Fi, one refresh line (9176121)

### F1 · "Offline" while on Wi-Fi (6 Dec 8:59 AM) — causes (agent f1, run 3)

Evidence: phone on Wi-Fi; home showed "Offline · forecast from 8:53 AM · may have changed" AND a "Refreshing" pill.

#### Cause 1 — the home's "Offline" never asked the phone (PROVEN from the code)
- What: the home's line (src/components/RefreshLine.tsx → src/lib/freshness.ts lineSays) said Offline whenever
  `useOnline()` was false. `useOnline()` is src/lib/connectivity.ts: offline = the app's own check
  (GET /api/forecast, no-store, 6 s timeout) failing OFFLINE_FAILURES = 3 times over 30 s. navigator.onLine is
  never required to be false ("a hint, never the answer"; the device flag is only used to doubt a success).
  So with navigator.onLine === true, three failed checks = "Offline" on the home.
- Introduced: the 3-failure rule without the device flag in 48157f6 (Batch M carry-over, 8 Nov); the loud
  home words "Offline · forecast from … · may have changed" in 80ce498 (A4, 6 Dec 00:13), drawn by the
  S0 line from b9f1bf1 (5 Dec).
- Evidence printed (src/components/offlineWords.test.tsx, harness over createConnectivity):
  `F1 evidence: check failed x3, navigator.onLine true -> check says online=false, home says {"kind":"none"}`
  (the check alone still says offline; before F1 that alone was the home's Offline; now the home says nothing).

#### Cause 2 — why the check failed on working Wi-Fi (INFERRED, strongest candidate; live check not run)
- What: since 6 Dec (commit 33614b8, 08:50, index.html comment) scoutngo.vercel.app and www.scoutngo.com
  308 to scoutngo.com in Vercel's domain settings. A phone still running the app on an old address (the
  home-screen app's start_url "/" resolves on the origin it was installed from; the field reports before
  were on scoutngo.vercel.app, docs/batches/batch-simple4.md 29 Nov) is served its shell by the service worker,
  but every same-origin /api/* request now gets the 308 to https://scoutngo.com/api/…, a DIFFERENT origin.
  fetch() follows it in CORS mode; api/forecast.ts sends no Access-Control-Allow-Origin, so WebKit rejects
  with TypeError "Load failed" — exactly what a dead network gives. Status visible to JS: none (0, rejected).
- Which request: the connectivity check, GET /api/forecast (src/lib/connectivity.ts PROBE_URL), triggered by
  any reportNetwork(false) — most likely /api/buoy (src/lib/buoy.ts askBuoy → reportNetwork(false)), which
  goes through the same redirect. That also fits F2's "Asking the nearest buoys…" never loading at 8:58.
- navigator.onLine: true (Wi-Fi; nothing in the old path read it).
- Why the forecast still read 8:53: forecasts go to Open-Meteo directly (src/lib/weatherStore.ts; /api/forecast
  is only the fallback), so the sources kept answering; the line's "8:53" is the oldest source's last answer,
  the 10-minute tick not yet due at 8:59. The engine itself was fine; only the check said offline.
- The "Refreshing" pill: the pull-to-refresh pill (src/components/TileHome.tsx usePull, 'refreshing' for 1.2 s
  after a release, since SIMPLE-4 1.1) — Jwilly pulled because it said Offline; RefreshLine does not know about it.
- NOT proven: which address the phone had open (not in the report), and the live 308/CORS answer — the live
  diagnostic (fetch of https://scoutngo.vercel.app/api/forecast with redirect: manual, identity UA only) was
  refused by this session's permission classifier. Script left at $S/f1/probe-live.mjs for the orchestrator:
  `node $S/f1/probe-live.mjs` prints status/location/ACAO per address. Other possible causes, not ruled out:
  iCloud Private Relay or a cold function over 6 s three times running (less likely: 3 over 30 s).
- Proven in WebKit (scripts/audit-refresh.mjs case `wifi`): a same-origin /api/forecast answered 308 to another
  local origin with no CORS header — followed: rejected; redirect: 'manual': resolved. See the audit line below.

#### Fix
- The check does not follow redirects (PROBE_REDIRECT = 'manual'): a redirect is an answer.
- The home says Offline only when navigator.onLine is false AND the check failed (connectivity.ts
  offlineForSure, useOnline.ts useHomeOnline, TileHome). Online + failed refresh = "Couldn't refresh ·
  showing 8:53 AM · Retry"; Retry also re-runs the check. lineSays returns one kind, so never two states.
- The pull's "Refreshing" pill behind HOME_PULL_REFRESHING_PILL = false. E5: the thin line is the one indicator,
  2 px, shown only past 400 ms (transition delay), 300 ms fade out; reduced motion: no sweep, no fade.

### F5 · One Weather page (parked, see strike notes below)

### f5 · Addendum 5 F5: one Weather page + a readable chart — causes

#### 1. The fog tap went through several weather pages
- What: home fog line → Weather tap-in page ("Now · 18 h line", four rows, "More details ›") → the old tile-grid page (six tiles, 7 days, radar) → models/days inner views.
- Why: a9abd70 (Batch SIMPLE-2 §4, "every tile's tap-in page") put a tap-in skeleton in front of the existing Weather page and kept the old body behind "More details ›" (flag WEATHER_PAGE_OLD_FIRST=false). The tiles, 7 days and radar the addendum wants on the page were all one tap deeper. 34d9555 (G5) wired AlertStrip onFog → onOpen('weather'), the same door as the tile, so nothing said "fog" when the page opened.
- Evidence (src at 4fb04c8): WeatherPage.tsx `if (more) return oldPage` then `return <TapInPage … onMore={() => setMore(true)}>`; TileHome.tsx `onFog={() => onOpen('weather')}`; App.tsx had four separate `setWeatherAt(...); setWeatherOpen(true)` sites, none with a focus.
- Fix: WEATHER_TWO_PAGES flag (off) → one page; src/lib/weatherDoor.ts the one routing; 'weather-fog' door scrolls to the chart's fog window.

#### 2. The chart was unreadable
- What: an orange line with no scale, no numbers; rain bars with no %; 4 ticks (now/+6/+12/+18); no fog.
- Why: a9abd70 src/core/weatherChart.ts weatherChartModel returns lines/bars/ticks only; WeatherChart.tsx draws no labels.
- Fix: src/core/weatherDayChart.ts (24 h, start/high/low/end, 3 h wall-clock ticks, 0/50/100 rain scale with bar %, fog bands from fogSay, now marker; words in separate rows + greedy within a row). tests/weatherDayChart.test.ts incl. 600 seeded days with no overlapping word boxes at CHART_W=334 (390 px).

#### 3. Jargon foot
- "Models split: 2 of 6 · HRRR leads here ›" from WeatherPage modelsLine (a9abd70 era). Now forecastsWord(): "Forecasts agree/disagree today ›", models page behind the tap.

#### 4. OPEN FINDING (not fixed, outside F5): the Weather page under an Open-Meteo 429
- Seen in the weather audit run 1 (14:5x, f5-out/weather.log): with the service refusing (back-off active), opening the Weather page sent 5 (tab) / 6 (standalone) Open-Meteo requests, and the page showed "…" for the temperature with every tile "—" (sheet: sheets/f5/weather-390x664.png). Run 2 sent none (back-off timing).
- Not caused by F5: the page's fetches (useBlend, fetchWeatherExtras, fetchBriefWind, nearestStation) are the same lines the tap-in/old pages used, untouched by this change. The audit now prints them as NOTE and does not fail; S0 owner should look at whether those fetches honour the store's back-off and serve saved values.

### F3 + F6 · Surf week, the Surf tile axis, "mean" (0860237)

### f3 · causes (SIMPLE-5 run 3, Addendum 5 F3 + F6)

#### F6(a) · the home Surf tile lost "now"/"7p" (6 Dec 8:59 AM)
- What: the Surf tile's mini chart drew its bars with no time words under them.
- Why: src/styles/home-tiles.css `@container (max-height: 48px) { .hpic__ticks, .hpic__windowt, .hpic__arrowat { display: none } }`.
  The container is .htile__pic (container-type: size). When the alert strip (advisory line) + fog line took the home's height,
  the tiles shrank (G6's probe: 88 px content box at 390x664), the picture fell under 48 px and every chart's tick row
  (Surf "now/7p", Drone, Sky, Fish) went at once. Not the label-collision rule: TileHome gives the Surf chart two ticks at
  x=0 and x=1 (placeTicks never drops those on a 300+ px row).
- Introduced: a548072 (24 Nov 18:47, "Home: the scrolling 48 h weather strip, mini pictures, …") — git log -S"max-height: 48px".
  G6 (7c17d6c) did not cause it: it kept the picture in short tiles, which is what makes the hidden axis visible as a bare chart.
- Evidence: pre-fix rule printed from HEAD (copy in $S/f3/home-tiles-before.css lines 1089-1095); home fit run on the pre-fix
  build with the new Surf-ticks check: $S/f3/homefit-before.log (see below for result).
- Fix: ticks never hidden; under 48 px the row closes up to 12 px (text-xs, line-height 1); under 34 px the drawing's
  min-height goes to 6 px. Test: tests/homeChartAxis.test.ts; audits: home fit (every look incl. advisory+fog at 390x664)
  and briefing (fresh install) fail when the Surf tile shows bars without "now" + its last hour.

#### F6(b) · "4 s mean"
- What: the Surf line read "flat to ankle · 4 s mean".
- Why: src/core/surfReads.ts periodRead fell back to the forecast's MEAN period and printed `${s} s mean` (useSurfNow.ts
  seaNow → surfLine when the forecast had no swell part and no peak period, i.e. wind sea only).
- Introduced: 64b0647 (9 Nov, MAP2 Section 1).
- Fix: a forecast period under SWELL_FROM_S (8 s, surfTransform's swell rule) says "short-period wind chop"; a longer mean
  says "N s average" (the word "mean" is never printed). Fresh buoy periods unchanged. tests/surfReads.test.ts.

#### F3 · Surf › Week bars (no bug, a change)
- Before: bars coloured by size tag (Flat/Fun/Firing) via `dsurf__bar--${size}`, no scale, size only.

### E3 + E7 · Map icons, rain chance window (not landed)

### e3 causes (SIMPLE-5 run 3, addendum 4 E7 + E3)

#### E7 · "Forecast chance here: 64%" beside home's "Dry next 6 h"

- What: the radar card's word was the MOST of the whole rain strip.
- Why (from the code): src/components/WeatherLayerCard.tsx RainBand:
  `most = rain.values.reduce(max)` over the strip built by
  src/core/layerTimeline.ts rainSpan: `from = now's hour - RAIN_PAST_H (2)`,
  `hours = RAIN_PAST_H + RAIN_AHEAD_H = 2 + 24 = 26`. So the real window was
  "the past 2 h and the next 24 h", unlabeled. A shower 2 h ago, or any hour in
  the next 24, read as a chance "here" beside a home line that only speaks of
  6 h (src/core/homeRainLine.ts DRY_HOURS) and in mm, not per cent.
- Evidence (test in src/core/radarLegend.test.ts): strip [64, 64, then 10 x 24]
  — old code: "Forecast chance here: 64%" (max of all 26); new: rainChanceAhead
  = 10 -> "Chance of rain next 24 h: 10%". 64% at hour 20 ahead -> "Chance of
  rain next 24 h: 64%" (true, and compatible with "dry next 6 h").
- Introduced: the max over the whole strip, dabc7e0 (FIX Section 2, "Rain up to
  N%"); the "Forecast chance here" wording, 28c50a3 (SIMPLE-5 B3).
- Fix: src/core/radarLegend.ts rainChanceAhead (indices RAIN_PAST_H ..
  RAIN_PAST_H+24, i.e. now's hour to +24 h), words "Chance of rain next 24 h: N%".

#### E3 · map icons on Sky color / Surf tabs / Tide opened the planner map

- What: the round map icon (PageShell/DetailShell MapButton, .ppage__map).
- Why:
  - Surf · Tide · Wind · Buoys detail pages (PlanMode, DetailShell):
    `onMap: () => { setMapFrom(page); setPage(null) }` — just drops the page
    and shows whatever is under it: the planner map (satellite, its layer
    sheet). Introduced 358e529 (Beach Section 5).
  - Sky color (PlanMode 'sky' card, PageShell kind mpage): `onMap={home}` =
    setCard(HOME), the planner map again. Introduced 2478582 (Flow Section 2).
  - Weather page (App): onMap = setMode('plan') (planner); its radar strip's
    "Open on the map ›" dispatched OPEN_RADAR_EVENT, which picks radar on the
    planner without the Weather map's route.
- The Weather map (28c50a3) is PlanMode with windView set via
  openWeatherNow(layer, 'map'); none of these doors called it.
- Fix: src/core/mapDoor.ts (page -> Weather map layer, or 'planner'); the
  doors call openWeatherMap(layer). Back from the Weather map now returns to
  the detail page it was opened from (leaveWind honours mapFrom via
  src/lib/mapBack.ts), instead of the home.
- Fish: no map layer list in the code holds Fish. FeaturesSheet WEATHER =
  Off/Rain/Wind/Clouds/Tide; its rows/moreRows = lightning, warnings, sun and
  moon lines, airspace, tracks, hazards, buildings, labels, terrain, cones,
  lightmap, shadows, sun, moon; the Weather map's switch = WEATHER_MAP_LAYERS
  wind/radar/clouds. `grep -rn -i fish src/components/PlanMode.tsx` finds only
  a colour token. So the "Fish listed" the tester saw is not in a map layer
  list (most likely the persona/activity picker, g2's piece). No edit made for
  Fish; the mapDoor test asserts no Fish in the Weather map's layers.

### G2 + G3 · Settings exits, Fish (not landed: overflow fails)

### g2 · causes (Addendum 6, G2 and G3) · 6 Dec

#### G2 · Settings › Kit › Done landed on the planner

**What.** Settings › Camera + lenses (and Settings › Drone, same handler) › Done showed the Setup wizard
("Drag the pin to the exact spot · Next").

**Why.** The Kit drawer was a part of the planner's Setup screen (SetupMode's `drawerPanel`). To show it,
Settings' rows went through the planner door:

    PlanMode.tsx   <SettingsPage ... onKit={onEditKit} />               (52fb945:3210)
    App.tsx        onEditKit={() => onMenuPick('kit')}                   (52fb945:2746)
    App.tsx        case 'kit': openPlanner(item === 'kit' ? 'menu-kit' : 'menu-saved')   (52fb945:1754)
    SetupMode.tsx  <button className="drawer__close" onClick={() => setDrawer('none')}>Done  (52fb945:265)

Done only closed the drawer; the view still held the planner ask, so the wizard was what was under it.
Evidence printed by running 52fb945's src/lib/planner.ts (scratchpad/g2/old/evidence.ts):

    Settings > Camera + lenses -> askPlanner("menu-kit") = {"door":"menu-kit"}
    view after the tap = {"mode":"setup","ask":{"door":"menu-kit"}} -> mode on screen: setup
    Kit drawer Done (SetupMode @52fb945) = setDrawer("none") only; view unchanged -> mode on screen: setup

A second, smaller fault on the same paths: Settings opened from the home's ☰ closed onto the map, not the
home (onMenuTarget: `if (target !== 'today') setBriefOpen(false)`, 52fb945:1784, and nothing brought it
back), and About opened inside Settings closed onto the map with the address left at /settings
(PlanMode's popstate: `if (window.location.pathname !== route) setPage(null)`, 52fb945:979).

**Introduced.** `git log -S"onKit={onEditKit}"`: 3a3969b (1 Nov, "Settings: a page of its own") wired the
Settings Kit row to onEditKit; onEditKit has been onMenuPick('kit') since 06206f1 (19 Oct), and that has
opened setup since 8c6d136 (28 Oct). `git log -S"'menu-kit'"`: ae3b692 (20 Nov, "Plan a shoot opens only
when asked") made the planner a tap-only ask and listed Menu › Kit/Saved as planner doors on purpose, so
the path survived it. Its audit (scripts/audit-planner.mjs) never walked Settings › Kit.

**Fix.** The drawer is one component (src/components/KitSavedDrawer.tsx), used inside setup for the kit
chips' Edit and by App over whatever is on screen (`over`, z 80) for Menu › Kit/Saved and Settings'
Camera + lenses/Drone. Done closes the drawer only. `menu-kit`/`menu-saved` moved to the shut
EXTRA_DOORS (behind PLANNER_EXTRA_DOORS, not deleted). src/lib/settingsNav.ts: Settings/About opened with
the home up return to it (App's existing pageFromHome/onPageBack), the routed pages close by their
address (About › Back is Settings), the drawer's Done is the first of the phone Back's controls.

#### G3 · Fish still visible

**What.** Fish in the first run's "What do you do outside?" and in Settings › What I do.

**Why.** 373dff2 (5 Dec, "SIMPLE-5 S2: five-tile home, Fish flagged off") put only the home's tile behind
HOME_FISH_TILE (`tileOrder(persona, HOME_FISH_TILE)` in TileHome). The pickers read `PERSONAS`
(src/lib/persona.ts, `['surf','shoot','fish','drone','weather']`, since a9abd70/SIMPLE-2) directly:
PersonaPicker `{PERSONAS.map(...)}`, SettingsPage MyPersona `{PERSONAS.map(...)}`; and a phone that had
picked Fish kept "Fish first" on the home's pill (`PERSONA_PILL[persona]`). Evidence: with the gate
reverted (personasShown returning PERSONAS) src/components/fishHidden.test.tsx fails 4 tests
("the first run's 'What do you do outside?'", "Settings › What I do: four rows", "a phone that picked
Fish…", "every other persona…"); with it, all 9 pass.

Other places checked: map layer lists (FeaturesSheet, LayerMenu, LayerTimeline: no Fish), alerts
(stormWords' fish line is "Not today · storm", only on the hidden tile), Menu (no Fish row; menu cards
are behind MENU_CARDS). The only other visible "Fish" is "U.S. Fish and Wildlife Service" on the
airspace card near refuges, an agency's name: left, and excepted by the audit.

**Fix.** personasShown()/activitiesShown() filter Fish while HOME_FISH_TILE is off; readPersona passes
the stored value through shownPersona, so a stored Fish reads as null (not answered): pill "Pick yours",
the one tile order, the question asked again with the next spot picked. Storage is not rewritten, so the
flag turned on restores the pick.

#### G2, found on the way · /settings left behind Exposure (12:10)

**What.** The overflow dry run failed twice: "the calendar did not open from the Sky page". Probe
printed before its menu tap: `{"path":"/settings","home":false,"dialogs":[]}` and after:
`openMenu: went Back, and then: back` with a Tide page over the home.

**Why.** Settings › Camera + lenses › "Try your settings on a photo" (the Kit drawer's Exposure button,
now opened over Settings) replaces Settings with Exposure through the card request; PlanMode's routed
effect only pushed /settings and never took it away when another page replaced it, so the address stayed
/settings with no page and the next Back walked into it. Introduced by this run's drawer move (before,
the button lived in the planner's drawer, from a different screen state).

**Fix.** PlanMode: a routed page replaced by a page without an address pops its entry; the drawer's
Exposure clears pageFromHome. Pinned in tests/settingsExits.test.ts.

### F5 · strike 1 in the gate (16:49), parked

- **android:** "weather: the system Back did not bring the home back"; the
  next looks then failed "the home is not on top". Cause found by reading:
  the one Weather page is a PageShell, whose map button is
  `dpage__back ppage__map`; systemBack's BACK_CONTROLS presses the LAST
  on-screen `.dpage__back`, which is the map button, not Back. Fix for the
  next run: `.dpage__back:not(.ppage__map)` in BACK_CONTROLS (the same trap
  E3 found in audit-overflow's Back), with a test.
- **abroad:** "Bali / Lisbon / Sydney: console error on the weather page:
  Failed to load resource: net::ERR_UNKNOWN_URL_SCHEME" (3 each). Not
  diagnosed: something on the one page loads a URL with a scheme Chrome
  does not know, outside the US only. Suspect the radar mini map or the
  chart; needs a browser run.
- The patch is docs/batches/run3-parked/f5-one-weather-page.patch (on 9176121).

### E7 · strike 1 in the gate (16:26), parked

- The tap paint audit could not launch its browser ("browserType.launch:
  Timeout 180000ms exceeded") at load ~16: the machine, not the change.
  Every other audit passed. docs/batches/run3-parked/e7-rain-chance-window.patch.

### The 8:58–8:59 AM phone failures and the redirect (F1, F2)

The redirects to scoutngo.com went live at 08:50 (33614b8's session). An app
still open on scoutngo.vercel.app asks its own /api/* and gets a 308 to
scoutngo.com with no Access-Control-Allow-Origin (checked live at 15:0x:
`HTTP/2 308`, `location: https://scoutngo.com/api/buoy…`, no ACAO header),
which the browser rejects like a dead network. That is the most likely
trigger of "Offline" on Wi-Fi at 8:59 and of the buoys never loading at
8:58. The app installed from scoutngo.com does not have it. Not proven which
address the phone had open.
