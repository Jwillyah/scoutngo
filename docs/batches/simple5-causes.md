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
