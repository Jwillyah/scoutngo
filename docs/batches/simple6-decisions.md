# SIMPLE-6 · decisions (run 4, 6 Dec)

### Kit cleanup, one time (c44e2dd)

### k1 decisions (6 Dec)
- 17:35 The cleanup runs in src/main.tsx before createRoot, synchronously, so App's usePersistentState never reads the old kit. SHA-256 is pure JS because it has to be synchronous: crypto.subtle is async and only works in a secure context. It is tested against node:crypto and the FIPS "abc" vector.
- 17:35 The profile is wiped only when its fingerprint matches exactly. The shelf goes with it, because ids of gear that no longer exists could later shelve a catalog item with the same id. The bag goes ONLY if its styleNotes is still the old default style text; if not, the bag stays, because the shooter wrote that text. The amendments marker and the kit-start key are left alone, so Kit's first open shows the generic list or Skip.
- 17:35 Marker `scoutngo.kitCleanup.v1` is set to 'wiped' or 'kept' once a stored kit has been checked. With no stored kit nothing is written: no old build can store one any more, so empty storage stays empty.
- 17:35 Nothing is shown on screen after the wipe (feature freeze). The visible result is the empty kit's first open.
- 17:35 Matching too many builds is harmless. The replay covers every first-parent build, which includes every deployed one, and every shape it finds is an untouched default.
- 17:35 Known limit: if the old editor re-saved a kit with identical content (in any key order), it matches and is wiped. That kit was never edited, so this is the intended result. The owner's own phone is wiped too if he never edited his kit; his kit is in docs/private/jwilly-kit.json to import, as G1 set up.
- 17:35 Fingerprints, not fixtures: no historical kit text is in src/, the tests or docs. The tests use TEST_KIT as a stand-in "old kit" and pass in its fingerprint.

### F5 · the radar strip scheme (F5 parked, second strike)

- 17:30 Fix in RadarStrip's template (a new https template), not in the audit and not by registering a scheme: an <img> cannot use a MapLibre protocol. The strip loses the painter's rain-palette colouring and shows Iowa State's own colours, which is what it showed 3 Nov - 1 Dec.
- 17:30 Kept radarTemplate (rainw://) for the map; tests/radarLayer.test.ts unchanged.
- 18:47 Contact sheets made with an ad-hoc script ($S/f5b/shots.mjs) against the gate server+proxy under the lock; its "end" shots did not scroll down to the radar strip (scrolled .ppage__body to bottom; the strip is not in frame). The pages audit checks the strip's order on the page and passed.
- 18:51 Full vitest suite started while 1-min load was 18 (spike right after I checked); finished clean in 101 s.

### H13 · Sky page contradictions (5b89b1a)

### H13 decisions (6 Dec, 18:00-19:00)

- 18:10 Which way to resolve H13.1: the picture follows the call, not the call the picture. Raising the call whenever the mean sky lights would undo fireOutlook's own agreement rule and the satellite/station overrides (A1). So: lit only under Possible/Likely; under a Skip that refused a lit sky the sentence is the call's own reason.
- 18:10 Under that refused Skip the gap is not drawn either (an open gap next to "the satellite sees deep cloud toward the sun" is the same contradiction in the picture).
- 18:15 Moved the scene inputs + why chain from SkyPage.tsx to src/core/skyFace.ts eventFace so the test runs the page's real path, not a copy (failure-modes C).
- 18:20 Opposite sky evidence = the verdict's own `afterglow.counts` (2 of 5 named, or best match) AND a call that stands. The Belt of Venus alone no longer makes a line. Line text reuses fireOutlook afterglowWords; label "Behind you".
- 18:25 Now's 45-min limit reuses FAST_DECK_FRESH_MS (deckMotion.ts) as NOW_STATION_MS rather than a new number. STATION_FRESH_MS (75 min) still governs the calls (doubt, the event tab's deck); H13 is about Now only.
- 18:25 Satellite words for Now: IR sees mid/high cloud only, so the words never say "none"/"clear": "Cloud overhead" (≥85% cold over you), "Some cloud overhead" (≥15%), "No mid or high cloud". The satellite read is the event's (advected to it), so it counts as now only when its frame is within 45 min of now AND of the event.
- 18:25 Eyebrow names the source when it is not the station ("· satellite", "· forecast"). The forecast label is new for the no-station case too (it was the unlabeled default).
- 18:25 Station row detail: "KNTU · N min" kept under 45 min (two gate audits match it), "KNTU · N min old" over.
- 18:30 Not changed: colorNowLine's "pink ENE (behind you)" on the home (same shape, home file, other tests hold it). Listed for the orchestrator.
- 18:30 Not changed: with a FRESH report the hero (worst group, e.g. OVC250 "Overcast") and the row (deck under 20,000 ft) can still differ; both are true of the report. Left for H12/H9 owners if wanted.

