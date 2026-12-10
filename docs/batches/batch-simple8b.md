# Batch SIMPLE-8b · collecting (do not run yet)
Same rules as SIMPLE-8. Gets the redesigns SIMPLE-8 doesn't reach + new phone checks.

## 1 · 9 Dec 9:58 AM phone check
### 1.1 · Reload opened the shoot-planner map instead of home
- While SIMPLE-8 deployed, the app reloaded (service worker update) and landed on the Plan map (sun/shadow lines), not home.
- **Rule:** a reload or update always opens home on the last spot. Restore a deeper page only if the user was on it under 2 min ago AND it's a page they opened from home (not the planner). Test: open the planner → trigger an SW update → lands on home.

### 1.2 · The planner map looks like the old app
ScoutNGo started as a shoot planner and became an everything-outdoors app. The planner is still in the old style. Make it **the same map visually as the Weather map, different job**:
- the same dark-satellite basemap treatment, the same small dot + ring marker (not the white shield), the same top bar shape, the same bottom sheet + timeline anatomy (now → later, past dimmed, scale labels never clipped: "AM" and "1 P" are cut off at the ends);
- planner-only layers on top: sun line + shadow line, golden/blue hour bands on the timeline, the 3D/test flight button;
- the chip row (Golden 4:05p · wind · sky · tide) uses the SAME shared selectors as home (one wind number, one sky word);
- **PROTECT THE ENGINE (hard rule for 1.2):** this is a reskin only.
  - Do NOT touch the sun position, shadow, bearing, FOV, 3D / test flight, terrain or drone-limit code. Treat those folders as frozen.
  - Only change: basemap styling, marker component, top bar, bottom sheet / timeline, chip row data source.
  - Before any change: run and save the planner golden tests (Brew River calibration: south bank strong at midday; sun/shadow azimuths at 3 spots × 3 times; drone wind limits; 3D opens on Android). Same tests after; any number changes = revert.
  - Contact sheet before/after: 2D planner, sun + shadow lines, golden-hour timeline, 3D view, drone panel.
  - If the reskin needs anything from inside the engine, stop and park it as a patch with a note.
- Known engine issues (3D on iPhone memory, God rays after sunset) stay separate fixes, one at a time, never bundled with the reskin.
- full planner review = stage 2 "Plan a shoot". Waiting on Jwilly's walkthrough screenshots of the whole planner flow.

### 1.3 · Shoot / Drone home modes (10:02–10:06 AM) · NO NEW PAGES
Feature freeze holds: home modes only arrange tiles that already exist. Nothing new gets built here.
- The picker works (multi-select Shoot + Drone → Weather, Sky, Drone, Wind). Empty space below the tiles is fine; don't pad it.
- **Shoot mode has no way into the planner from home.** Add ONE existing entry: a "Plan a shoot" button under the tiles that opens the existing planner (same as Map → planner today). No new screen.
- **The Sky tile in Shoot mode** adds the golden hour time already used by the planner chip ("Golden 4:05p"): one more line, same tile.
- **Tide tile** shows in Shoot mode too (existing tile), with the reflections window once 4.10 lands.
- **"Your plans":** only if the planner already saves plans on the phone; then list them under the button, opening the existing saved-plan view. If it doesn't save plans today, skip it (post-launch idea, not built now).
- Remove the mode pill (SHOOT FIRST / DRONE FIRST), same rule as 3.1. The "Home: … change in Settings" toast is covered by 3.1 (3 s, once).
- Mockup shoot_A.png is direction only; where it shows something that doesn't exist yet, don't build it.

### 1.4 · Surf words: "Poor" reads wrong when it's glassy (10:10 AM)
- Sandbridge cam 10:10: glassy, small shorebreak, about ankle to knee. Ours: "1–2 ft · Poor–fair · ankle to knee · Calm · glassy".
- **Split the rating into its two reasons:** size and surface. The quality word must say WHY: "Poor · too small, but glassy" / "Fair · good size, choppy" / "Good". Computed in code from the same inputs as the score (size band + wind/surface state).
- **Size header must match the body word:** "ankle to knee" is under 1.5 ft; the header can't say 1–2 ft (4.13 over-call). Use the same beach estimate for both. Truth 9 Dec 10:10: ankle–knee, glassy = size word HIT, header number MISS.
- **"Tuesday is the pick: 1–2 ft, Poor-Fair"** when today is the same 1–2 Poor-Fair breaks the no-"Best"-when-alike rule (landed in f565818 for the week chart only). Apply it to the summary sentence too: no pick unless a day is at least one quality step or 1 ft better.
- Bar colors on the 24 h chart look muddy (olive/brown) vs the legend's yellow/orange. Use the exact legend colors.

