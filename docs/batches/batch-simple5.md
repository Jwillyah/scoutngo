# Batch SIMPLE-5 · Fri 4 Dec · FIX ONLY (feature freeze) · unattended

**Rule for this batch: nothing new.** Make what exists work every time on the iPhone, then ship to testers. The redesign ("future instrument" look) is NOT in this batch. Keep the current home style.

Evidence: run-queue-2.md since "SIMPLE-4 DONE", plus 4 Dec screenshots (4:02, 4:09, 4:24 PM, near Norfolk, on Wi-Fi):
- 4:02: every tile "2 h ago" / "3 h ago" on open. Not refreshed on open.
- 4:09: every tile "3 h ago · couldn't refresh · Retry" **while online on Wi-Fi**. This is not the offline case.
- 4:24: pull-to-refresh worked for Weather, Drone, Wind, Tide, Surf, Fish. **Sky stayed "3 h ago"** and still said "overcast now · clears 2p" at 4:24 PM (2 PM was already past).
- Sky tile says "sunset 4:47p · **look ENE**". Sunset on 4 Dec at Norfolk is at azimuth ≈ 243° (**WSW**), computed with ephem. ENE is the opposite side of the sky.
- Fish tile still on home (Fish was turned off on 2 Dec).

## How to run (orchestrator)
Split each section into subtasks with owners, dependencies and a definition of done. Deep diagnosis (S0, S1) goes to the strongest model at high effort; bounded UI and tests go to a faster model. Investigate, never guess: for every bug write the cause in docs/batches/simple5-causes.md (what, why, which commit introduced it). Log calls in docs/batches/simple5-decisions.md. One verified report at the end.

## Rules
- One commit per piece, full gate, push after each. Two strikes reverts that piece.
- Known flakes, re-run alone: gesture, offline, service worker, viewfinder, firstView3d.
- Load ≤ 12; hard stop at 8 h. **Sections are in priority order.**
- Contact sheets at 390×844, 390×664 and 412×915 for every changed screen.
- Model proposes, code computes. Facts only, never "safe". Nothing about the user leaves the phone.
- **Every fix gets a regression test.** Data fixes also get a LIVE smoke check (real feeds for Virginia Beach + Norfolk, run before push, skipped with a warning when offline).

## SECTION 0 · One refresh engine (highest)
SIMPLE-4 S1 added triggers per tile store. It still fails on the phone. Replace the per-tile approach with ONE freshness engine.

1. **Diagnose first.** Why did every source fail at 4:09 PM on Wi-Fi? Check:
   - HTTP status (429 rate limit? CORS? 5xx?);
   - whether the service worker serves cached API responses or swallows failures;
   - whether iOS suspended the fetch when the app went to the background and nothing retried;
   - whether one shared failure marks every tile failed;
   - why the Sky store is excluded from pull-to-refresh.
   Write the real causes in simple5-causes.md.
2. **One engine, one queue.** A single data store owns every source (Open-Meteo, NOAA tides, NDBC, METAR, NWS, FAA). Tiles subscribe and never fetch on their own. Each source has its own last-good time and its own status.
3. **Fewer calls.** One batched Open-Meteo request per location, with every variable the tiles need, instead of one call per tile. Dedupe in-flight requests.
4. **Triggers.**
   - App open, `pageshow` (including persisted), `focus`, `visibilitychange`, the `online` event.
   - Every 10 min while visible.
   - Any tap on home when the data is more than 10 min old.
   - Pull-to-refresh refreshes **every** source, Sky included.
5. **Reliable fetch.**
   - 8 s timeout with AbortController.
   - Retry with backoff (1 s, 3 s, 9 s); retry again when the network changes or the app returns to the front.
   - Respect Retry-After on 429.
   - Fallback source where one exists: NWS api.weather.gov for US weather if Open-Meteo fails.
6. **Some data never goes stale.**
   - Sun, moon and twilight are computed live on the phone.
   - Tide predictions are fetched 30 days at a time and cached.
   - These tiles never say "couldn't refresh".
7. **Service worker.**
   - API calls are network-first with the timeout, then cache fallback. Never cache-first.
   - The app shell updates correctly (skipWaiting + clients.claim + reload prompt), so old code can't stick around.