### H7 · speed, first part (2d67d6b)

### h7 decisions (H7 "As fast as Apple Weather")

- 17:35 Network profile = Lighthouse mobile slow 4G as DevTools applies it: 562.5 ms latency per request, 1474.56 kbit/s down, 675 kbit/s up (CDP Network.emulateNetworkConditions). CPU 4x (Emulation.setCPUThrottlingRate). Pixel 7 profile at 390x844. Behind the gate server + fixture proxy; no service worker (the gate server 404s /sw.js), so "warm" = HTTP cache + saved localStorage, not the SW shell.
- 17:35 "First number" is measured from the DOM (first home tile without data-loading whose value has a digit); "all tiles" = >=1 weather tile + >=3 tiles, none data-loading, no .hskel. Times from native performance.now / PerformanceObserver; the fixtures' week by shifting Date only (an init script), since Playwright's clock fakes performance.now and Event.timeStamp across navigations.
- 17:36 Baseline served from a copy of dist/ built 17:24 from clean fef894e (before any src edit), run with cwd=$S/h7-before so preflight's freshness check dates that copy, not the edited tree.
- 17:38 Debug › Speed: the Debug page exists (SettingsPage.tsx DebugPage); one Row added. App marks (src/lib/homeSpeed.ts): first number = first home part shown, all tiles = every HOME_PART shown. The script measures from the DOM, not those marks.
- 17:50 Measurement restarted twice; earlier files kept in $S (h7-first-attempt-*, h7-nogzip-*, h7-jsgzip-only-*, h7-run3-*), not in measurements/. Reasons: Playwright clock faked performance.now across navigations (warm read 30.7 s); gate server sent JS uncompressed; the fixture proxy never compressed (251 KB forecast). Final script: Date-only shift, SCOUTNGO_GATE_GZIP=1 required (refuses otherwise), proxy gzips text fixtures > 1 KB only under that variable (scripts/gate/server.mjs; audits run without it, unchanged).
- 18:05 (a) warm open already paints saved numbers (homeSnapshot.ts, SIMPLE-3 0.1): warm first number ~0.7 s, so no change; proved with the warm number.
- 18:05 (b) deferred: pages' code preload (App.tsx) and the drone tile's airspace read (useAirspaceRead afterHome) until all tiles drawn + idle, cap 20 s. NOT deferred (on screen on home): radar/HRRR frames (rain line), station obs/asos (sky/fog), buoys (surf), tides, SPC/alerts (alert strip), the coast vector tiles (surf facing), nominatim (place name). Cams/ensembles/AFD/air quality: cams = coastCams chunk 11 KB code only (no cam requests); ensemble 1 request (sky call); no AFD or air-quality request on home in the log.
- 18:10 (c) NOT done: home's boot JS (index + modulepreloads, ~330 KB gzip) is App.tsx's planner state + TileHome's hooks; getting < 150 KB needs App.tsx split (planner out of the shell). Not safe in this run. CPU profile (4x, cold, $S/h7tools/profile-cold.mjs): main thread idle ~5.2 s of 7.6 s; the one big CPU cost is src/core/skyColour.ts walkAirMass/linearRgb (~0.9 s at 4x) — changing its step would change sky-call numbers; left for a decision.
- 18:10 /api/home not built (step 3); gate budget (step 7) not added, per brief.

