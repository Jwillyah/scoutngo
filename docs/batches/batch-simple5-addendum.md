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
