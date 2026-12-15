# Batch SIMPLE-8d-0 · four P0 bugs + big-swell diagnosis (12–13 Dec)

Small batch: fix sections 1–3 and 5, plus one diagnosis (section 4, read-only), and nothing else. Order: 0, 1, 3 (both parts), 2, 4, 5. If time runs out, 5 is the one to park. **The usage budget is tight: max 2 agents, hard stop at 90 min.**

## Rules
- One gate at a time; one commit per fix; full gate; push after each.
- Two strikes parks the fix as a patch.
- The model proposes, code computes. Nothing about the user leaves the phone.
- The User-Agent stays "ScoutNGo (+https://github.com/Jwillyah/scoutngo)". No personal info in any header, URL or body.
- Report in under 15 lines: leftovers first, then a phone checklist.

## 0 · Status first (no new work)
Before anything else, check whether the SIMPLE-8c decisions run (items 1, 3, 5, 8 plus the traffic cam contact sheet) finished and pushed. Report the last commit, whether main matches origin, and the contact sheet path. If anything from it is unpushed, push it first.

## 1 · The planner won't open (highest priority)
- **Phone, 12 Dec 7:52 AM and 4:05 PM:** "Planner didn't load · SecurityError: Attempt to use history.replaceState() more than 100 times per 10 seconds". The same happens with pushState.
- **Cause:** the plan link after the # (from 8b) is written on every state change, render or slider tick. Safari blocks a page after 100 URL writes in 10 s.
- **Fix:**
  - Write the # only when the plan's saved fields actually change.
  - Debounce it (≥ 500 ms, trailing), and skip it if the new value equals the current one.
  - Never write from render, effects that run every frame, or animation and slider loops.
  - Use replaceState only; pushState only for real navigation.
  - Wrap the write in try/catch. If Safari throws, log it to Debug once and keep going. The planner must never fail to load because of a URL write.
- **Tests:**
  - A simulated 10 s slider drag plus map pan makes fewer than 20 URL writes.
  - The planner opens from a plan link.
  - The plan link still round-trips (open the link and get the same plan).

## 2 · /api/metar returns 502
- **Phone, 12 Dec 4:06 PM:** `this app/api/metar → 502` and AbortError. The Sky page showed "Station now: no report in the last 75 min".
- **Fix:**
  - Check the upstream request against the current aviationweather.gov Data API (endpoint, params and format may have changed) and fix the proxy.
  - Set a timeout, and return a clear JSON error instead of a 502 page.
- **Fallback chain:** the nearest station, then the next 2 nearest within 30 mi, then the model. The UI names the source used ("KNTU 4:51 PM" or "model · no station report").
- **Test:** a mocked upstream failure falls back correctly, and the label names the source.

## 3 · The satellite clouds don't load
- **Phone, 12 Dec 4:05 PM:** about 25 failed requests to `gibs.earthdata.nasa.gov/wmts/epsg3857/best/GOES-…`. The map was blank navy with satellite only in hard rectangular scraps.
- **Fix:**
  - Request the newest slot GIBS has actually published. GOES runs 10–30 min behind: step back in 10-min slots until a probe tile returns 200, or read the layer's time range from GIBS capabilities, and cache the result for 5 min.
  - Cancel tile requests cleanly on zoom or pan, so AbortErrors don't land in Requests that failed.
  - Fade tiles in as they load. Never show a hard-edged blank rectangle.
- **Tests:**
  - With "now" not yet published, the layer shows the previous slot, and the tag says "SATELLITE · 4:40p".
  - Zooming doesn't log AbortErrors as failures.

## 3b · The rain layer draws nothing (same map, same priority as 3)
- **Phone, 13 Dec 9:39 AM:** Weather map › Rain, at Live, 24 h and 3 days, zoomed in on the East Coast and zoomed out to the whole Americas. Not one pixel of rain anywhere on the continent at any time, while the bubble says "Dry here · rain stays west" (Tue 9:30p) and "rain stays southeast" (Wed 9a). A whole continent with no rain for 3 days is not real; the layer is broken.
- **Find first:** which source feeds Rain at Live and at forecast times; what the tile or grid requests return (status, size, empty or not, CORS); and whether the paint step (color ramp, opacity, mask, z-order under the navy land fill) is hiding it.
- **Fix:**
  - Rain draws whenever the source has rain in view, at every zoom and time step.
  - **One-number rule:** the bubble ("rain stays west") and the drawn layer read the same grid. If the bubble names rain to the west, rain is visible to the west. If the layer can't load, the bubble says "Rain map didn't load" instead of "Dry here".
  - Same tile rules as 3: newest published frame, cancel on zoom, fade in.
