# Batch SIMPLE-8d-1 · core: surf truth, shoot, sky, one-number, privacy (14 Dec)

Run after 8d-0 has pushed (it has: 4ac71d5). Start with section 0, the 8d-0 leftovers. **Max 3 agents, one gate at a time, hard stop at 3 h.** If time runs out, park in this order: 7, 6, 5.

## Rules
- One commit per section; full gate; push after each.
- Two strikes parks the fix as a patch.
- **The model proposes, code computes.** Every number on screen comes from one shared selector, with a test.
- Nothing about the user leaves the phone. The User-Agent stays "ScoutNGo (+https://github.com/Jwillyah/scoutngo)". No personal info in any header, URL or body.
- Hide, don't delete. No new features beyond what's listed.
- Read first:
  - `measurements/2026-12-12-big-swell.md` (from 8d-0);
  - `docs/batches/batch-simple8d-shoot-trim.md`;
  - the project docs `surf-engine-v2.md`, `found-2026-12-14.md` and `privacy-location.md` (copy them into `docs/design/`).
- **Report in under 20 lines:** leftovers first, then the truth-replay table, then a phone checklist.

## 0 · 8d-0 leftovers (do first)
1. **Status:** last commit, main = origin, and anything that changed since 4ac71d5.
2. **3/3b, satellite and rain tiles:** apply `docs/patches/p3.patch`. Run a browser audit (Playwright WebKit, phone size) for Clouds › Live and Rain at zoom 3/6/9, then the full gate. If it fails twice, park it again and say why.
3. **8d-0 section 5, false storm mode:** as written in `batch-simple8d0.md`.

## 1 · Surf: fix the 2× under-call (top priority)
Use the 8d-0 diagnosis. Then:
0. **Use the transform the buoy line already uses.** On 15 Dec at Sandbridge, the buoy line said "Cape Henry 8.9 ft 11 s ≈ 5.3 ft at this beach", and Surfline said 4–5. Our headline said 2–3 (from the beach model cell). So:
   - feed the **offshore handoff cell** (item 3) through that same buoy-to-beach function;
   - one function serves both the buoy line and the forecast;
   - write down what that function does in `docs/design/surf-transform.md`.
   - Komar (item 1) is the physics cross-check. On VB's wide, shallow shelf it runs high (≈ 7 ft vs the real 4–5), so add a shelf factor from the spot's slope, tuned on the replay table.
1. **Breaking height from physics (cross-check):** for each swell, Komar–Gaughan Hb = 0.39 · g^(1/5) · (T · H0²)^(2/5). Apply the facing and shadow window first (blocked directions removed, cos² spread). Add the swells by energy (square root of the sum of squares). Face range = Hb to 1.3 × Hb.
2. **Run each model through the beach step on its own, then combine.** No median of the offshore numbers. How far apart the models land = "models disagree".
3. **Handoff cell:** the offshore cell must be open water, deeper than half a wavelength, with a clear line to the spot. Never a cell inside a bay or touching land (check Bluff Beach, Bocas).
4. **Per-spot:** Sandbridge gets its own cell and facing, not the 1st St / Cape Henry number.
5. **One selector** feeds the headline, the week bars, the buoy "≈ at this beach" line, the "Big swell possible" alert and the chart. When a live buoy says "bigger than forecast", the next 6 h move toward the buoy.
6. **The chart y-axis scales to the data** (no 3 ft cap).
7. **Rating:**
   - Below about waist high at ≤ 10 s, cap the rating at Poor–fair unless the period is ≥ 12 s.
   - "Fun or better" / "Surf picks up" come from the rating (size, period and wind together), never size alone. They never show next to "blown out" or "choppy".
8. **Size words:** above head high, "Overhead · experienced only". Below thigh, "small · good for learning".
9. **Offshore wind chop:** hide wind sea that's blowing out to sea, or label it "blowing out to sea" (LBI Swell tile).
10. **Beach wind:** coastal spots use the nearest coastal station (Cape Henry, a buoy), not Oceana inland, and name it. One wordset: offshore / cross-offshore / cross / cross-onshore / onshore, with no second word on the same card.
- **Truth replay (the test):**

| Fixture | Expect |
|---|---|
| Nags Head buoy 6.6 ft @ 7 s, 14 Dec 9:24 AM | 7–8 ft at Outer Banks Pier (NWS 7–8) |
| Kitty Hawk, Mon–Tue 14–15 Dec | 5–7 ft (Surfline) |
| Bluff Beach, 13 Dec 4:39 PM | 5–7 ft at 9 s |
| Sandbridge, 13 Dec 9:37 AM | 0–1 ft |
| Sandbridge, 15 Dec 6–9 AM (Cape Henry 8.9 ft 11 s; Surfline 4–5) | 4–5 ft (update this row if the field photos say otherwise) |
| 1st St Jetty, 12 Dec 3:08 PM and 13 Dec 9:12 AM | 2–3 ft, Poor–fair |

  Pass = 5 of 6 inside the range, and none off by more than one size step.

