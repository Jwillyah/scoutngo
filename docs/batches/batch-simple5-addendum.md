# SIMPLE-5 addendum · Fri 4 Dec 5:01 PM field truth · fold into S0 and S1

## A1 · Sky call MISS, 4 Dec sunset, near Norfolk (add to S1, make it a fixture)
- **What happened.** The app went from Possible (4:02, 4:24) to **Likely**. At 5:01 it showed a yellow **"COLOR ON NOW · Sunset color likely 4:47 PM · look WSW"** banner.
- **What the sky did.** A solid mid/low deck to the WSW and overhead, moving fast. The only clearing was to the **ENE**, behind the viewer. No color at all, straight to grey blue hour. Photos are in Jwilly's 4:26 and 5:01 sets.
- **The repeat.** Same failure as 30 Nov: a fast-cloud day called too high.
- **Rules:**
  1. **Likely needs a gap toward the sun.** It requires computed low-angle clearing within ±30° of the sun's azimuth (here ≈ 243°), from satellite/advection, at the call time. Clearing on the opposite side never counts toward Likely.
  2. **No late upgrades.** Never upgrade Possible → Likely within 60 min of sunset unless that gap was confirmed in the last 30 min. Find out why it flipped at about 4:45 and write it in simple5-causes.md.
  3. **"Color on now" can't be measured directly.** Show it only when the call is ≥ Likely AND the gap toward the sun is confirmed in the last 30 min. Otherwise show "Sunset window now · color unlikely".
  4. **The banner never shows a time that has passed as if it's upcoming.** At 5:01 it said "likely 4:47 PM".

## A2 · The "look" direction (add to S1)
- At 4:02 and 4:24 the tile said "look ENE"; at 5:01 it said "look WSW".
- "look" ALWAYS means the sun's azimuth at sunset/sunrise, computed with suncalc.
- If the app wants to mention clearing somewhere else, it says so in plain words: "clearing to the ENE (behind you)".
- Find what produced "ENE" and fix it at the source.

## A3 · Refresh still failing at 5:01 PM on Wi-Fi (evidence for S0)
- Sky and Surf said "38 min ago · couldn't refresh"; Wind, Tide and Fish said "1 min ago · couldn't refresh". "Couldn't refresh" showed on data that was 1 min old.
- The Wind tile lost the numbers under its arrows.

## A4 · Offline forecast (add to S0.8; this is presentation of saved data, not a new feature)
- **Save what we already fetch:** the hourly forecast (7 days) plus the tide predictions (30 days).
- **Offline, the home screen keeps moving.** The forecast hour advances with the clock from the saved data. Sun, moon and tide are computed live.
- **Label it:** "Forecast from 4:02 PM · may have changed".
- **It fades with age:**
  - after 24 h, values dim and the label stays;
  - after 72 h, only sun/moon/tide are shown up front and the saved forecast sits behind a tap ("Old forecast · 3 days").
- **Radar:**
  - Never show saved radar as if it were live.
  - A saved nowcast shows only inside its valid window (≤ 1 h past its time), labeled with its time.
  - After that: "Radar needs a connection".
- **Tests:** airplane mode at +1 h, +12 h, +30 h and +4 days, with the labels and dimming correct each time.

---

# Addendum 2 · Fri 4 Dec 5:27 PM

## B1 · Works outside the US (add to S0/S3)
- Every US-only source (NOAA tides/buoys, NWS alerts, FAA airspace, Census geocoder, cams) gets a plain fallback outside the US, never an endless spinner or a blank tile:
  - "Airspace: US only for now · check your local aviation authority".
  - Tide: a global source if one exists; otherwise "Tide: no station data here".
- Worldwide sources (Open-Meteo weather/marine, sun/moon, map) keep working.
- Fixtures: Lisbon, Bali, Sydney. Each one gets a contact sheet, zero errors, every tile with a value or a plain fallback.

## B2 · Android is a first-class phone (Jwilly is switching to Android; the iPhone becomes the second phone)
- **Test Android Chrome like iOS Safari:**
  - install prompt and Add to Home Screen; manifest + maskable icons;
  - the system back gesture/button follows our back rules (never exits the app from a sheet);
  - the status bar/theme color;
  - pull-to-refresh doesn't fight Chrome's own pull.
- Contact sheets at 412×915 plus a Playwright Chromium-Android run of the launch checklist.
- **Prep only, no publishing:** docs/android-play.md explains how to wrap the PWA for Google Play (PWABuilder or Bubblewrap, assetlinks.json at /.well-known/). Note the closed-test rule for new personal accounts (12 testers, 14 days in a row) and F-Droid later. Add assetlinks.json only once there's a signing key; leave a TODO.