- **Also check at the world zoom:** the city labels and the marker don't line up with the coastline (Los Angeles lands mid-continent, the marker sits near the Gulf). Labels, marker and coastline must use one projection.
- **Tests:**
  - A fixture frame with known rain paints a nonzero number of rain pixels at zoom 3, 6 and 9.
  - Bubble direction matches the drawn rain in that fixture.
  - A failed rain fetch shows "Rain map didn't load", never "Dry here".

## 4 · Surf misses the big swell (diagnose only, no fix in this run)
**Phone, 12 Dec 5:25 PM, Kitty Hawk · Eckner Street.**

| | Our 7 days | Surfline |
|---|---|---|
| Today | 2–3 Fair | 2–3+ |
| Sun | 1–2 | 1–2 |
| Mon | 2–3 | 5–7 |
| Tue | 1–2 Poor | 5–7 Good |
| Wed | 1–2 | 4–6 |

- Surfline's Tue primary swell: 8.8 ft 12 s from 132° at 12 AM, easing to 5.7 ft 10 s by 9 PM.
- NWS Wakefield has a High Surf Advisory for Mon at Virginia Beach and Currituck: breaking 6–9 ft.
- The VB page said "Big swell possible Wed · models disagree", but its week bars stayed small.
- The y-axis tops out at 3 ft, so even the chart can't show it.

**Do:**
- Dump the raw inputs for Kitty Hawk, VB 1st St, **Sandbridge** and LBI for Mon–Wed (and Sandbridge for today too): every wave model we read (e.g. ECMWF WAM, GFS-Wave, others), with the swell partitions (height, period, direction) and wind sea.
- Then show each step our pipeline applies: model blend or median, the beach-facing window and shadow, shoaling or period factor, caps, rounding to a range.
- Find where the 6–9 ft SE groundswell gets lost. Suspects:
  - a median across disagreeing models;
  - only one partition being used;
  - the facing window blocking 125–135°;
  - a cap or clamp;
  - the 7-day using a different source than the "big swell" alert.
- Write `measurements/2026-12-12-big-swell.md` with a table per spot and the one line where it drops.
- **Don't change the formula yet.** The fix goes in 8d-1, with Mon–Wed truth as the test.
- **Sandbridge vs 1st St (13 Dec 9:37 AM):** our Sandbridge home showed exactly the 1st St numbers (2–3 ft, knee to waist, 10 s, "Cape Henry buoy"). Surfline's Sandbridge cam was nearly flat: 0–1 ft shin to knee, Poor, swell 1.3 ft 8 s from 76°. 1st St really was 2–3 ft. So one buoy is being copied to two spots about 15 mi apart. Show in the measurements file how Sandbridge's number is built and whether any per-spot step (facing, distance, its own model point) runs at all.
- **Bluff Beach, Panama (13 Dec 4:39 PM), same check outside the US:** ours 2–3 ft, 7 s NE, Poor–fair, "no buoy within 150 km", tide "None here". Surfline 5–7 ft, 9 s NE. That's the same ratio as Kitty Hawk (ours 2–3 vs 5–7). Dump Bluff's raw inputs too, and say which model grid cell we used (open Caribbean, or a cell inside the Bocas islands or touching land?). If one step divides every spot by about 2–2.5, name it.
- Also note why the "Big swell possible" alert and the week bars disagree. They must come from one selector.

## 5 · Home says "storm" when there's no storm (small fix)
- **Phone, 13 Dec 9:37 AM, Sandbridge:** the Surf tile badge says "Storm surf · blown out" while its own line says "clean until 10a", the Wind tile says "5 kt · Calm", and the top card says "Clean now". The Sky tile says "— storm · no color call". The sky was mostly cloudy and quiet. The only alert was a Small Craft Advisory that **starts Mon 4a**.
- **Likely cause:** a future advisory (or any advisory) switches on storm mode now. Find what sets it.
- **Fix:**
  - Storm mode only while a storm is happening now or within the next 3 h: thunder, heavy rain, or wind/gusts over the blown-out line at this spot. An advisory that starts tomorrow never turns it on today.
  - The badge, the "clean until" line and the "Clean now" card come from one surf-state selector, so they can't disagree.
  - The Sky tile gives its normal color call unless storm mode is truly on.
- **Test:** a fixture with calm wind now and an advisory starting tomorrow shows no "storm" anywhere on Home.

## Phone checklist (for the report)
- Open the planner from Home › Plan a shoot. It loads; drag the slider for 10 s and it doesn't crash.
- Sky page: "Station now" shows a station and time, or names the fallback.
- Weather map › Clouds › Live: the satellite fills the screen, with no blank rectangles. Debug › Requests that failed has no GIBS rows.
- Weather map › Rain › 3 days: rain shows somewhere on the map, and the bubble's "rain stays west/southeast" matches where it's drawn.
- Home at Sandbridge: no "storm" badge or "storm · no color call" unless it's actually storming.
