# Batch SIMPLE-7 · Mon 7 Dec · FIX/FINISH ONLY · unattended

**Same rules as before:**
- orchestrator; one commit per piece; full gate with a 45-min limit, one gate at a time, no agents running alongside a gate; push after each; two strikes parks that piece as a patch;
- hard stop at 8 h;
- contact sheets at 390×844, 390×664, 412×915;
- hide, don't delete; model proposes, code computes; nothing about the user leaves the phone; no ads, ever.

Mockups to copy into docs/mockups/simple7/: wx_A.png (chosen), all.png (reference).

## Section 0 · Leftovers from SIMPLE-6 run 5 (ff345d0)
1. **H7 cold speed** (now 4.73 s on slow 4G, target ≤ 2.5 s):
   - take the airport station list and the time-zone lookup off the boot path (lazy/after first paint);
   - split App.tsx so the home loads only its own code; boot JS < 150 KB gzipped;
   - add the speed budget to the gate (cold ≤ 2.5 s, warm ≤ 1 s, median of 3).
   - Report before/after.
2. **H9 threshold:** 15 kt cloud-deck motion (20 kt was arbitrary; 6 Dec should fire by ~4:15). Recheck that 4 Dec doesn't fire.
3. E2 one Wind page (Map + Charts), D3 one Tide page.
4. E4.1–4.3 + E4.5 (rest of the Sky simplification), D1.3 "Calm · offshore", D1.5 airspace grid-line wording.
5. D2 Test flight on Drone › Preflight.
6. Find a spot Back lag / Android sliver: not reproduced. Close it; Jwilly re-tests on the phone.

## Section 1 · W1 · Weather page = mockup A "Sky Glass" (chosen 7 Dec)
This replaces the current Weather page AND the "Just weather" home (H1). Other personas reach it from the Weather tile. One page, one component.

**Live outside background (the signature):**
- Full-bleed, behind everything: a drawn sky that matches the real conditions and time. No photos, no AI images.
- **Computed from:** sun altitude (suncalc) for time of day: night / blue hour / golden / day. Current condition + cloud cover % + precip type + wind speed come from the same weather object as the numbers.
- **Layers:**
  1. a sky gradient by sun altitude (deep navy at night → blue/violet at blue hour → warm at golden → blue by day; greyed by cloud cover);
  2. drawn cloud shapes whose amount follows the cloud cover %, drifting with the wind direction and speed;
  3. rain/drizzle streaks or snow when precip is falling now (none otherwise);
  4. stars at night only when the sky is clear; a fog veil when fog is observed (G8 rule);
  5. a sun/moon glow at the real azimuth side when it's visible.
- **Performance:** one canvas or CSS layer, ≤ 2 ms per frame, paused when the tab is hidden. A static frame on reduce-motion and on low-power devices. It never delays first paint: draw the gradient instantly, add motion after data lands.
- **Readability:** cards are glass (blur + 25–30% dark tint); text contrast ≥ 4.5:1 on every background state. Test 6 states: clear day, overcast, rain, golden hour, clear night, fog.

**Layout, top to bottom (match wx_A.png):**
1. Spot name (tap = spot picker), big thin temp, a condition line, H/L.
2. **Summary card:** one or two plain sentences built in code from the data ("Shower around 10 AM, then sun by 2 PM. Gusts to 34 mph this morning. Much colder tomorrow: 51°."), then the swipeable 48 h hourly strip (icon, rain %, temp, sunset marker inside).
   - Past rain is stated honestly: "Rain ended · clear now". Never "Clear" alone when ≥ 0.1" fell in the last 3 h.