## B3 · The weather map (S2 of the main batch; same features, done right)
**Evidence:**
- Opening Wind landed at street-level satellite with wind streaks over rooftops (useless).
- The radar layer is blotchy and pixelated next to Windy.
- The "Toronto" label sat under the layer chip; "Cape He…" was truncated.
- "Wind · Blend · surface" is jargon.

**Fixes:**
1. **One screen, called the Weather map.** It has the Wind | Radar | Clouds switch (keep it). The layer and time live in the URL (`?layer=radar&t=now`), so every entry point opens exactly what it promises and back works.
2. **Entry points from home:**
   - Wind tile → Wind layer;
   - Weather tile (rain/radar line) → Radar layer;
   - Sky tile "clouds" → Clouds layer;
   - the Map button → the last layer used.
   - Each tile shows a small "map ›" hint, so people know the map is there.
3. **Default zoom for weather layers is regional:** about 250 km across, spot centered, coastline and cities visible, like the Windy screenshot. Street zoom only when the user pinches in.
4. **Basemap under weather layers:** dark land/sea with coastlines and city labels, not satellite. Labels never sit under controls; the readout card never truncates the station name (wrap or shorten to "Cape Henry").
5. **Radar look:**
   - a smooth interpolated field (bilinear or better);
   - light rain mostly transparent;
   - a color legend with units (Windy-style bar);
   - frame time on screen;
   - past 2 h + nowcast animate smoothly with frames preloaded.
6. **Plain chip text:** "Wind at ground level", "Wind at 400 ft", "Rain radar · 5:20 PM".
7. **Fast:**
   - The basemap and the last cached frame paint immediately; fresh tiles stream in.
   - Switching layers never reloads the map.
   - Budget: first paint < 1 s, layer switch < 300 ms on a mid Android phone.
8. Test each entry point → correct layer + zoom; contact sheets for all 3 layers at regional zoom.

## B4 · Search finds businesses, not just addresses (extend S4)
**Evidence:** "Zekes restaurant Virginia beach" → "Nothing found by that name."

**Fixes:**
1. Parse the query on the phone:
   - strip category words (restaurant, bar, beach, park, cafe…) and the city/state, and bias to that city;
   - try the variants: "Zekes", "Zeke's", "Zeke";
   - fuzzy match.
2. Search Photon/Nominatim POIs near the biased point; the Census geocoder is addresses only.
3. **If still nothing:**
   - "Paste a Google/Apple Maps link". Pull the coordinates out of the link on the phone; nothing else is sent.
   - "Drop a pin on the map".
4. Results list shows name · type · distance · town.
5. **Test:** 30 real Hampton Roads queries, mixed:
   - 10 businesses (Zeke's, Coach House, Chicho's, Waterman's, Rudee's…);
   - 10 street addresses;
   - 10 beaches/parks.
   - Pass = 27/30. Write the misses in simple5-causes.md.

## B5 · Home stays 5 tiles; rain lives in Weather (decided 4 Dec)
- No new Radar tile, and nothing replaces Fish. Layout: Weather (wide) · Sky + Drone · Wind + Tide · Surf (wide).
- **The Weather tile gets one rain line** from the existing nowcast: "Dry next 6 h", "Rain starts ~6:40 PM" or "Raining · stops ~7:15 PM". Tapping that line opens the Weather map on Radar at now.
- **Sky tile:** tapping its cloud line opens the Weather map on Clouds. The Sky page keeps the answer first; it doesn't get a map section.
- **Wind tile:** opens the Weather map on Wind (regional zoom).
- **The Map button** is the general way in (last layer used).

## C1 · Taps feel frozen (S0, top priority with refresh)
**Evidence, 4 Dec 6:01 PM:** tapping the Sky tile did nothing visible. Jwilly kept tapping; the page appeared much later.
1. **Diagnose:** profile tile tap → page paint on a real iPhone and a mid Android phone. Look for main-thread blocking: sky call compute, the 2-week moon table, the 148-cam list, map/WebGL preload, synchronous refresh retries, big JSON parses. Write the causes in simple5-causes.md.
2. **Budgets:**
   - pressed state on tap < 100 ms;
   - the page shell with cached data < 150 ms;
   - fresh data streams in after that.
   - Double taps never queue up two navigations.