## 2 · Shoot: Done → positions, and the trim
Exactly as in `batch-simple8d-shoot-trim.md`:
- never "0 positions";
- hide the weather layers and the extra toggles on the plan map (weather shows only as read-only chips that link to the weather map);
- an after-dark default and a night state;
- one Save offline.
- **Two maps, never combined.**

## 3 · Sky: one answer, and the overcast cap
1. **One sky-call selector** feeds the Home tile, the headline, WHY, More details, the Color map pages 1–3 and the calendar.
   - If page 2 says "no better spot", page 3 doesn't promote one ("No spot worth driving to tonight").
   - Pink patches on the color map only where a spot really scores higher, and that spot gets named.
2. **Overcast cap:** when low + mid cloud covers the sun's line (azimuth computed with suncalc) out to the horizon, and the satellite or station says overcast, the score is 1–2.
3. **Last 60 min before sunset or sunrise:** the live satellite and the station override the forecast, up or down.
4. **"Golden light · N min left"** only when the sun is expected to be visible; otherwise "Golden hour · sun behind cloud".
5. **Hide "Remind me"** when the call is Flat.
6. **Fixes left from before:**
   - the radius ranking;
   - one color window time;
   - the brown strip;
   - one title, one marker style;
   - underline only real links;
   - "Only a thin cloud band low on the horizon" instead of "No cloud to light".
- **Replay:** 9 Dec (overcast, expect 1–2), 11 Dec (fire, expect 4+), 12 Dec (3), 13 Dec (overcast, expect 1–2), 14 Dec NC pin (rain, expect 1).

## 4 · One-number sweep
Each value gets one selector and a test that every page shows the same thing:
- **Sky:** the sky word.
- **Sun times:** sunrise 7:08 vs 7:09, dark 5:17 vs 5:20.
- **Temperature:** the day's high, 67° in the header vs 68° in the 7-day.
- **Rain:**
  - The Now column shows rain when the station or radar says raining (not "35%").
  - "Rain in 51 min" is said once (the card or the tile, not both).
- **Wind and gusts:**
  - Find the "Gusts to 46 kt" vs NWS "45 mph" mismatch: units, or a real model difference.
  - If it's a real difference, the alert quotes NWS and our number names its source.
- **Fog:** "Fog possible" is never shown for a time that's passed, says "tomorrow" when it's tomorrow, and is never shown during heavy rain.
- **Tide:** the tide chip names its station. The fallback is Open-Meteo `sea_level_height_msl`, labeled "model tide · approx" (fixes "None here").
- **Satellite:** the label shows the frame time, not "Now".

## 5 · Privacy: what leaves the phone (before launch)
Per `privacy-location.md`:
1. **Audit:** list every outgoing request, its host, whether it carries coordinates (and how many decimals), and whether it goes through our edge function. Write it to `docs/privacy/requests.md`.
2. **Location gate:** one module is the only code allowed to put coordinates in a URL.
   - Weather snaps to a 0.02° cell center.
   - Waves use the offshore handoff cell.
   - Stations go by ID.
   - Everything goes through the edge function: it caches 5–10 min per cell and logs nothing.
3. **Build test:** it fails if any outgoing request carries more than 2 decimals of a coordinate, or reaches a weather, ocean, geocode or FAA host without going through the function. Map-tile URLs are exempt only when marked.
4. **Names:** share cards and Our record never show a house number. Use the nearest beach, pier or town. The Home header shows "near [town]", with the street on tap.
5. **About › "What leaves your phone":** one plain line per service.

## 6 · Storm-mode and alert wording
- **Storm mode only now or within 3 h** (thunder, heavy rain, wind over the blown-out line). Never from an advisory that starts tomorrow. Check this is done in 8d-0; if it was parked, do it here.
- **The alert detail line:** "Peak gust 9 kt · Cape Henry 9:30 AM" under an advisory that hasn't started reads like the advisory's gust. Make it "Now: gusts 9 kt", or drop it until the advisory starts. Never more than 2 facts per line, and never past the right edge.

## 7 · Drone tile: show the worst problem first
"Too windy · FAA approval also needed". Both shown, the worst one leads.

## Phone checklist (for the report)
- Outer Banks Pier, Kitty Hawk and Sandbridge surf numbers vs the replay table.
- Plan a shoot → Done shows positions; the plan map has no weather layers.
- An overcast evening: the Sky tile is Flat, and every sky page agrees.
- The weather page: the high matches everywhere; Now shows rain when it's raining.
- Debug › Requests: no coordinate with more than 2 decimals; every weather call goes through our server.
- A share card from an address pin shows a town or beach, not a house number.
