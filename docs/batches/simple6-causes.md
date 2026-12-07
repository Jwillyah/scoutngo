# SIMPLE-6 · causes (run 4, 6 Dec 17:20 – 01:20)

Each piece's agent wrote its cause with the evidence (scratch notes condensed here). Headings name the commit on main, or say not landed.

### Section 0 · the map button has its own class (79c6e31)

- **What:** the phone's system Back pressed the round map button instead of Back (F5's android audit, 6 Dec), and audits that click the last `.dpage__back` did the same (E3 and G2+G3 on the overflow audit).
- **Why:** the map button (PageShell MapButton, also on the detail pages) was `dpage__back ppage__map`; src/lib/systemBack.ts presses the LAST on-screen control matching BACK_CONTROLS, which was the map button.
- **Evidence:** src/components/mapButtonNotBack.test.tsx fails on the old markup (2 of 2) and passes on the new.
- **Fix:** the button is `ppage__map` only; the round style is shared in app.css. G2+G3 and E3 then passed overflow on their first gate.

### Kit cleanup, one time (c44e2dd)

### k1 · one-time cleanup of the old default kit (SIMPLE-6)

#### What
Phones that opened any build from 3f9ef67 (25 Oct) to 4fb04c8^ still hold the
owner's old default kit (bodies, lenses, drone, style) in localStorage under
`scoutngo.kitProfile.v1`, its style text in the bag (`scoutngo.kit.v1`,
`styleNotes`, shown in Kit's style box) and a shelf (`scoutngo.shelved.v1`).
G1 (4fb04c8) emptied DEFAULT_KIT, but a default never replaces a stored kit.

#### Why it was stored on every device (introduced 3f9ef67, "the kit survives Safari")
`usePersistentState` writes only through its setter. On load, only the
kit-amendments effect in App.tsx calls the profile setter, and only when an
amendment changed something (`if (result.said.length === 0) return`). Every
amendment build's DEFAULT_KIT lacked two of the owner's lenses/bodies and still listed
the 75-300, so amendment 1 always changed a fresh kit. On first load, every
device wrote the profile, the shelf and the bag. The effect text is the same
at all 386 first-parent builds 3f9ef67..4fb04c8^
(scratchpad/k1/effect-history.mjs printed one block and "commits scanned 386").

#### Which stored shapes are possible (proved by a replay)
scratchpad/k1/simulate.mjs is a one-off and is NOT in the repo, because it
loads the personal kit from git history. It runs the historical DEFAULT_KIT,
reviveKitProfile, reviveShelved, reviveSelection, defaultSelection and
applyAmendments of every build whose kit code differs (3f9ef67 957dff5
e814f62 cc293de 6d3e2c1), the same way the effect called them. It covers every
case of a device loading any subset of those builds in order, starting from
empty storage, and also from a shelf that already holds the 75-300 (shelving
is not a kit edit). It also checks that App's setup of the three kit states is
the same at every build. Result: three possible stored profiles and one style
text. Output (verbatim, minus the App-setup line):

```
builds whose kit code differs: 3f9ef67 957dff5 e814f62 cc293de 6d3e2c1
3f9ef67 states 3
957dff5 states 4
e814f62 states 5
cc293de states 6
6d3e2c1 states 6

REACHABLE STORED PROFILES (sha256 of canonical JSON):
3c83dedac82793dea4ae412cd86d3a70e8eb2c74dab01b2af233a038545b881a {"bytes":2137,"canonBytes":2137,"applied":"[\"<an owner amendment id>\"]"}
e7f797507dde26778defd811772dff79f0b9d95dbeb27a5d7bdf69ae677ce5fb {"bytes":2147,"canonBytes":2147,"applied":"[\"<an owner amendment id>\",\"<an owner amendment id>.8\"]"}
1fce6f2bb17e25a837ad226530e49f6c5d6b447eb16adb2c5e3b8acb3cea95ec {"bytes":2280,"canonBytes":2280,"applied":"[\"<an owner amendment id>\",\"<an owner amendment id>.8\",\"<an owner amendment id>\",\"<an owner amendment id>\"]"}

STYLE NOTES (sha256 of the string):
87896ab6b846e425907a99c96361f4f130e2030ce031f899fc6d06628e718507 153 chars

constants == replayed profile hashes: true
style constants == replayed style hashes: true
device state 1: app hash 3c83dedac827… cleanup -> {"alreadyRan":false,"wiped":true,"selectionWiped":true} profile left: false bag left: false shelf left: false
   same kit, last lens removed -> wiped=false, kept byte for byte: true
device state 2: app hash e7f797507dde… cleanup -> {"alreadyRan":false,"wiped":true,"selectionWiped":true} profile left: false bag left: false shelf left: false
   same kit, last lens removed -> wiped=false, kept byte for byte: true
device state 3: app hash 1fce6f2bb17e… cleanup -> {"alreadyRan":false,"wiped":true,"selectionWiped":true} profile left: false bag left: false shelf left: false
   same kit, last lens removed -> wiped=false, kept byte for byte: true
device state 4: app hash 1fce6f2bb17e… cleanup -> {"alreadyRan":false,"wiped":true,"selectionWiped":true} profile left: false bag left: false shelf left: false
   same kit, last lens removed -> wiped=false, kept byte for byte: true
```

The three shapes: amendment 1 only (a device that opened a build of 25 Oct and
not again); amendments 1 and 2; all four (almost every device). The "constants
==" lines use this worktree's own src/lib/kitCleanup.ts (canonicalJson,
sha256Hex, the constants and cleanUpOldDefaultKit), run on each replayed
device state.

#### Canonicalisation
JSON.parse the stored text. Then sort object keys at every depth
(Array.prototype.sort default, UTF-16 order), keep arrays in stored order,
write no whitespace, and write primitives the way JSON.stringify does. Hash the
UTF-8 bytes with SHA-256 and write it as lowercase hex. The style text is
hashed as its stored string. Key order and whitespace never decide a match.
Any change to the content does: one lens out, a name, a field, an extra item,
or the order of a list.

### F5 · the radar strip scheme (F5 parked, second strike)

### f5b · SIMPLE-6 · F5 (one Weather page) strike 2: the abroad ERR_UNKNOWN_URL_SCHEME

#### 1. The radar strip's radar <img> used the map-only `rainw://` scheme
- What: on the one Weather page, abroad (Bali / Lisbon / Sydney), Chrome printed
  "Failed to load resource: net::ERR_UNKNOWN_URL_SCHEME" and the abroad audit failed.