3. **Fixes:**
   - heavy math in a Web Worker;
   - pages code-split and prefetched once home is idle;
   - the cam list virtualized/lazy;
   - the map never initializes until it's opened.
4. **Test:** tap → paint timing for every home tile, on a CPU-throttled 4× WebKit + Chromium run. Fail the gate when over budget.

## C2 · Sky page reads like an answer (reorder only, nothing new)
**What the tiles open:**
- The Sky TILE opens the Sky PAGE. Only the small "clouds map ›" line opens the Weather map on Clouds.
- The Sky page opens on the NEXT event tab (Sunset before sunset, Sunrise after), not Now.

**Answer first, like goldn:**
1. The big call word;
2. time + look direction;
3. the color window / golden / blue rows;
4. ONE plain "why" line;
5. cams after that.

**Now tab:** the call/conditions come first. The traffic cam is no longer the hero card; cams go in a row below.

**Plain words:**
- "The high cloud, the mid deck and the low deck are there, but the call does not see them lit" → "Clouds at all 3 levels · no gap toward the sun expected".
- "Moon visible at rise: the forecast did not say" → "Too far out for a cloud forecast" when more than 7 days out.

**Probable source of "look ENE" (A2):** the Now tab says "deck moving ENE · 38 kt aloft". Check whether cloud-motion direction leaked into the "look" field.

## C3 · Opening splash (small, no animation yet)
- Proper system splash: the Android manifest (background_color + icons) and iOS apple-touch-startup-image, using the current mark and the dark navy.
- No animated intro in this batch. The new logo is coming from Jwilly; the animation comes after that, kept under 600 ms, shown only on a cold start, respecting reduce-motion, and never delaying content.

---

# Addendum 3 · Sat 5 Dec 8:42 PM (do after the current queue)