8. **What the user sees.**
   - Saved data shows instantly on open, plus a thin progress line at the top while refreshing.
   - No "x h ago" on tiles when the data is under 30 min old.
   - If refresh fails after the retries: ONE line at the top, "Couldn't refresh · showing 4:02 PM · Retry". No per-tile Retry text.
   - Offline: ONE line, "Offline · saved at 4:02 PM". Auto-refresh when the connection comes back.
   - Settings › Debug › Last errors logs the endpoint, HTTP status, time and online state.
9. **Re-render every minute** even with no new data. The hour strip's "Now" column advances. Any phrase with a time ("clears 2p") is computed against now. If that time has passed, recompute it from the hourly data or hide it.
10. **Tests (Playwright/WebKit):**
    - 2 h in the background → reopen → all fresh within 10 s;
    - a 429 on the first call;
    - the network drops mid-fetch;
    - offline → online;
    - slow 3G;
    - a persisted `pageshow`;
    - Sky refreshes on pull.
    - LIVE: open, wait, reopen. Every source gets a fresh timestamp.

## SECTION 1 · Geometry is code, always
1. **"look ENE" is wrong.** Find where the direction comes from. Sunset/sunrise "look" direction = the sun's azimuth at that time, computed with suncalc, shown as a 16-point compass. For 4 Dec, Norfolk 36.85, -76.29: sunset ≈ 4:50 PM EST, azimuth ≈ 243° → "look WSW". The app showed 4:47p. Check the time against USNO; it must be within ±2 min.
2. Audit every bearing/direction string in the app (sky, moon, wind, swell, drone). Each one comes from code, with a unit test against a known fixture. The calibration rule still holds: Brew River south bank is the strong midday position.

## SECTION 2 · Home as decided (current style)
1. **Fish off** behind the flag in src/config/flags.ts (hide, don't delete). The tide turn and moon stay on the Tide page.
2. **5-tile layout:** Weather (wide) · Sky + Drone · Wind + Tide · Surf (wide). Keep the current colors and style.
3. **The Wind tile says offshore / cross / onshore** for the current spot, computed from the beach-facing angle in code.
4. **The Surf tile (wide)** shows size + quality + "clean until 5p" from the same series as Surf Now.

## SECTION 3 · Drone airspace on the tile
Coach House (Norfolk) was wrong: we said Class C; Aloft shows Norfolk NAS Class D, a 0 ft grid, no auto approval, and Further Coordination ≥ 72 h.
1. List every FAA layer at the spot (class, UASFM grid ceiling, LAANC availability, TFRs, special use).
2. When there's a blocker, the tile leads with it ("Needs FAA approval · 0 ft zone"). Drone Preflight shows each layer plus "Request in an FAA app ›" and the earliest possible time.
3. Fixtures: Coach House Norfolk, Virginia Beach oceanfront, Sandbridge. Run a LIVE check against FAA ArcGIS.

## SECTION 4 · Address search like Google Maps
A buddy typed an address and nothing came up.
1. Add the US Census geocoder, with Photon/Nominatim as fallback.
2. Autocomplete as you type (debounced).
3. Handle abbreviations (St/Ave/Blvd/Rd), missing zip and small typos.
4. Test with 30 real Hampton Roads addresses. Pass = 28/30 resolve to the right street.
5. Nothing typed leaves the phone except the query to the geocoder.

## SECTION 5 · SIMPLE-4 leftovers
1. Find a spot: X tappable, back lag, back lands on the picker.
2. Saved spots (☆, "Your spots" first, one live line each, on the phone only).
3. Weather page = one page (Weather_Pro_1/2).
4. Home sky gradient warm at golden hour/sunset.
5. Map opened from Sky: no black map, no empty sheet, banners follow the current spot and never cover controls.
6. The radar legend "Rain up to 0%" is fixed.

## SECTION 6 · Ready to share
1. Update docs/launch-checklist.md and docs/test-guide.md for what changed.
2. Add "Refresh" checks: open after 2 h; open after airplane mode; pull on every tile.
3. Write docs/tester-invite.md: 5 questions a tester answers in about 10 s each, plus the install steps for "Add to Home Screen".

## FINAL REPORT (short, plain words)
- Per section: commit + contact sheets.
- simple5-causes.md: the real reason refresh kept failing, and where ENE came from.
- S0 test results (each scenario pass/fail) + LIVE check.
- What's left before the 3–4 person test.