### 1.5 · Saved plans: keep them safe without us holding anything
Plans stay on the phone only (correct). The risk is losing them. Fix with what the phone and the user already own:
1. **Ask the browser to keep the data:** call navigator.storage.persist() on first save. iPhone note: Safari wipes a site's stored data after 7 days of Safari use without visiting it; the installed home screen app is exempt. So after the first saved plan, show once: "Add ScoutNGo to your Home Screen so your plans stay put."
2. **Back up to a file:** Settings › Plans › "Back up plans" exports one .json file through the share sheet (Files / iCloud Drive / Google Drive / AirDrop / email). "Restore" imports it and merges. Their cloud, not ours.
3. **Share link with the plan inside it:** the plan goes in the part of the URL after # (the browser never sends that part to our server). Text it to yourself or a client; opening it restores the plan. Satellite screenshots stay out of the link (too big); the plan keeps the spot, time, lens, positions.
4. **Add to calendar** (same .ics as alerts option 3) with the share link in the notes, so the plan also lives in their own synced calendar.
5. A quiet nudge after 5+ plans with no backup in 30 days: "5 plans only on this phone · Back up". Tracked on the phone only.
- These reuse what's already planned (calendar .ics, share card); no accounts, no server storage.

### 1.6 · Menu stays the same for every mode (decided 9 Dec)
- The ☰ menu does NOT change with Surf / Shoot / Drone / Weather picks. Same items, same order for everyone. Home is what adapts; the menu is the fixed map of the whole app.
- Testers get asked which menu items they never opened; cut or move after that, not before.