## D1 · Home tiles: one clean anatomy
**Evidence:** the 8:42 PM home screenshot.
1. **Surf chart is unreadable.** Flat grey bars, no scale, and it spans now → 7a (all dark hours), while the clean window it names ("1p–5p tmrw") is off the chart.
   - The Surf chart shows the next DAYLIGHT window (today's if there's light left, else tomorrow's), so the clean window is always visible.
   - Bars colored by quality (clean / fair / choppy, same colors as the Surf page). The clean window is shaded and labeled.
   - A light axis: 3 time ticks (e.g. 7a · 12p · 5p) and ONE height label at the top of the scale ("2 ft"). No full gridlines.
2. **Every home mini-chart uses the same anatomy:**
   - the same height and the same tick style;
   - "now" marked the same way;
   - one scale label;
   - no label overlaps.
   - Tiles: label → big value → one line → mini chart.
3. **Wind tile:** the offshore / cross / onshore word is still missing (3 kt WSW at VB = offshore; under 5 kt say "Calm · offshore"). Put it in the empty space under the value.
4. **Night stars:** the white dots read as SNOW on a weather app, and they sit on top of the text.
   - Remove them, or keep them only in the top strip at ≤ 20% opacity, never over tiles or text, and never on screens with a precipitation icon.
   - Respect reduce-motion.
5. **Airspace "max here":** when the location dot sits on a grid-cell boundary (8:43, between the 200 and 300 cells), use the LOWER ceiling (it did: 200) and say "on a grid line · using the lower 200 ft". Test it.

## D2 · Test flight (3D Fly) on the Drone page
- **The entry:** a "Test flight" button on Drone › Preflight (the existing Fly view, not a new feature).
  - Android/desktop: ON once Fly passes 10 opens on a mid Android phone (Playwright Chromium + Jwilly's Android).
  - iOS: stays behind the memory guard from SIMPLE-4 (a clear "needs more memory · back to 2D" message, never a crash or reload loop). Show the button and let the guard decide per device.
- **Test:** 20 alternating opens of Preflight → Test flight → back on each platform. Zero reloads.

## D3 · One Tide page (merge, don't add)
**Evidence, 8:44 PM:** two different tide pages, one from the home Tide tile and one under Surf › Tide. Different headlines ("Low 2:31a" vs "Falling"), different charts, and the mirror morning disagrees ("Sat 12 low 6:23a" vs "Mirror mornings · Sat", which reads as tonight's Saturday).
- **ONE Tide page**, reached from the home tile AND the Surf/Tide/Wind/Buoys tabs (same component, same URL).
- **Layout, top to bottom:**
  1. **Headline:** "Falling · 1.5 ft" + one line "Low 0.0 ft at 2:31 AM · in 5 h 47 min".
  2. **One chart** (the Surf-tab version is the base):
     - a rolling window from 6 h back to 18 h ahead, so "now" is never at the edge;
     - H/L dots labeled with time + height;
     - night shaded;
     - 4 time ticks.
  3. **Rows:** Next low · Next high · Range (+ moon %) · Mirror morning with its FULL date ("Sat Dec 12 · low 6:23 AM") · Station.
  4. Water temp ONLY when a nearby station has it. No empty "—" card.
- **One tide object** feeds the home tile, this page and the Surf tabs, so the numbers can never differ.
- **Station check:** "near Norfolk" uses "Buchanan Creek entrance". Verify that's the right choice; Sewells Point (8638610) is the standard Norfolk station. Pick by nearest station on the same water body as the spot, and say which water ("Sewells Point · harbor").

---

# Addendum 4 · Sun 6 Dec 8:25 AM · simplify, don't strip (do with D1–D3)
**Rule (Jwilly, 6 Dec):** more pages are fine; different VIEWS of a subject are good (map vs charts). What's not fine is two pages showing the same view with different numbers or layouts, and extra taps to reach similar info. Keep views; merge true duplicates; cut repeated clicks. Hide behind flags, don't delete.

## E1 · Wind word when home is a little inland
**Evidence:** "near Norfolk" is more than 1.5 km from a beach, so the Wind tile shows no word ("No beach within 4,921 ft"). Jwilly is close enough to the coast that he wants it.

**Fix:**
- If the nearest ocean beach is within 15 mi, the Wind tile shows the word for that beach (the same beach the Surf tile uses) and names it: "onshore at VB".
- Beyond 15 mi: no word.
- **Test:** Norfolk inland → VB word; Richmond → none.

## E2 · Wind: keep Map + Charts, ONE Charts page
**Keep both views:** Wind = Map and Charts, a toggle on one page.

**The Charts view is the only "data" view:**
1. headline + "easing to 3 kt by 11 AM";
2. the 24 h chart with gusts;
3. by height;
4. station + models.

**Changes:**
- Surf tabs › Wind opens this same Wind page (Charts view), instead of its own separate "Data" page.
- The satellite compass circle shows only at a real beach, with the coastline drawn; otherwise it's gone.

## E3 · Map icons open the right map
**Evidence:** the map icon on Sky color / the Surf tabs opens the OLD planner map: satellite, Shadow/Sun lines, a layer sheet with Off/Rain/Wind/Clouds/Tide, and Fish still listed.

**Fixes:**
- The map icons on Sky/Surf/Tide pages open the Weather map, on the layer that fits the page.
- The planner map stays for Plan a shoot / Drone.
- Fish is removed from every layer list (flag).

## E4 · Sky: keep the pages, simplify the UI
**Keep:** Now / Sunrise / Sunset / Night and the Sky color view. This is UI/UX work, not removal.
1. **Cut repeated taps.** Where two screens show the same thing (the Sunset tab and the Sky color page both show the call + color bars), show it once and link the other view in one tap. The rating row ("How was the sunrise?") is a small row after an event, on the Sunset/Sunrise tab.
2. **Each event tab, in order:**
   - call;
   - time + look;
   - golden / color / blue / moon rows;
   - ONE plain why-line;
   - the picture;
   - Best spot + Viewfinder.
   - The color bars + deck/gap/station lines sit behind "More details" (collapsed, plain text, no underlines).
3. **Now tab:** call first, then cams. A rare-light claim like "Iridescence now" (8:29 AM) needs its rule shown when tapped, or it doesn't show. Facts only.
4. "How we got this": the first 5 lines are visible; the rest go behind "Read all".
5. Find which tap on the Sky page opened a map unexpectedly. Every map-opening control is labeled "map ›".

## E5 · Refresh line at the top of home
The thin bar sliding across the top is the S0 refresh progress, working as intended. Make it quieter:
- 2 px high;
- shown only if refresh takes > 400 ms;
- it fades out when done.

## E6 · People know tiles are tappable
- Keep the chevrons.
- On the very first open only: one short hint, "Tap any tile for the full picture", plus a single gentle pulse on the Weather tile. It's dismissed on the first tap and never shown again (stored on the phone).
- The 3–4 person test checks it: do testers tap a tile without being told?

## E7 · Radar wording
"Forecast chance here: 64%" next to home's "Dry next 6 h" reads as a contradiction. Label the window: "Chance of rain next 24 h: 64% · dry next 6 h".

---

# Addendum 5 · Sun 6 Dec 8:32–8:59 AM (Sandbridge / VB, with Surfline for comparison)

## F1 · "Offline" while on Wi-Fi (S0 bug, top priority)
**Evidence, 8:59:** the phone was on Wi-Fi, yet home showed "Offline · forecast from 8:53 AM · may have changed" AND a "Refreshing" pill at the same time.
- Say "Offline" ONLY when `navigator.onLine` is false AND a tiny probe request fails. A failed refresh while online says "Couldn't refresh · showing 8:53 · Retry".
- Never show both at once.
- One refresh indicator only: the thin top line (E5). Remove the "Refreshing" pill.
- Log the cause in simple5-causes.md (which request failed, status, `onLine` value).

## F2 · Buoys never load
**Evidence, 8:58:** "No buoy reading" and "Asking the nearest buoys…" showed at the same time, and nothing ever loaded.
- Find why NDBC fails on the phone (CORS? the realtime2 text format? a timeout?).
- Stations near VB/Sandbridge: 44099 (Cape Henry), 44014 (VB offshore), CHLV2 (Chesapeake Light). Show the nearest 2–3 with wave height, period, direction, water temp and the age of each reading.
- After 8 s: "Buoys didn't answer · Retry". Never two states at once.
- LIVE check against NDBC.

## F3 · Surf › Week: color + a height scale
- Bars colored by quality, same colors as everywhere else.
- A light y-axis: 0 / 2 / 4 ft ticks (scaled to the week's max, min 3 ft).
- Each day labeled with size + quality word.
- The best day is marked.

## F4 · Cams: one tap, with character (link-out rules unchanged)
**Today:** tap a cam in the list → it fills a big empty box → tap again to open. Two taps, and a dead box.

**Fix:**
- The list IS the page. One tap on a cam opens the owner's site.
- **Each row:**
  - name, distance, owner, "paid" if Surfline;
  - which way the cam faces (E, toward the sunrise);
  - a small drawn horizon showing where the sun/moon is right now relative to that view (computed, no images);
  - a live line for that spot: "0–1 ft · Poor · 12 kt onshore".
- The remembered/favorite cam sits at the top with a ★.
- No empty preview box. No embeds, frames, logos or copied numbers.

## F5 · One Weather page + a readable chart
**Evidence:** tapping the fog banner goes through multiple weather pages (a tile grid page, plus a "Now · 18 h line" page). This is S5 item 2 (Weather as one page): do it now.

**The one page:**
1. headline;
2. the hour strip;
3. ONE chart;
4. tiles (wind / rain / UV / humidity / pressure / cloud);
5. 7 days;
6. the radar mini map.

**The chart (today's orange line is unreadable: no scale, no labels):**
- temperature labeled at the start, the high, the low and the end;
- hour ticks every 3 h;
- rain as bars labeled with %, with a 0/50/100 scale;
- the fog window shaded and labeled;
- a "now" marker.

**Also:**
- The fog banner taps straight to this page, scrolled to the fog window.
- Plain words: "Models split: 2 of 6 · HRRR leads here" → "Forecasts disagree today" (details behind a tap).

## F6 · Small
- The home Surf tile lost its time labels at 8:59 ("now/7p" gone). The chart has to keep its axis (D1).
- "4 s mean" → "short-period wind chop" (plain words); "flat to ankle" is fine.

## F7 · Truth checks (log in run-queue, not code)
- **Wind looks high vs Surfline at the same hour.**
  - Sandbridge: ours 12 kt ENE g13 vs Surfline 5 kt NE g12.
  - VB/Croatan: ours 10 kt vs Surfline 5 kt g14.
  - Compare against Cape Henry station + 44099 for 3 mornings. If ours runs high, check whether a gust or 80 m value is leaking into "sustained".
- **Surf quality is still one step kind.** Ours "Poor / Bumpy" vs Surfline "Very poor" at 0–1 ft onshore. Under 1 ft with onshore wind ≥ 8 kt = "Very poor · flat".
- **Fog:** called "likely 10 AM–7 PM" at Sandbridge (dew point 56° = water 56°, onshore 12 kt). Jwilly to confirm whether fog came.
- **Sunrise Sun 6 Dec:** called Possible. The Surfline Sandbridge/Croatan cams at 6:43 showed pink layered streaks → about "Some/Good". Counts as a hit.

---

# Addendum 6 · Sun 6 Dec 9:16–9:22 AM · first open on scoutngo.com (fresh install = what a tester sees)

## G1 · Jwilly's personal kit ships to everyone (privacy + product, TOP)
**Evidence:** a fresh browser on scoutngo.com showed:
- Jwilly's bodies/lenses (a7IV, a7III, a6300, 70-200 GM II…);
- his shooting style ("Tight and compressed… Drone heavy");
- notes like "Added the Sony 70-200 … as asked on 25 October";
- drone "DJI Air 3S · rated 23 kt".

**Fixes:**
- **The default kit for a new user is empty.** The first time a user opens Kit, they pick from a generic list (or "Skip"). The drone limit only appears once a drone is chosen.
- Move Jwilly's kit + style into a private file he imports himself: docs/private/jwilly-kit.json, gitignored. Nothing personal goes in the repo or the bundle.
- **Search the repo + built bundle** for his gear names, style text and "as asked on". Remove them from shipped code/fixtures; tests use a generic kit. Write what you found in simple5-causes.md.
- Settings › Drone shows "Add your drone" when none is set.

## G2 · Settings "Done" opens the planner map (regression)
**Evidence:** after Kit › Done, the app landed on the planner ("Drag the pin to the exact spot · Next"). This is the old pop-up bug.
- Done returns to wherever Settings was opened from.
- The planner only opens from Plan a shoot / Drone.
- **Test:** every Settings exit path → never the planner.

## G3 · Fish still visible
**Evidence:** Fish appears in the first-run "What do you do outside?" and in Settings › What I do.
- Hide Fish everywhere behind the flag: persona pickers, settings, map layers, alerts.
- Test that the text "Fish" doesn't render anywhere with the flag off.

## G4 · "Where do you go?" matches the app
**Problems:**
- the top half is empty;
- "Try Beach / Park / Lake" is useless;
- typing "beach" returns "Beach, North Dakota" towns and an empty Beaches tab;
- the spot list is national A–Z (Atlantic Beach NC first).

**Layout (same type/colors as home):**
1. "Where do you go?";
2. the search field;
3. "Use my location once";
4. **with no location:** "Your spots" (empty state) + nothing else until typing;
5. **with location:** the 6 nearest curated spots from the app's built-in spot list (e.g. VB North End, 1st St Jetty, Croatan, VB Pier, Sandbridge) + your saved spots, each with distance + one live line ("0–1 ft · Poor · 9 kt onshore").

**Search:**
- Remove the "Try" chips.
- Rank the curated spots first, then towns biased to the user's region (if location was given once) or the US coast.
- Hide 1-word generic matches (a town literally named "Beach") unless nothing else matches.
- The Beaches tab must show beaches when the query contains "beach".
- Remove the filter tabs if they add nothing.

## G5 · Alerts banner: compact, correct times
**Evidence:**
- "Small Craft Advisory" was a big red bar with no time, while TWC shows it runs 10 PM Sun → 7 AM Tue (not active yet).
- Advisory + fog banners pushed the tiles off the first screen.

**Fixes:**
- ONE alert strip, max 2 lines total. Each alert is one line with its window: "Small Craft Advisory · 10 PM tonight → Tue 7 AM".
- Tapping it opens the NWS text.
- Upcoming alerts are labeled "starts 10 PM". Only active warnings get the red treatment; advisories get amber.
- Fog shares the same strip, not a second card.
- The tiles must start above the fold on 390×844.

## G6 · Home tiles empty on first load
**Evidence, 9:17:** fresh install → the Sky/Drone/Wind/Tide/Surf tiles had no mini charts or arrows.
- Charts render as soon as the data arrives.
- Fetches made during first-run setup must not be dropped.
- **Test:** fresh profile → pick a spot → all charts drawn within 10 s.

## G7 · Wind map: wrong time + blotchy overlay
**Evidence, 9:18:** Wind opened at "Sun 5 AM" (not now), with a pixelated blue/green field over the coast.
- Weather map layers always open at now.
- Find the blotchy layer: rain/cloud bleeding into Wind, or a low-res wind fill. Only the selected layer draws. Smooth the fill or remove it.

## G8 · Truth check
At 9:17 home said "FOG NOW · Fog on the beach" at VB. TWC (Pembroke) said Sunny. CONFIRMED FALSE POSITIVE: Jwilly saw little to no fog (sunny, warm). Fix: "Fog now" requires a visibility observation ≤ 2 mi within 15 mi in the last hour (METAR/buoy); the model alone can only say "Fog possible". Under full sun with temp rising > 2°F/h, don't say fog now.