### H4 + H1 · picks, Just weather home (cab26bc)

### h4 · decisions (SIMPLE-6 H4 + H1), 6 Dec

- 19:00 ONE STORE for "What I do" and "Show on home": `scoutngo.homeShow.v1` = `{ picks, tiles }` (src/lib/persona.ts, pure rules in src/core/homePicks.ts). `picks` = Surf/Shoot/Drone (Fish behind HOME_FISH_TILE) in tap order; `tiles` = the ordered tiles under Weather. Weather is not stored: always on, always first. Nothing else on = "Just weather" (H1.1 home). `scoutngo.home.v1` was taken (home spot), hence the name.
- 19:00 What each pick brings (H4.3 read literally): Surf → Surf, Tide, Wind; Shoot → Sky; Drone → Drone, Wind. Shoot gets Wind/Tide only through Show on home ("+ Wind/Tide if picked"). Order: by the first pick that brings each tile; tiles turned on by hand go after, in the old home order.
- 19:00 Settings edits: a pick on goes last and adds its tiles; off removes only tiles no other pick brings (a hand-turned-on tile it didn't bring stays). "Reorderable" = ↑ on each picked row (not the first); the tiles re-sort by the new pick order, on/off kept. Show on home: one Toggle per tile (Sky, Drone, Wind, Tide, Surf; Fish with the flag); Weather shown as "always on", not a toggle (H4.2 beats H1.3's "Weather on/off").
- 19:00 Just weather in Settings is a toggle too: on = clear picks and tiles; off = Show me everything.
- 19:00 MIGRATION (old `scoutngo.persona.v1`, else Batch M's `scoutngo.activities.v1` first pick): surf/shoot/drone → `picks: [p]`, tiles = the five it already showed in the one order (Sky · Drone · Wind · Tide · Surf). Not cut down to the pick's tiles: an upgraded phone keeps the home it had until its owner edits it (and every audit seeding the old key keeps its five tiles). weather → `{[],[]}`: the Just-weather Weather-page home (H1's point). fish with the flag off → not answered (null), picker comes back, as G3. Derived on read, nothing written until the next edit; the old keys are never written again.
- 19:00 `readPersona()` stays the API for the rest of the app: first pick; 'weather' when nothing but Weather; null when never asked OR "Show me everything" (null = every photo/drone tool shows, the moment rank is Surf's, as before). `readActivities()` now returns all picks (so showsDrone/showsPhotoTools see Drone/Shoot as second picks too).
- 19:00 Pill: first pick's "X first"; "Weather first" for Just weather; "Everything" after Show me everything; "Pick yours" never asked. The pill still opens the picker (prefilled); "shown once per phone" = never opens by itself again (pickerDue(): store null). A pill-opened picker on a never-answered phone leaves by "Show me everything" (no Not now any more).
- 19:00 Picker: PicksPicker (new); SIMPLE-2's one-tap PersonaPicker + Settings' MyPersona hidden behind `PICKER_ONE_TAP = false` (src/config/flags.ts), not deleted. Rows carry `data-pick-rank` (order tapped). Just weather turns the others off; any other turns Just weather off (pickerTap, src/core/homePicks.ts).
- 19:00 Grid with fewer tiles: two to a row, Surf always a row of its own (its bars are a wide chart), a tile left alone becomes wide; `grid-auto-flow: row dense`; the three row heights unchanged, so fewer tiles leave empty rows rather than giant tiles. Max is still 3 rows (≤4 narrow + Surf).
- 19:00 Toast: "Home: Weather · Drone · change in Settings" (after Done; "Home: everything · change in Settings" after Show me everything), 4 s (ux-rules 2), under the refresh line, role=status.
- 19:00 H1.1 home: F5's one Weather page has NOT landed on origin/main (c44e2dd at 19:00). Built as `WeatherPage layout="home"` (a branch inside the existing WeatherPage, the same computations and numbers, no shell) rather than a new component, so F5 replaces one branch. Order exactly H1.1: temp + sky + feels/H/L + plain line (the page's own rain/fog line, src/lib/useFogRain.ts; nothing when it says nothing); the home's G5 AlertStrip passed in; 48 h strip (sideways, 6 on show; a tap opens the Weather page at that hour); WeatherChart; Wind · Rain · UV · Humidity · Pressure · Cloud; 7 days (tap → Weather page); RadarStrip (tap → Weather map). No moment card on this home (H1.1's list has none; warnings are in the strip). Lazy-loaded inside TileHome.
- 19:00 H1.4 test (tests/noUpsell.test.ts): every string literal and JSX text in src/ (comments, tests, src/data encoded geometry left out) and index.html must not match `/\b(?:upgrade|unlock|premium)|\bads?\b/i`. "ad" is bounded by \b on both sides ("add", "road", "head", "loaded", "shadow", "x__ad" pass; "ad-free", "Remove ads", "(Ad)" fail); the other three only at the front so "Upgrades"/"unlocked" fail. Two named exceptions: the promise "no ads" (About, Credits) is stripped before the check; "Upgraded" only in src/core/callChange.ts (a sky call going up). The pages audit reads body.innerText on Settings, the Drone home and the Just-weather home with the same regex.
- 19:00 audit-taps: a first run with a pick costs one tap more now (Done): budgets +1 on the four pick tasks; "the tide" task picks Surf (Just weather has no Tide tile any more).
- 19:40 F5 parked for this run (orchestrator): the Just-weather home stays on main's WeatherPage pieces. Missing without F5: the "readable chart" (H1.1 item 4) is the existing WeatherChart ("next 18 h · rain bars"), not F5's temp + rain % day chart; the fixture's 7-day list reads "Fri Sat Sun Today Tue…" on the gate clock (main's WeatherPage week, unchanged by me, seen in the contact sheet).
- 20:00 H1.1's plain line on the Just-weather home is the Weather tile's own rain line (src/core/homeRainLine.ts rainLine, same nowcast-validity rule), passed in as `plain`; falls back to the page's rain/fog words; nothing when neither says anything.
- 20:00 home-fit's Just-weather look: "wider than the screen" is the page or body scrolling sideways (scrollWidth), not any element's box: the radar strip's map tiles are wider inside their clipped frame by design (first run flagged rstrip__tile/IMG). "One scroll" = body scrolls, or everything fits above the dock.
- 20:00 Pull-to-refresh: a touch starting inside the Just-weather scroll while it is scrolled below its top is not a pull (TileHome usePull). Not browser-verified (no touch drags in the gate's WebKit).

### H12 · 5-step sky scale

### H12 decisions (6 Dec, 19:15-)

- 19:20 The call stays Go/Maybe/Skip inside; only what is said becomes the step. Every rule that keys on
  the call (A1 no late upgrade, the hold, the doubt, the fog's one-step drop, H13 "lit only under a call
  that stands") is untouched. "Stands" = step >= 3.
- 19:20 1 vs 2 under a Skip: any computed light (a named model toward the sun, a named model's opposite
  pink, or the mean sky lit) is 2. The observed Skips (satellite deep cloud, station gap shut) do not force
  1: the light can still tint the deck a little (6 Dec, 4:55 PM streak). One rule, no exceptions.
- 19:20 5 (Fire) only for a Go that every named model lights (of >= 3) AND the gap seen open. A Go the
  stations made over the models (0 of 5) is 4. Conservative on purpose: 13 Nov sunrise was 4 of 5 at
  T-30 and graded "Maybe".
- 19:22 Confidence line: one step either side, only when the models split. Not a model's spread number:
  the split is a count, the range a rule.
- 19:25 Old stored words: Unlikely stays a range (1-2) because the evidence that picks 1 or 2 was not
  kept; Likely is 4 as H12 says (not 4-5).
- 19:28 Home Sky tile: the five dots in the tile's tag slot (beside "Sky", where Surf has its quality), so
  the value line keeps its height (home fit). H9's chip and H10's trend are not in the tag: SkyPart.trend
  is the hook (H10 fills it; rendered after the line when present). Read out as "3 of 5".
- 19:30 Sky event tab: word as the hero value (unchanged slot, so the one-number/taps audits still read
  it), dots + "could go" in a new hero.after slot (TapInPage), the strip at the top of the why block.
- 19:30 The strip shows on Sunrise too (same view function); it is empty unless marks exist.
- 19:32 Marks: on a change or every 15 min while the call is worked out (any screen with useSkyCalls).
  Each clock hour in the last 3 before now's hour shows the last mark inside it; an empty hour is
  skipped, never carried over.
- 19:33 Window word: "no gap seen toward the sun" replaces "color unlikely" (the call can be Some color
  at the same time).
- 19:35 Best Sky's three words are mapped for display only; its score bands are not re-cut.
- 19:36 Fog's "Fog likely / possible" left alone: it is the fog's own word, not the sky call.
- 21:00 H13 landed on origin/main (5b89b1a); the staged H13 patch was identical to it (only E7's files differed), so the tree was reset to origin/main and the H12-only diff re-applied. Report diff is against 5b89b1a, H13 included in the base.
- 21:44 Contact sheet showed the Sky tile's "clouds map ›" cut to "clouds ma" once the dots sat beside "Sky" (ux rule 4). The visible words are now "map ›", as on Wind and Weather; the button's name stays "Open the Weather map on Clouds" and it still opens the Clouds layer (E3). Shared file: src/components/TileHome.tsx, one line.
- 21:44 audit-sky: the new field is `callStrip`; `strip` already named the Night tab's day strip (the first run failed on that, my bug, not the app's).

### H8 · radar, no fake rain

### H8 decisions (agent h8, 6 Dec 2026)

- 20:30 · The IR picture under the radar is hidden behind a flag, `RADAR_CLOUD_UNDER = false` (src/config/flags.ts),
  not deleted (run 3 rule). The Clouds layer is where the satellite lives.
- 20:30 · Item 1: "held at latest" (src/core/radarFrames.ts shownRadarAt / isNewestScan). Every way in sets it; the
  map and the chip draw the newest scan of the list in hand whatever wrote radarAt last; only the slider resting on
  another frame (step, Play) lets go. The legend is re-keyed per opening so the slider starts on "latest".
  radarValid() is kept (it fills the chip before the list arrives) but can no longer choose the frame.
- 20:35 · Coverage = within 230 km (124 nmi, the base-reflectivity range) of a WSR-88D, feather 60 km outward. Only the
  US MRMS boxes are replaced; Canada/Europe/Japan/Taiwan keep their boxes.
- 20:40 · Item 3: picked the toggle, off by default ("…" on the radar bar → Radar → "Satellite rain estimate",
  menuitemcheckbox, kept in localStorage `scoutngo.rainEstimate.v1`). Why not filter frames: LibreWXR's merged tile
  carries no per-pixel source flag (its README: no source mask), so "estimate dominates" could only be guessed from
  pixels; filtering would also leave holes in the loop's time steps. A default-off switch is deterministic, testable,
  and the default map is radar alone.
- 20:40 · Off means radar alone: every pixel with any estimate share (feather included) is cleared, so the ring edge
  is a cut line when off. On: the existing softer (ESTIMATE_ALPHA) + dotted-edge drawing, only past reach. The legend's
  "satellite est." key shows only when on.
- 20:40 · The on/off state travels in the tile address scheme (`rainw://` off, `rainwe://` on) so toggling repaints and
  both share one byte cache (same https URL).
- 20:45 · NOT done: substituting Iowa State's composite for LibreWXR inside NEXRAD range (would catch a LibreWXR tile
  that itself carries RRQPE under radar). Doubles tile requests and, on 6 Dec, Iowa State was down for the same hour,
  so it would not have had a radar answer either. Inside coverage LibreWXR's pixel is drawn as radar. Nowcast frames
  inside coverage are LibreWXR's projection as before.
- 20:45 · Dry-day check lives in audit-weather-map (routes answer before the proxy, nothing new in fixtures.mjs); the
  GOES tile of 6 Dec 20:30Z is kept as scripts/gate/tiles/goes/2026-12-06T2030Z-ir-6-18-24.png (real bytes from GIBS;
  fixtures/ is git-ignored).

### H11 · worldwide search

### h11 decisions
- 22:05 US first is kept when no country is typed: the US URLs stay byte-identical, so tests/fixtures/search-places.json and search-address.json replay unchanged. The world is asked only when nothing in the US is the name as a real place. Cost: one extra Nominatim request (1 s clock) for such searches.
- 22:05 Country list: the 12 asked for (El Salvador, Indonesia + Bali, Portugal, France, Hawaii as US, South Africa, Costa Rica, Mexico, Australia, New Zealand, Morocco, Norway, Peru) plus a short list of other surf countries (Spain, Brazil, Nicaragua, Panama, Chile, Ireland, UK incl. England/Scotland/Wales/Cornwall, Iceland, Italy, Japan, Philippines, Sri Lanka, Canada, Fiji, USA). A country alone ("peru") is not stripped.
- 22:05 The country's English name is sent with the place ("el zonte El Salvador"): it is the typed word, respelled; no coordinate.
- 22:10 Two test sets: the name alone and the name with its country, 15 each, bar 14/15 each, "found" = in the first 3 rows within a hand-read tolerance (25 km; Lofoten 150 km, an archipelago; Chicama 60 km).
- 22:10 Chicama passes on the Chicama district/town (49 km from Puerto Malabrigo, where the wave is): inside the 60 km tolerance but not the surf town itself. Said plainly in the report.
- 22:10 Lofoten typed alone is a named known miss: neither gazetteer finds the archipelago by name (streets in NL, a dwelling in SE). With "Norway" it lands in the islands (Lofoten surfsenter, Vestvågøy).
- 22:15 Results outside the US show their country under the name (Photon country, Nominatim's last part) so Raglan NZ and Raglan AU read apart.

### H2 + H3 · first run Back, location straight home (parked, second strike)

### h2 · SIMPLE-6 H2 + H3 · decisions

- 20:15 Back control reuses `.dpage__back` (the detail pages' round ‹, look D glass) plus `.spick__back` for layout; no new entry in BACK_CONTROLS needed. Shown only on the first run (centre null); the switcher keeps its ×.
- 20:15 Back target = the in-app landing (`setLandingSeen(false)`, the same thing Menu › About "Show home" does). It persists `scoutngo.landing.v1=false` so a reload also shows the landing; Open sets it true again. No history entry is pushed.
- 20:15 H3.3 order taken literally in the spot ⌄: Nearby, then Your spots, then the search box (+ "Use my location once"). The first run's order is unchanged (title, search, location once, Your spots). Because the box now sits under the lists, App no longer auto-focuses it when a Nearby list is shown (an iPhone keyboard would cover Nearby; the first run still focuses). If Jwilly wants the box on top, it is a two-line move in SpotPicker.
- 20:15 Nearby with nothing within 40 km (NEAR_SPOTS_KM): no "Nearby" heading at all (was an empty "Spots near here" heading).
- 20:15 "Use my location once" in the spot ⌄ also goes straight to the place (same function); before, it re-centred the list on the fix.
- 20:15 The old list step is behind `PICKER_LOCATE_LIST` (off) in src/config/flags.ts: hide, don't delete.
- 20:15 Live line in Nearby: unchanged G4 rule (src/core/spotLiveLine.ts from `heldHomeLine()`, only the home's own spot, < 1 h old). No request per spot.
- 20:15 Privacy: location is still asked only on the tap (locateOnce), rounded to ~1 km (roundToKm) before it is kept; named from the bundled places (no request). Nothing new leaves the phone.
- 20:15 Flow order (h4's picker): location tap → `chooseSpot` → home opens and, if no persona is kept, "What do you do outside?" opens over the home (unchanged; `readPersona() === null` → `setAskWhat(true)`). The briefing audit's H3 dropdown check runs after the persona block (and so after h4's edits to it).
- 21:20 Wind wrap: chose the CSS give-way row over a character budget: it follows the real width of each tile (375/390/412 px, font scaling) instead of guessing it; the words function stays pure and tested. Side word now leads the line.

### H5 · pull-to-refresh (stopped mid-work, not landed)

### h5 decisions (6 Dec, ~22:10)

- **"The page settles back" while the spinner spins.** I read this as the Mail pattern: on release the page settles to a 48 px hold (PULL_HOLD_PX), and the spinner spins in that gap. Settling all the way to 0 would leave the spinner nowhere to sit except over a tile. When the data lands, "Updated 4:18 PM" shows in the gap for 1 s, fading, and then the page settles to 0. If the refresh fails, or a source answered older than the pull, the gap closes and nothing is said: the one line (RefreshLine) speaks for a failure. A refresh that has not landed after 12 s lets the page go back, and the thin line keeps running.
- **Snap at 70 px of PAGE offset**, not 70 px of finger travel. The page lags the finger by 0.6 after a 12 px start, so a finger pull of about 129 px snaps. The refresh audit's 140 px pull still snaps.
- **Haptic:** `navigator.vibrate(8)` once, on crossing the snap. iOS Safari has no web vibrate, so the iPhone gets nothing.
- **In a tab, the app has no pull of its own** (HOME_PULL_IN_TAB = false). I did NOT change base.css's `overscroll-behavior: none` (SIMPLE-5 B2). Turning it off would give a Chrome-tab pull back to Chrome, which reloads the whole document. That is a separate call for Jwilly. As it stands, a Chrome tab pull does nothing, and the tab relies on refresh on open, on return and every 10 min.
- **"Installed"** = `navigator.standalone === true` (iOS) or `(display-mode: standalone|fullscreen)`. It is read once per home mount.
- **Reduced motion:** the page still follows the finger, because that is direct manipulation. There is no glide back, no spin and no fade.
- **Kept, not deleted:** the old usePull and the pill are behind HOME_PULL_WORDS (off), per addendum 4.
- **`data-no-pull`:** a touch starting inside an element marked `[data-no-pull]` never starts the pull. This is the hook for H4+H1's Just-weather body (merge point).

### H6 · small (stopped mid-work, not landed)

- 22:25 H6.1: the add words are a button of their own inside the Drone tile (like the Sky tile's "clouds map ›"), so the tile's own tap still opens Drone; shown whenever drone === null, skeleton included.
- 22:25 H6.2: E1 not implemented: the 15 mi rule gives Norfolk no word (17.2 mi to VB North End), and the beach's facing needs a second async coastFacing ask: over 30 lines, and needs a threshold call from Jwilly.
- 22:25 H6.3: report only, no D1 code.

## Run 5 (7 Dec, 09:02-17:02)

### F5 · one Weather page (0f99e4f)
- 09:03 The parked patch's conflict with H1's Just-weather home: `layout="home"` keeps its own layout and returns before F5's one page (which would have put the page shell on the home). The home now draws F5's day chart (temperature + rain %) in place of the old WeatherChart, so H1.1's "readable chart" is F5's.
- 09:03 E3's weather-map audit opened the Weather page through "More details ›", which F5 hides; it now opens it from the tile alone.
- 09:04 Strike 1: homePicks.test's "no tipage on the home" met the day chart's `tipage__card` class (a card, not a page shell). The check strips that one class and also forbids `ppage`.

### H2 + H3 (0bd0686)
- 09:30 Not H4's toast (run 4's guess, disproven): the toast is in the flow under the header and App clears it after 4 s. The briefing audit's fresh context reports navigator.webdriver = true, so its own reload opened the planner (src/lib/briefingOpen.ts), and the spot ⌄ was not on screen. The ⌄ check now runs before the reload.

### H6, first bullet (a18c496)
- Landed on the third gate: refresh's line check (cause below, fixed with H5), then tap paint twice in the gate and clean alone (known flake).

### H5 · pull to refresh (e849561)
- The android audit read the indicator once, 400 ms after the release; a refresh of data 2.5 s old comes back at once and, with a source older than the pull, the gap closes without "Updated" (by design). It now samples every 50 ms for 1.5 s and needs "refreshing" or "updated" once.

### H10 + H9 (d7e502f)
- H9's evidence comes from what the briefing already reads: its two nearest stations (positions from the bundled ASOS list), the satellite line at the next event, the obs profile's winds by height. Nothing new is asked.
- The deck's speed is the fastest of its reported broken/overcast layers under 8,000 ft, not its base alone: on 6 Dec KCPK's BKN040 BKN046 BKN070.
- Thresholds kept as the batch set them (8,000 ft, 25 km, 45 min, ±30°, 20 kt, 15°). On the 6 Dec fixture it fires 4:31-4:45 PM, not 4:15-4:30 (the models' wind at the deck was 18.7-18.8 kt that hour). Not tuned to the fixture.
- The rare-light row says "Dramatic sky now" with "dark deck, bright gap WSW · why ›"; the tap shows the why. The home Sky tile adds " · Dramatic sky".

### H7 part 2 (b5ccf3a)
- /api/home answers the home's forecast (briefWindUrl) and sea (marineUrl), the two requests the first number and the Surf tile wait on, built by the phone's own builders at the grid point. Not the fire paths (their dates need the spot's time zone) and not the blend (its module imports React).
- The answers go into the weather store under the phone's own requests (the spot's 2 decimals), as the forecast cache's answers already did: the 0.05° square's forecast for the spot.
- Asks wait for the boot answer at most 2.5 s, then go as before.
- One boot chunk: the static closure of src/main.tsx, worked out from the module graph in vite.config.ts manualChunks. Home.tsx (the old home, HOME_OLD) is not in it.
- App.tsx was not split: it is 82 KB of 1.9 MB raw in the boot file; react-dom (453 KB), the ASOS station list (129 KB, imported by ten boot modules) and tz-lookup (75 KB) are the size. Those are the next cuts toward 2.5 s.

### D1 (4aac1c7)
- The span is the first daylight run with an hour to come, at most 14 hours. The series' hours are stamped mid-hour, so "now" is the run starting in this clock hour. The home-fit and briefing audits take "Sun 7a" as the first tick when the run starts tomorrow.
- Colours: the Surf page's (Good amber, Fair teal, the rest plain), by each hour's own call. One height label, whole feet, never under 2 ft.
- D1.3 (calm word), D1.4 (night stars) and D1.5 (airspace grid line) were not done.

### E1 (b56e824)
- 25 mi (Jwilly). The beach is the Surf tile's (surf.away, its facing from the surf sea read); the name is the Surf tile's short name: "onshore at Virginia Beach".

### Warm gradient (d8b3850)
- Cause: look-d.css (loaded last) overrode app.css's warm golden ground with navy. The top stays navy for the header.

### E6 · the first open's hint
- Due only when the first run answers "What do you do outside?" for the first time; shown after the picker's own line has gone; the first tap on a tile ends it for good.

### Find a spot, Back lag + Android sliver
- Not reproduced (probe, Pixel 7 emulation): the system Back closes the spot ⌄ in 25-42 ms and lands on the home, four of four. The switcher does not scroll at 412x915 since H3 (Nearby first), so the sliver cannot show there. No code changed.