### 1.7 · UV, feels-like, now temp vs Apple (12:09 PM)
| | Ours | Apple |
|---|---|---|
| Now | 51° | 55° |
| Feels like | 46° | 52° |
| UV | 3 "moderate till 1 PM" | 2 Low, peak 2 at noon, "low all day" |
- **UV:** December at 36.8°N under thick cloud is a 2 day; a 3 means we're probably reading Open-Meteo's clear-sky UV (uv_index_clear_sky) or the highest model, not the cloud-adjusted uv_index. Use the cloud-adjusted value, median of models, show the day's peak + time ("2 Low · peak at noon"). Compare to EPA's daily UV forecast for the ZIP in the Our record log.
- **Feels like:** use the NWS rules, computed in code: wind chill only at ≤50°F with wind ≥3 mph; heat index only at ≥80°F; otherwise feels like = the air temperature. (46° at 51° air with 5 kt wind is Open-Meteo's apparent temperature formula, which runs cold; US users expect NWS.)
- **Now temp 51° vs Apple 55°:** this morning we were 10° warm, now 4° cool. Check whether 4.1 (now from the station) landed; if it did, log the KNTU reading at 12:09 next to both.
- "high, at KNTU" on the Cloud tile: station ID in main text (3.4 shorthand rule): say "high cloud · Oceana station".

### 1.8 · UV from the official source (no guessing)
- Use the **EPA / National Weather Service UV forecast**: free, public, no key: `https://data.epa.gov/efservice/getEnvirofactsUVHOURLY/ZIP/{zip}/JSON` (hourly) and the daily endpoint (peak + UV alert). It's the NWS model: ozone, cloud transmission, aerosols, elevation.
- US spots: ZIP from the reverse geocode we already do (rounded, through our /api cache, cached 1 h per ZIP). Show "2 Low · peak 2 at noon · NWS".
- Outside the US (or ZIP not found): Open-Meteo's cloud-adjusted uv_index (not clear-sky), labeled "estimate".
- Our record: log our UV vs EPA daily peak; no measured UV station near VB, so EPA is the reference.

### 1.9 · Weather map: one 7-day timeline for every layer (mockup map7b_both.png; map7_both.png is the rejected day-chip version)
- Rain layer plays like Wind and Clouds: **past 2 h real radar → nowcast → forecast rain out to 7 days** (hourly to +48 h, 3-hourly after).
- The map + readout say which it is: green "RADAR 1:10 PM" tag for real radar, blue "FORECAST" tag for model rain. Forecast rain drawn in a different tint (blue) than radar (green scale) so nobody mistakes a forecast for radar.
- Bottom sheet anatomy (same for Wind / Rain / Clouds):
  1. Layer switch + play button.
  2. One-line readout for the marker at the scrubbed time ("Light rain · 0.04 in/h" / "Dry here · rain stays south") + small line ("Thu 6 AM · most forecasts agree").
  3. **Scrolling tape, not day chips (decided):** the playhead stays fixed in the center; the user drags the strip under it through all 7 days continuously (momentum scroll, snaps to 10 min). Instrument look: hour ticks, longer ticks + labels every 6 h, dashed day lines with "THU 10" labels, thin baseline grid, bars per hour for this spot (rain amount / wind speed / cloud %), past radar part hatched green, "now" marked under the tape. Tabular numerals.
  4. Time readout top right: "THU 6:10A" big + "+17 h" small, with the RADAR / FORECAST tag above it.
  5. **Week minimap** under the tape: the whole 7 days as a thin sparkline with a box showing the visible window; drag the box or tap anywhere to jump.
  6. Legend light → heavy, small.
- Forecast rain grid: reuse the same grid engine the Wind and Clouds layers use (Open-Meteo precipitation on the same points, through /api cache). If it costs too many Open-Meteo calls, cap at +72 h and say so in the report.
- Marker: the small dot + ring from 3.3, not the white shield.
- **Map is the priority (9 Dec 1:27 PM):** the bottom sheet must not cover half the map. Five layouts in map5_all.png (A Apple-simple bar · B chips top + thin tape · C collapsed pill · D right rail · E answer on the map, tape only). Choice pending; recommendation E. Whatever is chosen: controls take under 15% of the screen, layer switch is one tap, the tape is the only time control.
- **DECIDED 9 Dec 1:33 PM: range buttons, not a tape.** Mockup map3r.png. Layout E (map first, layer chips on top, answer bubble on the marker) + one compact bottom card:
  - play · big time ("Thu 6:00a") · tag under it (green "RADAR · LIVE" / blue "FORECAST");
  - range switch **Live · 24 h · 3 days** (like The Weather Channel's 6/24/72 h, all free): Live = past 2 h real radar + next hour nowcast; 24 h and 3 days = forecast rain from the model grid. 3 days is the max (keeps Open-Meteo calls sane);
  - one simple slider with 4–5 labeled ticks for the chosen range. Bar color green for radar, blue for forecast.
  - Same card for Wind and Clouds (Live = now/observed where we have it).
  - The scrolling tape (map7b) and day chips (map7) are dropped.
  - **Wind and Clouds use the same card** (mockup map3w.png). Marker bubble in plain words: Wind "6 kt from the N · gusts 7 · cross-shore" (never "g7"); Clouds "Overcast · high + mid cloud · sun hidden" instead of "100% cloud · low 4% · mid 100% · high 100%". Live tag = "STATION · LIVE" for wind, "SATELLITE · LIVE" for clouds.
  - Drop the old big readout card on the left of the marker and the "Map | Charts" pill on the map (Charts lives on the Wind page, 4.12).
  - Size: this is a UI rework of the existing map. Only new data piece = the forecast rain grid for 24 h / 3 days (reuses the wind/cloud grid engine).
- **BUG (1:34 PM):** map readout said "6 kt N · onshore" at Virginia Beach. The oceanfront faces about east, so a north wind is cross-shore (side-shore), not onshore. Same beach-angle code as the Wind page's At the beach card; add a test: VB + N wind = cross-shore, VB + E = onshore, VB + W = offshore.
  - **DECIDED 9 Dec 1:40 PM. Wind layer, Windy-style (mockup map3x.png):** the map is tinted by wind speed (purple-blue calm → teal → green → yellow → orange → red → violet 35+ kt), with the moving white flow lines on top, so you see speed AND direction at a glance. A kt color scale (0 · 5 · 10 · 15 · 20 · 25 · 30 · 35+) sits inside the bottom card, wind layer only. Coastline and labels stay readable over the color (thin white outline).
  - **Rain layer:** clouds drawn faint underneath the rain (like The Weather Channel's "Radar and Clouds"), so dry-but-grey vs clear is visible. Rain scale light → heavy in the card.
  - Clouds layer unchanged: the satellite/forecast cloud picture, no extra scale.

### 1.10 · 9 Dec 4:33–5:13 PM phone check
- **Pixelated home background:** the moving sky backdrop shows hard horizontal bands and blocky edges (low-res cloud grid drawn without smoothing, same cause as the grey square on the cloud map). Not a style. Fix: draw it from a blurred/upscaled field (or a soft gradient from the sky word) with no visible tile edges; test at 390 and 412 wide.
- **A different-colored band under the app at the bottom** (behind the home indicator) on every home mode. Paint the safe area the same as the page background.
- **Weather-first page:** the hero block has hard square edges and stops in a straight line mid-screen; hourly icons are solid black on dark (3.1/4.3, queued in the running batch); 7-day half width (4.3, queued).
- **Sunset truth 9 Dec:** called "A little ●●○○○ · could go 1–3" at 4:33. Reality: solid overcast, no color (photo ~5:10) = Flat. Exact MISS, within the range. Log it.
- **Sky page contradicts itself:** the big word "A little" and "thin high cloud" vs WHY "Clouds at all 3 levels · not expected to light." When the why says it won't light, the word can't be above Flat. One rule decides both.
- **Surf tile (Everything home):** the "2 ft" scale label floats far above flat bars (big empty gap); bars start "Thu 7a" with no note that today is dark. Put the scale label on the axis, and say "tomorrow" above the bars when today's light is over.
- Cams tile on Sky: "I-264 / Median / Berkley Bridge Control House" wraps to 3 lines; truncate to one line.

### 1.11 · 9 Dec 5:58–6:01 PM phone check
- **Temp truth 5:58:** Apple 50°, The Weather Channel 52°, ours 51° (Norfolk station 5:51) = HIT. Highs/lows: Apple 56/33, TWC 52/45, ours 54/36 (fine).
- **Rain:** TWC radar showed rain over VB at 5:58 ("next hour 69%, ending ~6:45"). Ours: "Showers nearby, moving NE" but the 6p hour says rain 0% and no rain icons. When the nowcast/radar has rain over the spot, the hour strip shows it (4.8 rule; check it landed). Truth: did it rain ~6 PM? (Jwilly to log.)
- **Search goes off screen:** when results scroll, the search box scrolls away and the list runs up under the status bar. Keep the search box + close button pinned at the top (sticky, below the safe area); only the results scroll under it.
- **Search ranking:** "Zekes" put Zekes Island NC and three Latvian villages above Zeke's restaurant 8 mi away (buried in a Businesses section at the bottom). "Taste" showed French hamlets. Fix: ONE list sorted by match quality + distance from the current spot (computed on the phone); anything under 50 mi first; the Towns/Places/Businesses type becomes a small label on each row, not separate sections. Show 8 rows, then "More".
- **Weather page:** "near Norfolk" printed twice (header + hero). Keep the header only.
- Surf tile "10 s at 44099": station ID in main text (3.4): "10 s · Cape Henry buoy".

## 0 · Carry-over from SIMPLE-8 (do first)
1. (Landed overnight 3836e06: 3.1+4.3, 4.8/4.9, 4.12, 3.4 leftovers, map Back.) Still parked: Our record workflow, land after Jwilly reviews.
2. **Wind one-number bug:** at the pier fixture the Wind page's big word and Now row say 25 kt while the 24 h line and the height grid's ground cell start at 10 kt (the line's first hour is leaned to Oceana airport's 7 kt; the big word isn't). Find the cause; every "now" wind on every screen comes from the same leaned value. Add a test: big word == line's first point == ground cell == home tile.

### 1.12 · 10 Dec 8:47–9:02 AM fresh-install test (after the overnight run)
**First run (do first in 8b, these are regressions):**
- **The "What do you do outside?" picker is gone on a fresh install.** Order must be: picker → "Where do you go outside?" → home. Test from a wiped install, both Safari tab and installed app.
- **"Use my location once" does nothing in the installed app.** In a Safari tab it correctly says location is off for Safari websites (that's the phone's setting). In the installed app there's no prompt and no message. On tap: show "Finding you…", call the location request directly inside the tap, and after 10 s or a denial show the exact fix in one line (Settings › Privacy & Security › Location Services › Safari Websites › While Using). Never a silent nothing.
- **"Tap any tile for the full picture"** shows as a pill pushing the home tiles down. Make it a first-run-only tip at the top with an ×; gone after the first tile tap, the ×, or 6 s. Never again after that.

**Find a spot:**
- Search box at the TOP of Find a spot (above Nearby / Your spots), pinned. Typing must never push the box or the dropdown off screen or under the status bar (right now the field is mid-page and results slide under the clock). Results replace Nearby while typing.
- Two curated spots are both called "Virginia Beach" (one at Croatan, one at North End). Give every curated spot a unique name ("Croatan", "North End", "Oceanfront").
- (1.11 ranking fix still applies: one list, nearby first.)

**Numbers that disagree (one-number rule):**
- Temperature: home 47° "Oceana · 7:56", Weather page 46° "Fentress station · 7:58", same minute. Both screens must use the same station and value. Lows differ too (L46 vs L45).
- Rain: home 10a = 9%, Weather page 10a = 33%; page "Now 17%" but Today 100%. One rain series for both.
- Sky word "Overcast · forecast" next to a station temperature reads like a disclaimer. Drop "· forecast".
- Home rain line still has the stray blue dashed mark before "Rain starts ~10:15 AM" (4.8 said remove).

**Surf (flat day, Surfline observed 1–2 ft knee–thigh, Very poor; cams near flat and glassy):**
- Size: HIT. Quality: ours Poor–fair vs Very poor = MISS (two steps kind). Rule: under 2 ft the best possible is Poor; "Poor–fair" needs ≥2 ft or ≥10 s with real size.
- The yellow "Clean now · until 12 PM · 1–2 ft" banner on home hypes a flat day. Show it only when quality ≥ Fair.
- Buoy tile: "≈ 1.5 ft at this beach · bigger than forecast" while the forecast says 1–2 ft. 1.5 is inside 1–2 → "matches the forecast". The 1.2 rule regressed; add the test back.
- Wind tile "Calm · offshore": under 5 kt don't claim a side; "Calm · light W".
- Swell tile has a big empty bottom half; Buoy tile title wraps to 2 lines ("BUOY · CAPE HENRY"). Tighten both.
- "Tuesday is the pick: 3–4 ft, Fair" next to "possible bigger swell · models disagree · low confidence": when confidence is low, say "maybe Tuesday".

**Tide:**
- The "clean surf 8a–12p" label sits on top of "7:57a · 3.7 ft" and the axis "4". Move the window label inside the band, below the curve labels.
- Don't show the clean-surf band or the "Surf" good window when surf is under 2 ft / Poor or worse (it was flat today).
- Low-tide reflections icon: replace the aperture with a mirror/reflection icon (a shape above a horizon line with its faded reflection below).

**Wind:**
- The map still has the big readout box + big square pin: that's the 8b map redesign (1.9), not done yet.
- Charts: every row says "Calm —" to 6p while the chart climbs to 13 kt after midnight. Rows show the number small even when calm ("Calm · 3 kt W"); the list covers the full 24 h or ends with "Builds to 13 kt from the W after 2 AM".
- Map readout says Cape Henry 6 kt while Charts says Calm (4 kt). Calm is decided from the same "now" value everywhere.

**Home:** drone tile's "7p" label is clipped at the bottom edge.

**Weather:** looks good. Background still blocky (1.10).

**Parked for the Plan a shoot / drone stage (not 8b):** Test flight's "Real" sky is sunny on an overcast day (should follow cloud cover); landing shows two pop-ups; after landing, offer one choice: "See your flight" (track + stats) or "Back to the drone view".

## Run result (10 Dec ~09:45–16:47)
- Landed: 0263fc4 docs · 08bde0b first run (picker, location feedback, tip) · 4d2ac30 one wind/temp/rain number, calm rows, onshore · 9d87e3b flat-day surf/tide, buoy wording, reflection icon · f052876 Find a spot · 623aa20 backdrop, safe area, Sky Flat rule, UV (NWS by ZIP), NWS feels-like · 50e88f3 surf words.
- Parked: 1.5 plan backup (gesture audit failed alone → likely real, App.tsx/Saved drawer) · 1.3 Shoot home (3 home-fit problems at 390×664) · 1.2 planner reskin (engine untouched, golden tests identical; buildings audit fails on dark ground) · drone "7p" not reproducible.
- Decisions (10 Dec): extra first-run tap OK · N wind at VB "cross-offshore" OK if computed from the beach angle · temp station stays put while fresh (no flicker) OK · rain: EACH hour shows its own rain icon + % when that hour has rain (not only the first hour) · Weather page: the header spot name stays tappable to change spot (chevron) · search beyond 50 mi old order OK · spot renames only where names collide, and the new name must match the coordinates (an "Oahu" spot only becomes "Pipeline" if it sits at Pipeline; otherwise "Oahu North Shore") · UV ZIP lookup: cache the ZIP per spot on the phone so it's looked up once per spot, not per session · 1.2 planner: no dark ground at building zoom.