- Why: src/components/RadarStrip.tsx draws its radar overlay as plain
  `<img src={radarTemplate(scanAt) with z/x/y}>`. e8c4a06 (1 Dec, "Radar: past frames
  and nowcast that play…", SIMPLE-4 2.2) changed src/lib/radarLayer.ts radarTemplate
  from `https://mesonet.agron.iastate.edu/...` to `rainw://mesonet.agron.iastate.edu/...`
  so MapLibre's painter (maplibregl.addProtocol(RAIN_PROTOCOL) in MapView / DroneAirspace)
  draws it. The browser does not know `rainw:`, so every radar tile in the strip failed
  to load. The strip has used radarTemplate since 1699ffd (3 Nov), when the template
  was still https. So the strip has drawn no radar since 1 Dec, on every venue (US
  included).
- Why F5 surfaced it: before F5 the strip was only on the old tile-grid page behind
  "More details ›", which the abroad audit never opened. F5 puts the strip on the one
  page every tile tap opens, and abroad is the audit that fails on console errors there.
- Evidence (printed):
  - The regression test run against the pre-fix RadarStrip (fixed file swapped out, then
    restored) failed with the exact addresses the strip hands the browser:
    `rainw://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/ridge::USCOMP-N0Q-202612061730/6/51/33.png`
    and `.../6/29/24.png` (4 of 4 venue cases failed: every <img src> not https).
  - Gate run 18:40-18:47 with the fix (and temporary `requestfailed` + console-location
    logging in scripts/audit-abroad.mjs): `ABROAD PROBLEMS: 0 (3 cities, 18 tiles, 18 pages)`,
    no failed request, no console error logged. Log: $S/f5b/full.log.
  - NOT obtained: a browser log of the pre-fix URL. Both pre-fix attempts aborted before
    looking: (1) the audit's stale-build guard (I had edited src after building);
    (2) my pre-fix rebuild failed tsc because the new test imports radarImageTemplate.
    The lock then took ~55 min to come back, so no third attempt before the time box.
  - Count check, not settled: by RadarStrip's own tile loop (358 x 52 px at z6) the
    strip has 3 tiles at Lisbon and Bali and 2 at the Sydney city centre; the strike
    note says "3 each". I cannot see the strike-1 log to tell whether Sydney's 3rd error
    came from somewhere else; the fixed run shows zero errors in all three cities.
- Fix: src/lib/radarLayer.ts `radarImageTemplate(at)` (the same composite, plain https,
  for an <img> outside MapLibre); RadarStrip uses it. The map keeps radarTemplate
  (rainw://) untouched. The https host already has a gate fixture (scripts/gate/fixtures.mjs,
  mesonet /cache/tile.py) and was the strip's host before e8c4a06: no new host.
- Test: src/components/radarStripScheme.test.tsx (Bali, Lisbon, Sydney, Virginia Beach:
  every <img src> in the strip is https and the radar <img> is there; the picture
  template equals the map's with the scheme swapped back).

#### 2. android (strike 1) — not mine
Fixed on origin/main by 79c6e31 (the map button has its own class `ppage__map`).
Worktree fast-forwarded onto 79c6e31 with the F5 patch on top (no overlap with the
patch's files). Gate run: `ANDROID PROBLEMS: 0 (20 steps passed)`.

### H13 · Sky page contradictions (5b89b1a)

### H13 · Sky page contradicts itself (6 Dec 4:57 PM, near Norfolk; sunset 4:47 PM)

Fixture: fixtures/truth/2026-12-06-norfolk-sunset.json. Test: tests/skyPage1206.test.ts (16 tests; 6 failed on the old code, printed below).

#### H13.1 "Color unlikely" over "The mid deck and the high cloud are lit from under through a gap toward the sun."

**What.** Two sources for one fact (failure-modes A). The headline is `colorHeadline(read.call)`, the ONE call after src/core/skyCall.ts applies the satellite, the stations, the doubt, the fog and the hold (useSkyCalls). The why line under it was `scene.sentence`, and the scene's layers were built in SkyPage.tsx from `verdict.sky.layers[].fires` (the models' MEAN sky, raw) and the gap from `leadLayer(verdict).gap`. Nothing tied the two: any path that makes the call Skip while the mean sky lights a layer gives the 4:57 page.

Two such paths, both reproduced from that evening's inputs:
- the satellite's line toward the sun deep cloud (briefing.ts rawCall: `sat.blocked` → Skip "The satellite sees deep cloud …"), which fits the truth log (4:50-5:00 the mid deck closed the gap) and "Possible all afternoon → Unlikely at 4:57" (the satellite read is only taken in the nowcast window);
- a verdict of 'unlikely' (only 1 of 5 models fire) while the mean sky fires (fireOutlook.ts fireVerdict says exactly that in its line, "only 1 of 5 models see lit mid deck", and SkyPage drew the mean sky lit anyway).
Nothing was recorded that evening, so which path it was cannot be said; the fix covers both (and the hold, the doubt and the fog) because the scene now reads the call itself.

**Evidence (old code, tests/skyPage1206.test.ts run before the fix):**
```
× the picture under a Skip never lights a layer and never says lit
  Received: "The mid deck and the high cloud are lit from under through a gap toward the sun."   (call: 'Skip')
× the why line is the call's own reason: the satellite's deep cloud toward the sun
  Expected: "The satellite sees deep cloud 100% of the way to the sun, 100-400 km."
  Received: "The mid deck and the high cloud are lit from under through a gap toward the sun."
× the other way to the same page: a verdict of unlikely (1 of 5) under a mean sky that lights
  Expected: "Only 1 of 5 models see lit mid deck."
  Received: "The mid deck and the high cloud are lit from under through a gap toward the sun."
× every call …: a why that says lit is never under the bottom step
  16:20:00 Skip The mid deck and the high cloud are lit from under through a gap toward the sun.
```
The old sentence is word for word the one on Jwilly's 4:57 screen.

**Introduced:** 9fca5b3 ("Sky: the sky scene at sunrise and sunset …", SIMPLE-3 3.2): sceneLayers `lit: l.fires` from the verdict; the scene took the call only for its tone.

**Fix.** src/core/skyScene.ts: a layer is drawn lit, and the gap drawn, only under a call that stands (Go/Maybe). Under a Skip that refused a lit mean sky, the sentence is the call's own reason (`why`, plainReason(read.why)). src/core/skyFace.ts eventFace builds the scene's inputs and the one why line from the call (moved out of SkyPage.tsx so a test can hold the real path). Not about step names: H12 can rename Skip/Maybe/Go; the rule is "lit only under a call above the bottom step".

#### H13.2 "pink ENE behind you" in the Sunset headline's subline

**What.** SkyPage put `pink ${compass(az+180)} behind you` in the hero sub whenever `verdict.afterglow.sky.fires || verdict.afterglow.sky.belt`: the MEAN sky's afterglow read, not the verdict's own rule for it (`afterglow.counts`: 2 of the 5 named models, or best match), and regardless of the call (a Skip from the satellite still said pink). The Belt of Venus alone ("there most clear evenings") also made "pink".

**Introduced:** a9abd70 (the `pink` value, as a second "look"); 80ea5de (SIMPLE-5 A2, reworded to "pink X behind you", kept in the subline).

**Fix.** eventFace().behind: only when `afterglow.counts` and the call is Possible/Likely; the words are fireOutlook.ts afterglowWords ("Pink on the clouds to the ENE (behind you), 4:50 PM–5:03 PM"). Shown as its own labelled line ("Behind you …", `data-opposite-sky`) under the why, never in the subline.

**Not touched (same shape, outside the Sky page):** src/core/colorNow.ts colorNowLine still says "· pink ENE (behind you)" on the home's "Color from" line for any Go/Maybe before the colour, with no afterglow evidence (CallRead carries none). tests/skyCall1114.test.ts and skyMiss1204.test.ts hold that wording. Worth an item.

#### H13.3 Now: "Overcast" over "Scattered 7,500 ft · KNTU 62 min"

**What.** Both words came from ONE report, KNTU 2056Z (3:56 PM) `SCT075 BKN200 OVC250` (fetched from aviationweather.gov at 5:45 PM, ScoutNGo identification only): the hero took `stationWord` (the worst group, OVC250 → "Overcast"), the row `deckOf` (the deck under 20,000 ft → "Scattered 7,500 ft"). The report was 62 min old and the page's station limit is STATION_FRESH_MS = 75 min, so it drove Now. The A1 rule (and src/core/deckMotion.ts FAST_DECK_FRESH_MS) is 45 min. KNTU's 4:56 PM report (`SCT038 BKN048 BKN200 OVC250`) shows the low deck had moved in.

**Evidence:** tests/skyPage1206.test.ts "the evidence": stationWord → 'Overcast', deckOf → SCT 7500, age 62 min at 4:57:40 PM.

**Introduced:** a9abd70 (Now's hero word from any report the page counts fresh, 75 min).

**Fix.** src/core/skyFace.ts nowSky: a report ≤ NOW_STATION_MS (= FAST_DECK_FRESH_MS, 45 min) is Now's; else the satellite frame kept for the current event (frame within 45 min of now and of the event it was carried to): "Cloud overhead" / "Some cloud overhead" / "No mid or high cloud" from its cold share over you; else the forecast's word. The eyebrow says which ("Looking like · now · satellite" / "· forecast"). The Clouds row keeps the report, detail "KNTU · 62 min old" past 45 min ("KNTU · 19 min" under it, unchanged, so audit-sky/audit-skyfire regexes hold). Now's rare-light read, "Color now" and the afterglow-now line use the same ≤45 min report.

#### H13.4 Rare light "None now" at 4:55 PM while an orange streak / iridescence was overhead — MISS, logged, no code

- Truth: ~4:55 PM a small orange streak overhead, iridescent-looking, under a mid deck that had mostly closed the WSW gap; earlier (~4:00 PM) faint iridescent patches in high cirrocumulus (truth log, photos 4244-4246).
- What the app had: Now's rare light is src/core/skyNow.ts `worth` (rays, iridescence, halo) from a station report and the models' high layer, with the sun UP (iridescence: thin high 30-70% "with the sun up"). At 4:55 the sun was below the horizon (sunset 4:47-4:48), so iridescence could not fire by rule; the high layer was 100% (clouds map 4:23), over the 30-70% band anyway; and the report was 62 min old.
- Why it is a miss for H9/H10 and not a bug in H13: after sunset the colour on a cloud overhead is the afterglow lighting the deck from under (the call's domain), not a rare-light kind. The rare-light row has no "after-sunset lit streak" kind and no evidence source for one except a call that stands plus a gap. Suggest for H9/H10 tuning: (1) Now's rare light should not say "None now" inside the colour window of a standing call; say the window instead ("Color window now" or nothing); (2) iridescence's thin-high band (30-70%) misses thin cirrocumulus patches under a 100% model high layer — the model's 100% is a column fraction, not optical depth; consider the satellite's cold share and the sun 0-20° up; (3) "None now" is a claim; with a 62-min report and the sun down, "—" with why is more honest.

### H7 · speed, first part (2d67d6b)

### h7 causes (H7 "As fast as Apple Weather"), 6 Dec

Evidence: measurements/2026-12-06-home-speed.md (scripts/measure-home-speed.mjs; slow 4G 562.5 ms / 1474.56 kbit/s, CPU 4x, gate fixtures, gzip on).

#### 1. Every page's code was fetched 3 s after the app opened, while the home's own data was still coming
- What: App.tsx `preloadPages()` ran on a fixed 3 s timer (PRELOAD_AFTER_MS). On slow 4G the app's JS lands ~5 s in, so the timer fired while the home's forecast/tides/buoys were in flight: Landing, NearYou, ActivityPicker, Home (old), Menu, FishPage, TapIn, FieldReportCard, SpotPicker, PlanMode (149 KB gzip), FieldMode, NowScreen, SetupMode, Privacy, Credits, Viewfinder, DaySheet, Weather, Sky, SunMoonNight, BestSky, DronePage, then maplibre ("tokens" chunk, 257 KB gzip) — all on the same line as the home's requests (request log, cold run 1, "before").
- Why: 3 s was chosen (DRONE 6.1) on a fast connection where the app is up in < 1 s.
- Introduced: cb48a8f "DRONE Section 6: CORE's leftovers" (git log -S PRELOAD_AFTER_MS).
- Fix: when the app opens on the home, the preload waits for every tile drawn + an idle moment (src/lib/homeSpeed.ts afterHomeDrawn, cap 20 s); when it opens elsewhere, the old 3 s.

#### 2. The home's drone tile downloaded ~2.6 MB gzip of FAA/park/refuge data on every cold open
- What: useAirspaceRead (TileHome's drone tile, SIMPLE-5 Section 3) imports airspaceAtPoint → data/airspace.ts (587 KB gzip), data/restrictions.ts (739 KB), data/refuges.ts (1075 KB) and uasfm (176 KB). uasfm went out at 5.5 s, beside the 251 KB forecast the first number waits on; the other three at 11.2 s. On slow 4G that is ~14 s of the line.
- Why: the read is the Drone page's own whole-US baked data, reused for one point on the home.
- Introduced: 1d8bd94 "SIMPLE-5 S3: ... the blocker leads the Drone tile" (git log -S "useAirspaceRead(venue)").
- Fix (this run): `useAirspaceRead(venue, { afterHome: true })` from the home: asked once every tile is drawn and idle (cap 20 s). The tile said nothing about airspace until the read anyway (the drone part settles on the forecast). NOT fixed: the size. A point query (an /api function or tiled data) would cut it to a few KB; that is a feature, left for the orchestrator.

#### 3. (Measurement, not app) the first script read the warm open as 30.7 s
- Playwright's page.clock replaces performance.now / Event.timeStamp and keeps counting across navigations. The warm open's tiles were on screen in < 1 s (probe screenshots, $S/h7-probe-*.png). The script now shifts Date only (init script), performance is native.
- And the gate server sends JS uncompressed unless SCOUTNGO_GATE_GZIP=1, and the fixture proxy never compressed: the first runs timed bytes no phone downloads (cold first paint 7.2 s uncompressed vs 2.5 s gzipped). The script refuses an uncompressed server; with SCOUTNGO_GATE_GZIP=1 the proxy now gzips text fixtures > 1 KB (scripts/gate/server.mjs; audits unchanged, they run without the variable).

### H4 + H1 · picks, Just weather home (cab26bc)

### h4 · causes (SIMPLE-6 H4 "pick all that apply" + H1 "Just weather means just weather")

#### 1. "Just weather" showed the same five tiles as everyone (H1)
- What: picking "Just weather" gave Sky · Drone · Wind · Tide · Surf under the Weather tile, the same home as Surf/Shoot/Drone.
- Why: `tileOrder()` in src/core/homeTiles.ts returns `HOME_ORDER` for every persona while HOME_FISH_TILE is off; the persona only chose the pill and the moment rank. Evidence (origin/main 1892b39): `tileOrder(p, false)` for p in surf/shoot/drone/weather/null → `['sky','drone','wind','tide','surf']` each time; src/components/tileHome.test.tsx asserted exactly that ("the same for every persona").
- Introduced: 373dff2 (SIMPLE-5 S2: five-tile home, one order for every persona). Before it, a9abd70 (SIMPLE-2 Section 2) gave Just weather the Shoot order: still five/six tiles, never the Weather page.

#### 2. "What do you do outside?" took one answer, and "Not now" said nothing about what happens (H4)
- What: one tap picked one persona and closed; "Not now" closed and the question came back with the next spot.
- Why: the SIMPLE-2 picker (`PersonaPicker`, src/components/ActivityPicker.tsx) stores one value in `scoutngo.persona.v1`; Batch M's multi-pick was flagged off (ACTIVITY_MULTI) and its list only migrated to its first pick.
- Introduced: a9abd70 (SIMPLE-2 Section 2, "one tap").

#### 3. (found while building) pull-to-refresh would fire on a scroll back up
- Not a shipped bug (the home never scrolled before H1.1): with the Just-weather home a scroll, a drag down in the middle of it would have started a pull (usePull in src/components/TileHome.tsx reads only the finger, not the scroll). Guarded: a touch that starts in `.homep__body--weather` scrolled below its top is not a pull. No unit test reaches React touch handlers here (no DOM in vitest); NOT verified in a browser (WebKit cannot send touch drags, see audit-home-fit's strip note).

### H12 · 5-step sky scale

### H12 · Sky call: one 5-step scale, the same as the rating

Scale: 1 Flat · 2 A little · 3 Some color · 4 Good · 5 Fire (src/core/skyStep.ts). Built on H13 (applied
from $S/h13.patch; src/core/skyFace.ts is the Sky page's one why).

#### H12.0 What it replaces (not a bug: the feature)

"Possible" for hours said nothing. The call stays Go/Maybe/Skip inside (briefing.ts eventCall, skyCall.ts,
the hold, the doubt, the fog: unchanged); what is SAID is now the step, computed from the call and the
evidence the read carries:
- Skip -> 2 when anything computed sees some light: >= 1 named model lights a layer toward the sun
  (`agree`), or >= 1 sees the opposite sky's pink (`glowAgree`, new on CallRead), or the models' mean sky
  lights a layer (`meanLit`, new on CallRead). Else 1.
- Maybe -> 3. Go -> 5 when every named model lights it (agree === of, of >= 3) and the gap toward the sun
  was seen open (`gapAt`); else 4.
- The two new CallRead fields are set once, in briefing.ts rawCall's base, from the verdict; the doubt,
  fog and hold spread the read, so they carry through.
- Confidence line "could go 2–4": only when the models split (0 < agree < of, or the same for the
  opposite pink); one step either side, inside 1-5.

#### H12.1 The hit rate counted every Skip as "the forecast said colour" (bug)

**What.** src/lib/fireLog.ts trackRecord: `said = log.filter((e) => /likely|possible/.test(e.forecast))`.
"Color unlikely" contains "likely", so every logged Skip counted as the forecast saying colour, and the
log's "It fired N of M times the forecast said possible or likely" (Sky color › Log it; Weather pages'
"N/M Sky color calls right") counted Skips in M.

**Evidence:**
```
$ node -e "console.log(/likely|possible/.test('Color unlikely'))"
old trackRecord said-test on "Color unlikely": true
```
New test: tests/skyRating.test.ts 'an old "Color unlikely" is no longer counted as the forecast saying
colour' (said 0 for a lone "Color unlikely" entry; it was 1).

**Introduced:** 277cbde ("Sky fire: will the clouds light up, from six models along the sun's line").
src/lib/truthLog.ts hitRate had the guard (`&& !/unlikely/`); fireLog never did.

**Fix.** trackRecord reads the steps the stored words name (skyStep.ts stepsOfWords): said = Some color
or better. Also adds `near` (within one step).

#### H12.2 Nothing on the phone kept the call over time (why no strip existed)

**What.** src/lib/callHistory.ts `remember` (Batch J, Section 6: the last call and its last change per
event, on the phone) has had no caller since 48157f6 (8 Nov, Batch M carry-over: the Today screen that
called it was replaced). So no record of what the call said at 3 PM exists on any phone; a "how the call
moved" strip could only have been invented.

**Fix.** src/lib/skyCallSteps.ts keeps the step shown (after the hold) per spot and event: a mark on a
change or every 15 min while the call is worked out (useSkyCalls), localStorage only, dropped 36 h after
the event. Sky › Sunset (and Sunrise) draw "3p ●●●○○ · 4p ●●●○○ · now ●●○○○" from those marks only: an
hour with no mark is left out; no mark before now's hour, no strip (core/skyStep.ts callStrip, tests).
callHistory.ts itself is left as it is (dead, not deleted: hide, don't delete).

#### H12.3 The rating

Same five steps, already: the stored keys 'nothing' | 'little' | 'some' | 'good' | 'fired' sit 1:1 on
1-5 (RATING_STEP). **No stored data is rewritten**: only the labels moved (Nothing -> Flat, Some -> Some
color, Fired -> Fire). An entry from before ratings (outcome only) stays unrated: "fired" is Good or Fire
and "meh" A little or Some color, and which was not kept. The stored forecast beside a new rating is the
step itself ("Good · 4/5"); old entries' words read back as H12 maps them (Unlikely 1-2, Possible 3,
Likely 4), so the hit rate reads both. Test: tests/skyStep.test.ts "a log kept by an older build reads
back with its ratings as they were".

#### H12.4 Old words elsewhere, moved

- Every colorWords reader (home Sky tile, Sky page headline and Next row, Sky color page, Menu, the old
  Home, Sun/Moon/Night chip, skyCall's `word`, the fog's dropped call): the step word.
- skyMoment "Sunset color likely 4:48 PM · look WSW" -> "Sunset 4:48 PM · Good · look WSW"; go alert
  "Go now · color likely · ..." -> "Go now · Good · ...".
- colorNow windowWord: "color unlikely" under a call of Some color (the gap not seen) said two things;
  now "no gap seen toward the sun" (a fact). Confirmed gap: the call's step word.
- briefing why "Likely by the models, but ..." -> "The models see color, but ..." (shown by plainReason).
- Calendar: the day's colour mark "color possible / color unlikely" -> "Some color / Flat to a little".
- Best Sky (its own score bands, unchanged): pill words Likely/Possible/Little -> Good / Some color /
  Flat to a little.
- Sky color › Preview's models line: "Color possible" -> the step word for the models' read (never 5: no
  gap read there).
- Truth loop hit rate: by steps ("Some color or better", "Flat or A little").
- NOT moved (not the sky call): fog's "Fog likely/possible" (fogRisk), specialLight's word, drone/wind/
  swell "likely" words, fireOutlook's internal FireWord and verdict.line (internal; the why strips it).

### H8 · radar, no fake rain

### H8 · Radar: no fake rain — causes (agent h8, 6 Dec 2026, 20:07–)

Evidence files (throwaway probes, identity UA only): $S/h8/probe-goes-6dec.txt, probe-goes-latency.txt,
probe-iem-archive.txt, probe-rain-6dec.txt, probe-rain-live.txt; scripts $S/h8/probe-*.mjs.

#### 1. The blue/green "rain" over a dry Hampton Roads was the GOES infrared picture drawn UNDER the radar — not the satellite rain estimate

- What: with Radar on, MapView shows a second raster, `radar-sat` = NASA GIBS `GOES-East_ABI_Band13_Clean_Infrared`
  at the radar frame's time, at raster-opacity 0.45 (src/components/MapView.tsx, the radar effect). GIBS colours cold
  cloud tops green/blue/yellow — the radar's own light-rain colours.
- Evidence (probe-goes-6dec.txt): the z6 tile holding Virginia Beach (6/18/24) on 6 Dec, every frame 20:00–21:30Z
  (3:00–4:30 PM EST), is 75.7–86.6 % coloured pixels, top colours rgb(0,240,0), rgb(96,240,0), rgb(128,240,0),
  rgb(0,128,48) (green), with rgb(0,0,112) (blue) at 20:20Z. 20:30Z (the 3:30 frame): 84.0 % coloured. The truth log
  for that hour says high cirrus then a dark mid deck: cold tops over the whole area.
- Why only old frames looked rainy: GIBS lags. probe-goes-latency.txt, fetched 01:14:32Z: 00:50Z present, 01:00Z,
  01:10Z, 01:20Z → HTTP 404 (latency 15–25 min). At 4:20 PM the latest scan (4:10) and the nowcast (min(radar time,
  now) = 4:20) asked GIBS for frames it did not have yet → no picture → "clean"; 3:30 existed → green field. Matches
  "latest (4:10) and nowcast (4:30) were clean" exactly.
- Radar itself was dry: Iowa State's NEXRAD composite at 21:10Z and 21:20Z has 0 rain pixels (≥12 dBZ) within 100 mi
  of VB (probe-rain-6dec.txt, the "iem 0 (4 tiles)" rows; the "nowcast" word on those rows is the probe's mislabel:
  those times are no longer in LibreWXR's list, and LibreWXR no longer serves them — 0 tiles).
- Introduced: aa40db3 (3 Nov, "Batch K follow-ups: … radar over cloud") added the layer; G7 a80faf4 (6 Dec) removed the
  satellite from under Wind via satelliteDrawn() but left `radar-sat`; the weather-map audit's "only the selected
  layer draws" check exempts /^radar/ on Radar, so it never saw it.
- Not proven: that LibreWXR's own tile carried satellite (RRQPE) rain over Hampton Roads at 3:30. LibreWXR keeps two
  hours (the 20:30Z tiles now return nothing), its README says RRQPE fills only outside radar domains and MRMS falls
  back to IEM N0Q. The "satellite est." reading of the blotches was a guess from the legend; the pixels say infrared.

#### 2. "Opened on the 3:30 PM frame": the map's frame was chosen by whichever time was written last, and Iowa State's time came last and stale

- What: the map draws `nearestFrame(frames, radarAt)` (MapView). `radarAt` had three writers: pickWeather('radar')
  (clock − 10 min), then `radarValid()` (Iowa State's n0q_0.json `meta.valid`, async, overwriting), and the slider
  (RadarSlider's effect, `[at]` deps: it speaks only when its own frame changes). The slider starts on
  `newestIndex` ("radar, latest") and does not speak again when Iowa State's answer lands after it, so the map can sit
  on another frame while the slider says latest.
- Evidence that Iowa State's time was stale that afternoon (probe-iem-archive.txt): its archive has no composite for
  20:10Z–21:05Z (3:10–4:05 PM EST, all 404); 21:10Z was written at 21:07:30Z; 20:00Z/20:05Z were only backfilled the
  next day (00:48Z/00:55Z). So during the hour before 4:07 PM its "newest" was up to an hour old.
- Introduced: e8c4a06 (radar frames list, nearestFrame) on top of 1a22289 (`void radarValid().then(setRadarAt)`),
  kept by 28c50a3 (B3.7). G7's openingAt only stops a *restored* time; it does not cover this race.
- NOT reproduced: the exact −40 min. At 4:20 PM Iowa State was back (21:15Z made at 21:12:30Z), so a 4:20 open with
  the race would land on ~4:10. The opening time and Iowa State's answer at that minute are not archived. The fix
  removes the mechanism (no second service can choose the drawn frame) rather than a proven single path.

#### 3. Satellite estimate classed by a box round the whole US

- RADAR_COVER's "United States (MRMS)" box (−125…−66.5, 24…49.5) made every pixel in it "radar": no softening, no
  dots, far past any radar's reach (e.g. 400 km off VB). From Batch Map / Polish 2 (worldRain.ts). The app had no
  NEXRAD site list (only raobSites/asosStations); added src/data/nexradSites.ts from Iowa State's NEXRAD network
  geojson (160 sites; 156 kept: Kunsan, Camp Humphreys, Kadena, Guam left out — LibreWXR/MRMS do not merge them).

#### Verified (22:30)
- Dry run 1 (20:55, $S/h8/gate-run1.txt): overflow, wind, map layers, one surface, pages, weather = 0 problems; weather map
  failed: the new H8 look could not tap the Weather tile's rain line on 6 Dec (fixture forecast days end earlier), and one
  transient `m.getStyle().layers` read on "tab 390x844, map button, radar kept" (style mid-load; 3 other looks passed).
  Fixed: H8 look goes in by the Map button with Radar kept; READ tolerates a style with no layers yet.
- Dry run 2 (22:25, $S/sheets/h8/run2/weather-map.log): WEATHER MAP PROBLEMS: 0. H8 look: opened on 21:10Z
  "4:10 PM · radar, latest", tiles /v2/radar/1796591400/, chip "Rain radar · 4:10 PM" with Iowa State's time stuck at
  20:30Z; 18 frames, 0 radar px within 100 mi of the pier; estimate on: 14202 px past reach, 0 within 100 mi; key shown.
- Contact sheet: $S/sheets/h8/h8-radar.png.

### H11 · worldwide search

### h11 · H11 Search works worldwide — causes

#### 1. Every row outside the US was thrown away (the evidence: "El Zonte el salvador" → "Nothing found by that name.")
- What: the spot picker's geocoding (src/lib/spotSearchData.ts) dropped every Photon row whose countrycode was not US (photonRows) and asked Nominatim with countrycodes=us (askNominatim). The two gazetteers are global; the filter made the picker US-only.
- Introduced: afd9e99 "Section 2: search v2, the spot first, beaches next, businesses only when asked" (git log -S on both lines).
- Evidence (live, 6 Dec ~22:00, current code through tests/searchAddressRun.ts runPicker):
  ```
  El Zonte el salvador  (geocoderText "el zonte el salvador") status=ok
     200 https://nominatim.openstreetmap.org/search?format=json&limit=20&countrycodes=us&q=el+zonte+el+salvador  -> (empty)
     200 https://photon.komoot.io/api/?q=el+zonte+el+salvador&limit=20
        -> El Zonte[SV place=village] | Cerro El Zonte[SV natural=peak] | Rio el Zonte[SV waterway=river] | ...
     RESULTS: NONE
  Uluwatu -> Photon: Uluwatu[ID place=locality] ... ; RESULTS: NONE
  Raglan  -> RESULTS: Raglan (Nevada) town | Raglan Township (Iowa) | Ragland (Alabama) | Ragland (West Virginia)   (Photon's first row: Raglan[NZ place=town], dropped)
  Byron Bay -> RESULTS: Byron Bay (Sitka, Alaska) place   (Photon's first row: Byron Bay[AU place=town], dropped)
  ```
- Fix: a country typed at the end ("<place> <country>", table in src/core/worldPlace.ts) is a bias: Nominatim countrycodes=<iso>, Photon rows kept to it, the country's name sent with the words. No country/town/state typed: the US is asked first exactly as before (same URLs, so the US fixtures replay unchanged); when no US row is the name typed exactly as a real place (not a hamlet/locality/street/bay/business: minorRow), Photon's other-country rows are kept and Nominatim is asked once more without countrycodes.

#### 2. Accented letters were word breaks, and were cut out of what was sent ("Nazaré" went out as "nazar")
- What: parseQuery (src/core/spotSearch.ts), words() and placeQuery's norm split on [^a-z0-9], so "é" ended the word; the geocoders were asked "nazar".
- Introduced: afd9e99 (spotSearch parseQuery/words), 46163d7 (placeQuery norm, SIMPLE-5 S4).
- Evidence: `Nazaré (geocoderText "nazar")`; Photon q=nazar; RESULTS: Nazareth (Texas) | Nazareth (Pennsylvania) | Nazareth Speedway | Nazar Halal Food & Bakery.
- Fix: letters kept as typed (\p{L}) in what is sent; matching folds accents (fold() in src/core/worldPlace.ts, used by canonWord/words).

#### 3. A shop with "surf" in its name was grouped as a beach
- What: groupOf put any name matching /surf/ in the beach group. "Ericeira Surf & Skate" (four clothes shops across Portugal, shop=clothes) led "ericeira" as beaches, ahead of the town.
- Introduced: afd9e99.
- Evidence: after fix 1, live: `Ericeira -> RESULTS: Ericeira Surf & Skate (Lisboa) beach | (Braga) beach | (Cascais) beach | (Loulé) beach`.
- Fix: the /surf/ name rule does not apply to amenity/shop/tourism/craft/office/healthcare/club/building rows.

#### 4. A world place lost to a US hamlet or a bay of the same name, and Photon's neighbourhood beat Nominatim's municipality
- What: within a group the order was nearest (or nearest the US coast). "Raglan" put Raglan, Nevada (place=locality) first; "Tamarindo" put Photon's CR neighbourhood (dropped as a minor place) ahead of... and Nominatim's Tamarindo municipality was dropped as a 300 m duplicate of it.
- Fix: within a group, rows whose whole name is the words typed come first, the bigger place first (city, town/municipality, village, suburb, rest; placeRank), then nearest as before. In the world step Nominatim's rows go before Photon's so the canonical row survives the 300 m dedupe.

### H2 + H3 · first run Back, location straight home (parked, second strike)

### h2 · SIMPLE-6 H2 + H3 · causes

#### H2.1 No way back from the first run's "Where do you go?" to the landing page
- What: the first-run picker had no back control; system Back from it left the app (nothing in src/lib/systemBack.ts BACK_CONTROLS was on screen: `.spick__x` is only rendered when `onClose` is given).
- Why: App passes `onClose={centre === null ? undefined : ...}` — the first run was built as "no way out but a pick" (comment in SpotPicker: "the first run's has no way out but a pick").
- Introduced: 1839cbe "Open straight to Today: every launch, a first run with no setup" (`onClose={centre === null ? undefined`), kept by 38491e2 (the Escape/no-way-out comment). Landing → picker was later routed through the landing's Open (G6, SIMPLE-5).
- Evidence: `git log -S"onClose={centre === null ? undefined" -- src/App.tsx` → 1839cbe; the picker markup with `around={null}` and no `onClose` has no `<button>` in `.spick__head` (old spotPickerFirst test rendered it: no `spick__x`).
- Fix: `onBack` prop → `<button class="dpage__back spick__back" aria-label="Back">` (the detail pages' own round ‹; `.dpage__back` is already in BACK_CONTROLS, so the system Back presses it). App: `onBack = () => setLandingSeen(false)` only on the first run.

#### H2.2–2.4 Copy led with "beach"
- What: title "Where do you go?", placeholder "Search a beach, town or spot", empty state "No spots kept yet. Search a beach or town above, …".
- Introduced: placeholder in 2478582 (Flow Section 2); title/empty state 70c8ede (SIMPLE-5 G4).
- Fix: "Where do you go outside?", "Town, address, beach or park", "No spots yet. Search above, or use your location once to see what's near you." (straight apostrophe, as in the batch text).

#### H3.1 "Use my location once" showed a list step
- What: the tap set the picker's centre to the fix and listed the six nearest spots + "Right here"; one more decision before any answer.
- Introduced: 1839cbe ("Spots near {centre.label}" list after the location), G4 70c8ede (six nearest + live line).
- Fix: `askLocation` ends in `onPick(at, locatedName(at, named))` (the same call the old "Right here" row made) unless `PICKER_LOCATE_LIST` (new flag, off) — the list step is hidden, not deleted. The nearby list now leads the home's spot ⌄ (switcher mode, `around !== null`): Nearby → Your spots → search box + "Use my location once"; typing hides the two lists so answers sit under the box.

#### FOUND, NOT FIXED (not my files): the Wind tile loses its picture at the located point, 390x664
- What: briefing audit, short tab (WebKit 390x664), fresh install, geolocation 36.8441,-75.9752 → "Use my location once" → home at the rounded point 36.84,-75.98 (named "Virginia Beach Pier" from the bundled places). 10 s later: `sky 19 px · drone 19 px · wind 3 px · tide 19 px · surf 19 px` → PROBLEM "the wind tile drew no picture within 10 s of the pick". Reproduced twice ($S/h2-out/briefing.log, $S/h2-out2/briefing.log).
- Why: data is there; it is layout. At the rounded point the coast side is `cross-onshore` (src/core/coastFacing.ts, d < 80), so the Wind line reads "gusts 10 kt · cross-onshore", which wraps to two lines in a half-width tile at 390 px and the fixed-height tile leaves the arrows 3 px (screenshot $S/h2-out/briefing/home-drone-first-run.png). At the pier coordinate the old flow picked (first Nearby row) the side was "cross-shore" ("gusts 10 kt · cross-shore", one line), so the audit never met it.
- H3 exposes it; it does not cause it. Owner: whoever holds the Wind tile line (H6 / E1 "onshore at VB" words, src/core/homeTiles.ts + src/styles/home-tiles.css). Options: shorten the side word in the tile line (ux rule 4: shorten words before shrinking), or let the tile line clamp to one line.

#### Wind tile wrap: FIXED (coordinator asked, 21:17)
- Introduced: the joined line `[gustWords, side].join(' · ')` in src/components/TileHome.tsx (SIMPLE-5 Section 2.3, the side word on the Wind tile).
- Fix: src/core/homeDay.ts `windTileLine(gusts, side)`: side word first as its own piece; "· gusts N kt" after it as a piece marked `give`. TileHome renders the line with `.htile__line--give` (flex-wrap, nowrap pieces, max-height one line, overflow hidden): a piece that does not fit drops whole to a hidden second row. No ellipsis; the side word is never cut. No side → gusts alone, as before.
- Order change: "cross-onshore · gusts 10 kt" (was "gusts 10 kt · cross-onshore").
- Tests: tests/windTileLine.test.ts; briefing audit first run measures the Wind line at 390x664 (one row, side word drawn whole) next to the arrows >= 12 px check.

### H5 · pull-to-refresh (stopped mid-work, not landed)

### h5 · SIMPLE-6 H5 · Pull-to-refresh looks broken (6 Dec 4:17 PM)

#### Bug 1: the "Release to refresh" pill floated on the Weather tile's hour strip

**What.** While you pulled, a pill reading "Release to refresh" was drawn on top of the Weather tile's hour strip and covered its icons.

**Why.** The pill was positioned absolutely at `top: calc(env(safe-area-inset-top) + 8px)` and z-index 5, and it moved down by `translate(-50%, dy px)` with `dy = min(80, down * 0.6)`. The page itself never moved. So the pill travelled up to 88 px below the status bar, across a page that stayed still. On a 390-wide phone that is the header and the top of the first card, which is the Weather tile when there is no moment card.
Evidence from the code before the fix (origin/main 2d67d6b):
- src/styles/home-tiles.css `.homep__pull { position: absolute; top: calc(env(safe-area-inset-top, 0px) + 8px); left: 50%; z-index: 5; … }`
- src/components/TileHome.tsx usePull: `setDy(Math.max(0, Math.min(PULL_READY_PX, down * 0.6)))` with PULL_READY_PX 80, and the pill has `style={{ transform: translate(-50%, ${dy}px) }}`. No other element read dy.

**Introduced by.** 098741a "Home: every tile store refreshes on open, return, every 10 min and past 30 min" (30 Nov). That commit added `.homep__pull` with the same top and z-index. The later changes (SIMPLE-5 S0's ref fix, F1/E5's HOME_PULL_REFRESHING_PILL) kept the pill's position.

**Fix.** src/core/pullGesture.ts, a pure state machine plus the geometry. src/lib/usePullRefresh.ts is the hook around it, and src/components/PullIndicator.tsx draws the indicator. The page's children slide down by `--pull-y` (CSS in home-tiles.css). The sky ground, the thin top line and the indicator stay where they are. The indicator's box is the gap less 4 px at each end, and it clips, so it cannot reach content. The old pill and its words are kept behind HOME_PULL_WORDS (off).

#### Bug 2: the separate grey bar at the very top

**Not proven.** I have no screenshot and no phone, so the bar is not reproduced. Two candidates:
(a) A Safari tab's own pull/rubber-band, showing the document ground. If the 4:17 shot came from a tab, the app's pull and Safari's pull ran at once. That is H5.5's "fighting the browser".
(b) The 2 px `.homep__progress` line. It is white at 0.7 and only appears after 400 ms of a refresh, so it is unlikely while the finger is still down.
After this fix, a tab has no pull of the app's own (src/lib/displayMode.ts, HOME_PULL_IN_TAB off), so (a) cannot overlap the app's pull any more. Jwilly should look again on the phone, in the installed app and in a tab.

#### Checked, as H5.5 asked: a tab still refreshes on its own
src/lib/freshness.ts install() refreshes on open (keepFresh's first user runs it unless asked under OPEN_GAP_MS ago), on return (visibilitychange, pageshow, focus, online) and every REFRESH_EVERY_MS = 10 * 60_000 while the app is in front. All three are present on origin/main 2d67d6b.

### H6 · small (stopped mid-work, not landed)

### h6 · SIMPLE-6 H6 (causes)

#### H6.1 Drone tile empty with no drone in Kit
- What: with no drone in Kit the Drone tile's line is "N kt at 400 ft" with no limit and the bars have no limit line: nothing says where a limit comes from.
- Why: G1 (SIMPLE-5 addendum 6) emptied the shipped default kit; TileHome only appends " · limit N" when `drone?.maxWindMps != null` (src/components/TileHome.tsx dronePart). No single commit broke it: the empty-kit state never had words.
- Fix: the Drone tile gets a small button "Add your drone for a limit ›" (data-add="kit") when `drone === null`; it calls onOpen('kit'); App's tileOpenNow 'kit' → onMenuPick('kit') → G2's gear drawer (KitSavedDrawer).

#### H6.2 Wind tile word near Norfolk (E1)
- E1 (SIMPLE-5 addendum 4) was NOT done. The Wind tile reads `windSideWords(wind.fromDeg, brief.facing)`; `brief.facing` is coastFacing() at the spot itself (1.5 km circle, src/core/coastFacing.ts CIRCLE_M) → null inland → no word. No nearest-beach code exists.
- Evidence (node over src/data/coastCams.ts, the list the Surf tile's beach comes from, src/lib/surfBeach.ts nearestBeach): Norfolk 36.85,-76.29 → nearest "Virginia Beach, North End" 17.2 mi; Richmond 37.54,-77.44 → 92.3 mi. E1 as written (15 mi) gives Norfolk NO word: the spec's own test contradicts its threshold.
- What it would take: (a) a threshold decision (≥ 18 mi, or measured from Jwilly's real home spot); (b) the facing at the beach, not the spot: a second coastFacing() ask at beach.at through useBriefing's input cache (async sea polygons, own settled flag), or a static facing per cam beach; (c) TileHome wind line: when brief.facing === null and the Surf tile's beach is within the threshold → `${windSideWords(from, beachFacing)} at ${shortBeach(name)}`; (d) unit tests Norfolk/Richmond + the wind audit's fixture. Estimate 60–100 lines with tests.

#### H6.3 Surf tile bars
- F3 (0860237) is an ancestor of HEAD, and is Surf › Week only.
- D1 NOT done: the home Surf tile's BarsPic (src/components/HomePics.tsx) has two tones: `.hpic__bar` rgb(255 255 255 / 0.35) and `.hpic--surf .hpic__bar--on` var(--d-surf) for fun hours (surfOn(tag)); no clean/fair/choppy colours, no height label or scale (only `floor={3}` sets the top), ticks "now" and one end hour.

### Strikes at the gate (run 4)

- **F5** (one Weather page): strike 2. E3's new weather-map check reaches the Weather page through the tap-in page's "More details ›" (`.tipage__more`), which F5 hides; one audit line. Parked: docs/batches/run4-parked/f5-one-weather-page.patch (with the radar strip's https fix).
- **H2 + H3**: strike 1 was the orchestrator's CSS merge (a shared closing brace dropped); strike 2 the briefing audit: "the home's spot ⌄ could not be tapped / opened no picker", most likely H4's 4 s toast over the ⌄ (not proven). Parked: h2-h3-first-run.patch.
- **H6** (first bullet): gesture failed twice in the gate and passed alone (flake); the re-gate failed refresh: "line, reduced motion: the line showed before 400 ms of a refresh" (not diagnosed). Parked: h6-add-your-drone.patch.
- **H5** and **H10 + H9** were stopped mid-work at the usage limit: their unfinished diffs are h5-pull-to-refresh.patch and h10-h9-trend-dramatic-sky.patch (the latter includes H12's diff under it; H12 has since landed).

## Run 5 (7 Dec)

### The refresh audit's line check (refused H6 twice and H5 once)
- **What:** "line, reduced motion: the line showed before 400 ms of a refresh", only in gates (load 12-13), never alone.
- **Why:** scripts/audit-refresh.mjs dated the refresh from its first 25 ms sample with `data-refreshing` on. A starved sampler saw the mark a few hundred ms late, so the line's own appearance at 400 ms (src/styles/home-tiles.css, transition delay) fell inside "the first 350 ms".
- **Evidence:** with 12 busy loops (load 19-23), the old audit failed exactly so, and the new one (the start taken from a MutationObserver on the attribute) passed: 0 problems, "opacity first 350 ms max 0". The app's CSS is unchanged.

### H2 + H3's strike 2 in run 4
- **What:** "the home's spot ⌄ could not be tapped / opened no picker".
- **Why:** not H4's toast. The briefing audit's fresh context reports navigator.webdriver = true, so after its own reload the app opened the planner (src/lib/briefingOpen.ts shouldOpenBriefing) and `.homep__spot` was not on screen.
- **Evidence:** the DIAG line after the reload: `shell shell--plan`, the near-you banner, landing true. The audit's click timed out "waiting for locator('.homep__spot')". The toast sits under the header in the flow (flex none), and App clears it after 4 s.

### The warm gradient
- **What:** the home at golden hour and sunset read as night.
- **Why:** app.css's .home--golden is warm (#f2a35a at the horizon), but look-d.css, loaded last since Batch Flow, redefined it navy to #3b3f86 with one glow in a corner.
- **Fix:** look-d.css's golden ground warms toward the horizon (#d98559); tests/warmGround.test.ts.

### Strikes and flakes at the gate (run 5)

- **F5**: strike 1, unit test (homePicks' "no tipage" met the day chart's card class). Landed on the second gate.
- **H6**: strike 1, refresh's line check (the audit's sampler, above); the second gate failed tap paint twice and it passed alone (known flake, no strike). Landed on the third gate.
- **H5**: strike 1, the same refresh line check, then fixed in the audit with a stress proof. Landed on the second gate.
- **D1**: gesture failed twice in the gate and passed alone (known flake, no strike). Landed on the second gate.
- Re-runs that passed inside a gate: gesture (F5, H10+H9, E6, saved spots, E4.4), tap paint and overflow "Surf: no page on screen" (D1, warm gradient), service worker (H5).
- One gate's launching shell was killed by my own `pkill -f` (its command text matched the pattern); the gate itself kept running and passed.
