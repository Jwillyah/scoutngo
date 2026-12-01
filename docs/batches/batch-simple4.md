# Batch SIMPLE-4 · Mon 30 Nov · FIX ONLY (feature freeze) · unattended

**Rule for this batch: nothing new.** Every feature that exists stays. This batch makes what we have work, every time, on the iPhone. Evidence: run-queue-2.md from "SIMPLE-3 DONE" through "30 Nov: DECISION POINT", plus field truth 21–29 Nov.

Mockups already in the repo: docs/mockups/simple3/ (Home_Visual, Day_Sheet, Sky_Sunrise2/Sunset2, Home_Moon, Wind_Bar_8, Weather_Pro_1/2).

## How to run (orchestrator)
Split each section into subtasks with owners, dependencies and a definition of done. Deep diagnosis (S0, S1, S2) to the strongest model at high effort; bounded UI and tests to a faster model. Investigate, never guess: for every bug write the cause in docs/batches/simple4-causes.md (what, why, which commit introduced it). Log calls in docs/batches/simple4-decisions.md. One verified report at the end.

## Rules
- One commit per piece, full gate, push after each. Two strikes reverts that piece.
- Known flakes, re-run alone: gesture, offline, service worker, viewfinder, firstView3d.
- Load ≤ 12; hard stop 8 h. **Sections are in priority order.**
- Contact sheets at 390×844, 390×664, 412×915 for every changed screen.
- Model proposes, code computes. Facts only. Nothing about the user leaves the phone.
- **Every fix gets a regression test** so it can't come back. Map/data fixes also get a LIVE smoke check (real feeds for Virginia Beach, run before push, skipped with a warning when offline).

## SECTION 0 · The app never crashes (highest)
29 Nov 5:27 PM: "Fly didn't load · phone reloaded… out of memory" → "Loading the 3D view…" stuck → Safari "A problem repeatedly occurred on scoutngo.vercel.app". The whole app died.
1. Find the real memory cause on iOS (tiles, textures, Fly scene, two contexts, leaks across opens). Measure with the Debug memory line.
2. Hard budget: if 3D/Fly would exceed it, or fails once, show "3D needs more memory than this phone allows · Back to 2D" and **never retry automatically**. A crash in 3D must never take down the app or loop Safari.
3. Keep Labs (3D + Fly) available but **default OFF on iOS until 3D and Fly each pass 10 opens on a real iPhone**. Jwilly can switch it on to test.
4. Test: WebKit with an iPhone-sized memory cap, 20 alternating opens of 3D/Fly, zero reloads.

## SECTION 1 · Never stale, never blank, never stuck
1. **Always fresh:** 29 Nov 5:25 PM every tile said "6 h ago"; 30 Nov 3:45 PM Sky + Surf stuck at "2 h ago" while Weather/Wind/Tide/Drone were fresh (those two stores never refetch). Every tile store refreshes on open, on return to the app (visibilitychange + pageshow), every 10 min while open, and whenever data is > 30 min old. Pull-to-refresh on home; tap the age to refresh. The age shows only while loading (≤ 10 s) or after a failed refresh ("2 h ago · couldn't refresh · Retry"). Test: every tile store refreshes after a simulated 2 h in the background.
2. **No blank tiles / skeletons that never fill** (Sky tile blank 29 Nov). Every tile shows a value or "Didn't load · Retry" with the reason.
3. **No endless "checking…"**: Drone Airspace "Still reading the FAA data", TFRs "checking tfr.faa.gov…" never finished. Timeout 10 s → last saved result with its age, or "Couldn't reach FAA · Retry". Find why FAA data never loads on the phone.
4. Find a spot: the **X can't be tapped** (stuck until app kill). Back button lag. Back never lands on the spot picker.
5. **Plan a shoot never pops up** from sheet actions/layers (still leaking 24 Nov). Extend the S0 audit to every sheet action.
6. Detail line + age instead of only "29 min ago" on tiles.

## SECTION 2 · Wind and radar on the map actually work
1. Wind layer draws nothing on the phone while audits pass (26 Nov). Find out why (fixture vs live). Fix.
2. Radar timeline: scrub/Play only shows the current frame. Load past 2 h (5–10 min) + nowcast frames, preload, animate, show frame time.
3. Radar look like Storm Radar: smooth interpolated field, light rain mostly transparent, no seams between radar and satellite estimate, clean dark basemap under weather layers.
4. Hide sun line, shadow lines, moon lines and planner circles on any weather layer.
5. Readout: off "now" → hide or label the station line; show the surf call, not a swell partition (0.3 ft vs 2–3 ft).
6. Commit the wind day-tab bar (docs/batches/simple3-wip/wind-bar.patch).
7. Basemap seams/blurry half (26 Nov).