3. **7-day:** icon + rain %, low, a colored range bar scaled to the week's min/max with a dot for now on today, high.
4. **Radar card:** live frame, "rain 12 mi NW · moving NE", tap → Weather map on Radar (latest frame).
5. **Tile grid, 2 columns:**
   - Wind (compass with the arrow pointing where the wind blows toward, speed in the center, "from SW · gusts · easing to…");
   - Feels like (+ why, + vs normal);
   - Sunset (arc + times + the 5-step color dots);
   - Rain (last 6 h + what's next);
   - UV (scale bar);
   - Humidity (+ dew point line);
   - Visibility;
   - Moon (drawn phase, %, rise/set, full in N days).
   - Tap any tile → its detail (existing pages), never the planner.
6. Footer: "No ads. No account. Your spots stay on your phone." plus "How we got this ›".

**Units** follow Settings (kt/mph/km/h, °F/°C).

**Tests:** a fresh profile → Just weather → this page as home; the Weather tile from other personas → the same page; 6 background states pass contrast; first number ≤ 2.5 s cold; no ad/upsell text (H1 test).

## Leftovers
List anything unfinished at the top of the report. Short report.

## Section 2 · Field findings, Mon 7 Dec (priority order)

### S2.1 · Fails on cellular (TOP, again)
**Evidence:** 12:51 PM on 5G, near Norfolk: every tile showed "Could not reach the weather service". 1:54 PM on Wi-Fi: Sky said "Weather service busy, retrying in 1 min", and the Weather/Wind/Surf tiles were skeletons.

**Likely cause:** carriers put thousands of phones behind one shared IP (CGNAT), so Open-Meteo's free per-IP limit returns 429 for everyone on that carrier.

**Fixes:**
- Every forecast call goes through /api/home and its sibling edge routes, never straight from the phone. They're cached by rounded cell (5–10 min) so we call Open-Meteo once per cell, not once per phone.
- Fallback: NWS for US temp/wind/rain, NOAA for tides.
- The server logs nothing.
- Prove it with a LIVE test that simulates 50 phones on one IP. Log the real cause in the causes doc.
- Decide whether we need an Open-Meteo API key (cost) or a self-hosted instance. Write the options; don't buy anything.

### S2.2 · The surf call is too small (accuracy)
**Evidence, 7 Dec at Sandbridge:**

| | Ours | Surfline | Buoy 44099 |
|---|---|---|---|
| Today | 1–2 ft Poor, "swell 0.3 ft 11 s E" | 2–3 ft Poor–Fair, primary swell 3.9 ft 7 s SSE | 4.9 ft 8 s SE |
| Tue | 0–1 ft | 3–4 ft+ at 10:42 AM, revised to 0–1 ft (N windswell, 1–2 ft overnight) by 4:38 PM | |

- Our own chart said the buoy was above the forecast range.
- **Cause (to confirm):** the 8 s SE energy is labeled "wind waves" and left out of surf height. On the East Coast, 6–9 s groundswell/windswell is the surf.

**Fixes:**
- Surf height comes from all partitions with period ≥ 6 s, aimed at the beach (beach-facing angle).
- Correct with a live buoy when the buoy disagrees by more than 1 ft.
- Rename "wind waves" → "short-period swell" when it's 6 s or more.
- Fixture: 7 Dec Sandbridge (target 2–3 ft). Tue 8 Dec is NOT a fixture: Surfline itself moved from 3–4 to 0–1, so our 0–1 now agrees. The mockup's "Tuesday 3–4 ft" line is example text only. Log forecast vs Surfline vs buoy in run-queue for 7 days.

### S2.3 · Surf page = mockup surf_A.png (same Sky Glass style as W1)
**One answer on top:** spot, big size, a 5-step quality bar, the quality word + body height, then the swell/wind line.

**Below it:**
1. **Summary card:** one plain sentence plus the pick day. Then the next 24 h bars with a y-axis (0/1/2/3 ft), bars colored by quality, daylight shaded, a now line, 3-hour ticks. The tide curve under it with labeled high/low, then the color legend.
2. **7 days:** range bars on a 0/2/4 ft axis, colored by quality, the best day outlined, size under each.
3. **Wind tile:** coastline (land/sea) with the arrow pointing where the wind blows toward, plus "offshore · onshore by 6 PM".
4. **Swell tile:** up to 3 partitions with arrows; the top one drives the call.
5. **Buoy tile:** the reading, "≈ X ft at this beach", and whether it matches the forecast.
6. **Water tile:** temp + wetsuit.
7. **Cams list:** name · owner · free/paid · faces · distance ↗. One tap opens the owner's site. **Remove the little horizon line drawing** (confusing).
8. **"How was it?"** with 5 colors.

**Quality colors, the same everywhere** (home tile, week, map): 1 Very poor red, 2 Poor orange, 3 Poor–fair yellow, 4 Fair green, 5 Good blue.

The drawn background follows the conditions (ocean tones by day, as in the mockup).

### S2.4 · Buoys tab says the same number twice
The header and the card both said 4.9 ft. Show the header once ("Cape Henry 4.9 ft · ≈ 2.3 ft at this beach"), then the map and the list.

### S2.5 · Contradictions between surf words
- Sandbridge: "Choppy · cross-offshore" on the Surf page while home said "offshore".
- "clean 8a–9a" next to "BEST 10a–12p".
- 11 kt offshore labeled "choppy".
- **Fix:** one surf object feeds every place. Offshore ≤ 15 kt is never "choppy". The best window must sit inside or match the clean window.

### S2.6 · Home tiles
- Drone tile: "28 kt" over "28 kt at 400 ft" says the same thing twice. Use "28 kt at 400 ft" once. The mini chart needs a y-scale and, when a drone is set, the limit line. With no drone, no empty chart area.
- The surf tile was grey at 10:42 and 1:54 (before D1 deployed). Confirm the colors show now.
- Rain banner: "RAIN IN 6 M" → "Rain in 6 min".
- Skeleton states ("The hours didn't load", "— · H— L—", grey bars) must show the last saved numbers instead, with the single top line (S0 rule).

### S2.7 · "How we got this" leaks code
It shows "(src/core/nowcast.ts)". No file paths in user text; plain words only.

### S2.8 · License (DECISION FOR JWILLY, don't change yet)
Data & credits says MIT. Earlier advice: AGPL stops someone from taking the code closed. Note it in the decisions doc and leave it as is until Jwilly decides.

### S2.9 · Sunset 7 Dec, 4:44–4:48 PM near Norfolk (field truth)
- **The sky:** mostly clear blue with a few spreading contrail streaks, lit cream/peach low in the WSW; a clean gradient at the horizon. Grade ≈ 2 "A little".
- **The app:** "Some color ●●●○○ could go 2–4": acceptable. BUT:
  1. **"overcast now"** on the Sky tile chip was wrong. Same rule as A1/H13: "Now" comes from satellite + a METAR ≤ 45 min old; never from a model cloud % alone. Spreading contrails/thin cirrus count as "thin high cloud", never "overcast".
  2. **"peak ~5:08–5:18"** sits OUTSIDE the computed color window (4:47–5:08), and inside blue hour. Peak must fall inside the color window (typically 5–15 min after sunset).
  3. **Home background was grey at sunset** with Weather "Partly cloudy". The warm golden/sunset gradient (d8b3850) has to win during golden hour → color window, toned down by cloud cover, never replaced by grey. Use the same sky engine as W1 (sun altitude first, clouds second), so home and the Weather page always match.
- Log in the run-queue: forecast 3 (range 2–4) vs observed 2.
- **4:20–4:41 PM, VB oceanfront cams (24th St, 15th St Pier):** a pink/peach band over the ocean to the EAST, from about 10 minutes before sunset through blue hour. This is the anti-twilight arch (Belt of Venus): the sun lighting the sky opposite it. It was better than the WSW view inland. So the "pink ENE behind you" idea is REAL; it was just mislabeled earlier.
  - **Keep it as its own line** (never in the headline's subline): "Pink over the ocean to the E · 4:35–5:05".
  - **Computed, never guessed:** sun altitude between +2° and −6°, low cloud < 30% toward the east (satellite), and the spot faces east (beach angle).
  - Show it on the Sky page and as a chip on the Sky tile for east-facing beaches.
  - **DON'T BUILD A SECOND ENGINE.** "Color tonight" (the best-spot map) already called it right at 4:53: "Best: Rudee Inlet · 10 mi E · Good · patch overhead · faces away from the sun · color 4:41–5:03", with VB Pier #2 and First Landing #3. Reuse that computation for the line above.
  - **Surface it where people look:** when the best spot nearby beats the current spot by ≥ 1 step, the home Sky tile and Sky › Sunset add one line: "Better at Rudee Inlet · 10 mi E · Good ›" (tap → Color tonight). Tonight: Norfolk "Some color" vs Rudee "Good" → it shows.
  - Log as a HIT in the run-queue: Color tonight's 7 Dec pick (Rudee/VB Pier, E-facing, 4:41–5:03) matched the cams.
  - Fixture: 7 Dec VB oceanfront, must fire; 4 Dec (deck overhead) must not.
- **Surf check:** Surfline VB Pier at 4:50 said 1–2 ft knee–thigh, swell 2.7 ft 8 s SE. Our VB 1–2 ft agrees; the Sandbridge under-call (S2.2) still stands.

### S2.10 · Sky page = mockup sky_A.png (Sunset/Sunrise) + sky_night_A.png (Night), same Sky Glass style
- **Sunset/Sunrise tab:**
  1. big call word + 5 dots, "Peak ~4:55 · look WSW", range + cloud type;
  2. **the "Color tonight" map as the hero card** (best nearby spot, Good badge, numbered spots, pink glow, sun line, "Pink over the ocean behind you · 4:41–5:03", radius chips, Go ›). The separate Color tonight page becomes this card (tap = full screen);
  3. "The light" timeline (golden → sunset → blue → dark, with a peak marker);
  4. 2×2 tiles: Why · Call today (2p/now dots) · Moon · Cams;
  5. "How was it?" 5 dots.
- Move into "More details": the long cloud lines, the cross-section drawing, the station rows.
- **Night tab:** a starry header with one answer ("Darkest sky · new moon · stars after 6:15"), a "Next moment" card (biggest upcoming moon event + Plan ›), a 2-week moon strip, 2×2 tiles (Dark nights · Meteors · Milky Way · Full moon).
- **Now tab:** the same style: one word + one line, the clouds/moving rows, cams. "Rare light" only when it fires.
- **Home Sky tile:** add "Better at Rudee Inlet · Good ›" when the best spot beats the current spot by ≥ 1 step.

### S2.11 · Sunset 7 Dec, ~4:55–5:00 PM, near Norfolk (afterglow, field truth)
- **The sky:** after sunset, thin streaks and contrails lit pink/orange, with a strong orange band on the WSW horizon. Grade ≈ 3–4. The app said 3 ("Some color"), so it's a HIT. The same evening gave the Belt of Venus pink over the ocean to the E at VB.
- **Clouds map at 5:02 said "100% cloud · high 100%"** while the sky was mostly blue with thin cirrus/contrails. Model "high cloud %" means thin cirrus, not a covered sky.
  - Label high-only cover as "Thin high cloud · sky shows through", never "100% cloud".
  - Draw high cloud lighter on the map.
  - The hourly bar chart has missing hours (dashes at 1–5 PM and 10 PM): fill the gaps or mark them "no data".