## SECTION 3 · One number, everywhere
1. **Moon:** one computed moon object (3 different moonsets seen; card "Wed 23" wrong date; sunrise 7:13 wrong). Second-ephemeris check ±5 min.
2. **Sky call:** one object for home tile, moment card, Sky pages, alerts; hysteresis so it doesn't flip Likely↔Possible every few minutes (24 Nov). **Fast-cloud days:** 30 Nov sunset was called Likely from KNTU 2:56 PM "broken 4,900 ft", 1.5 h old; on a windy day the deck blew through and the sunset sky was scattered (Possible). Advect the observed deck with the wind at cloud height and the satellite trend upstream to the call time; a station report older than ~45 min can't hold up Likely when cloud motion is > 20 kt. Fixtures: 14 Nov and 30 Nov sunsets.
3. **Surf:** one series for home, Surf Now, Week, moment card, map readout.
4. **Wind:** surface vs 400 ft sanity (18 kt surface vs 8 kt at 400 ft, 23 Nov).
5. **Location:** "Near you" resolved 80 mi away (Prince George / KW96, 24 Nov). One spot name on every page.
6. **Moment card priority:** NWS warnings beat everything; persona order next (Shoot → Sky wins over fish, 24 Nov sunset).

## SECTION 4 · Say the right words
1. **Storm mode:** warning card first in plain words (what, until when, NWS, tap for text); fog only when wind ≤ 12 kt and no moderate/heavy rain, else "Low visibility · heavy rain"; storm-safe tiles (surf "Storm surf · blown out", fish "Not today · storm", sky only if clearing is computed); measured water level vs predicted (CO-OPS observed: "+2 ft above normal"); nearest peak gust with station + time.
2. **Surf words:** size and quality separate; onshore ≥ 14 kt = Poor · choppy (24 Nov "Fair/Rideable" was wrong); offshore ≥ 20 kt knocks quality one step (27 Nov); < 5 kt = "Calm · glassy".
3. **Sky words:** "Afterglow now · pink overhead" during the color window (24 Nov said "Nothing special now"); never "clears ~5:16" at 5:16; tab label fixed (no "Tmrw PM"); name layers by height and use ft/mi ("high cirrus 8 km" was a mid deck at 8,000 ft); "tonight" never on a sunrise view.
4. Fish: never "calm water" in 15 kt gusts; no all-day windows.
5. "Moon visible?" line on existing moon cards (cloud toward the moon at rise, computed); moon drawn moon-colored, not a flat purple disc.

## SECTION 5 · Finish what's half-built
1. **Saved spots:** ☆ on every spot; "Your spots" first in the spot picker with one live line each (surf size + quality, sky call, wind); long-press reorder/remove; on the phone only; Export/Import file.
2. **Weather page:** one page only (three different pages seen) → Weather_Pro_1/2 layout; NWS alerts with times.
3. Home: live sky gradient on home (warm at golden/sunset); hour strip never squashed; alert bar tappable with times.
4. Week page: per-day wind + quality, no empty half screen.
5. Sky cams: no duplicates (Sandbridge ×2, VB Pier ×2); road-only list collapsed by default.
6. Rating 5 buttons + photo "saved on this phone ✓" with EXIF time (check what shipped).
7. Label collisions: drone "limit 23" clipped, fish "now/12:01p" overlap.
8. **Sky: fewer taps (30 Nov 4:02 PM).** Sky › Sunset/Sunrise is the answer page (new scene + call + times, keep). Its "More details" becomes ONE short section on that same page: best window + deepest time, the color bar, 3 plain "why" lines (deck height and where it is, gap toward the sun yes/no, station now). Move the old "Sky color" extras behind Settings › "Show forecast details" (off by default, hide not delete): Canvas/Gap/Not blocked tiles, Compare the 5 forecasts, Week of skies, the cross-section, run counts, the NWS quote. Remove the "N of 5" badge. No blank "Asking six forecast models…" state (show the call from cache while it loads). "Best view" line only with a named place in miles.
9. **Map opened from Sky** loaded black, then a "God rays · Sandbridge Beach" banner while the spot was Near you (Pembroke), banner over the layers/compass buttons, empty bottom sheet. The map and its banners follow the current spot; banners never cover controls; the sheet is never empty.

## SECTION 6 · Launch checklist (write it, run what can be automated)
Write docs/launch-checklist.md: ~15 checks Jwilly runs on the iPhone, each with pass criteria. Include: cold open; open after 6 h; open offline; airplane mode then back; 3D off by default; storm-day fixture screens; sunset window screens; swell fixture; Find a spot open/close; back from every page; radar play; wind layer at now/+24 h; saved spots add/remove; Day sheet share. Automate what you can as audits.

## SECTION 7 · Test guide for Jwilly
After the last push, write docs/test-guide.md: every screen in the app as a numbered list (home, each tile page and tab, map + each layer, menu items, settings, Day sheet, saved spots), with how to reach it and what "working" looks like. Jwilly will walk it on the iPhone and screenshot what to keep and what to take away; the next batch trims from that.

## FINAL REPORT (short, plain words)
- Per section: commit + contact sheets.
- simple4-causes.md summary: the real cause of each repeat bug.
- S0: memory numbers before/after, 20-open result.
- What's left, and the launch checklist path.
