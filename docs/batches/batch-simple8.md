# Batch SIMPLE-8 · Tue 8 Dec evening · FIX ONLY · unattended

**Rules (same as before):**
- orchestrator; one gate at a time; quiet load (no agents beside a gate); 45-min gate limit;
- one commit per piece, push after each; two strikes parks the piece as a patch;
- hard stop at 7 h; contact sheets at 390×844 + 412×915;
- hide, don't delete; model proposes, code computes; nothing about the user leaves the phone;
- if the usage limit hits, park cleanly and write the report.

## Section 0 · Carry-over (do first)
1. Gate and land `docs/batches/simple7b-parked/surfui.patch` (week axis ticks, no fake "Best", home tile label, Sewells Point / ocean station, mirror-morning format, no empty Water tile).
2. **Home Weather tile:** same 45-min station rule + same sky-word source as the Weather page (one shared selector + a test that they match).
3. Keep the model's raw surf forecast each morning in run-queue-3 (real fixtures).

## Section 1 · Phone check, Tue 8 Dec 3:42–5:48 PM (priority order)

### 1.1 · Home tiles broken
- **Tide tile shows only "—"** (3:42, 1st Street Jetty). Never blank: show the last saved tide or compute it from the 30-day predictions. Test with every curated spot.
- **Surf tile chart** is one solid green block with "clean → dark" and "3 ft" printed on top of it. It must be hourly bars, daylight only, quality colors, labels outside the bars (D1 anatomy).
- **Drone tile:** the "10 kt" label overlaps the bars. Put the scale label above the chart.

### 1.2 · Surf words disagree with themselves
- **The buoy tile contradicts the header:**
  - 1st St Jetty: header 2–3 ft, buoy "≈ 2.4 ft at this beach · **bigger than forecast**" (2.4 is inside 2–3).
  - Sandbridge: header 2–3 ft, buoy "≈ 1.6 ft · **matches the forecast**" (1.6 is below 2–3).
  - **Rule:** compare against the forecast range for the same hour. Inside = "matches", above the top = "bigger", below the bottom = "smaller". Test both cases.
- **Quality one step kind again:** 3:42 1st St Jetty, ours "Fair", Surfline "Poor" (2–3 ft, 7 kt NNW cross-shore). Sandbridge 5:45 "Fair" on a 6 s ENE wind sea. Cap at Poor–fair when the driving swell is ≤ 7 s, unless the wind is offshore or under 4 kt AND the period is ≥ 9 s. Log against Surfline for 7 days.
- **Wind tile on the Surf page:** "3 kt · the side not known" / "0 kt · the side not known".
  - Under 5 kt: say "Calm".
  - Otherwise use the beach-facing angle we already have (the home tile says "cross-shore", so the data exists).
  - Draw the arrow on the land/sea picture.
  - Remove the empty card beside it.

### 1.3 · Surf page tabs + cams
- At 3:43 the **"Cams" tab was highlighted while the page showed the Surf view.** The tab highlight must follow the content (and scroll position, if the tabs are scroll anchors).
- **Cam distances are measured from the phone, not the spot.** At Sandbridge, the Sandbridge cam said "11 mi". Measure from the selected spot. Order the list: starred first, then by distance from the spot.

### 1.4 · Sky page
- **The Sunrise/Sunset hero card lost its map.** It shows only the text "Where the color shows nearby, on the map: the area's cloud is read when you open it." plus "Best spot · map ›".
  - S2.10 says the Color tonight map IS the hero card. Render it inline (cached cloud read; it refreshes on open).
  - If it can't render, show the best spot line ("Best: Rudee Inlet · 10 mi E · Good"), not that sentence.
- **"Call today: — · no earlier call kept on this phone":** hide the tile until there are 2+ calls saved.
- **"No sky cam within 9 mi" at Virginia Beach:** the east-facing beach cams (VB Pier, 24th St, North End) are sky cams for SUNRISE. Pick cams whose facing is within ±60° of the sun's azimuth for the event shown.
- **Truth:** 8 Dec sunset called "Flat ●○○○○". The sky was clear with a faint yellow horizon glow (photos 5:44). HIT; log it.

### 1.5 · Weather map · Clouds
- **A big grey square block** covered Hampton Roads at Wed 5 AM (low-res forecast tile drawn as a rectangle). Draw cloud cover smooth and feathered at the edges, or don't draw that tile. "Thin high cloud" is drawn much lighter than low cloud.
- **The readout label is truncated** ("Thin high cloud ·…"). Wrap it to 2 lines.
- The bottom says "100% cloud cover" for high-only cloud. Use the same words as the label: "Thin high cloud · sky shows through".

### 1.6 · Planner map / Test flight (New Smyrna Beach, 5:48 PM)
- **"God rays likely now · 4 of 5 models" during blue hour (sun below the horizon).** God rays need the sun above about −2°. Hide after that. Remove "4 of 5 models" from the banner (plain words).
- **"Fly didn't load · Not open in 3 s" on iPhone:**
  - The memory guard should decide BEFORE trying.
  - On iPhone, show "Test flight needs more memory than this phone allows" with a "Back to 2D" button. Don't start it and time out.
  - On Android, give it 8 s, not 3.
  - Log it in Debug.

## Section 2 · Speed (only if time is left)
Redo `speed9.patch` carefully:
- boot CSS small, but all 20 mis-styled home elements fixed (contact sheet identical before/after);
- all-tiles time must not get slower;
- split App.tsx.
- Measure on the SAME server as yesterday and report before/after.

## Report
Short. Leftovers at the top. Hits/misses log updated.

## Section 3 · Tue 8 Dec 10:12 PM phone check (Weather first + Surf page polish)

### 3.1 · "Weather first" home looks wonky
- **The toast "Home: Weather · change in Settings" stays up** and pushes content down. Auto-dismiss it in 3 s, show it once only, and never cover the spot ⌄.
- **The "WEATHER FIRST" pill in the header** is jargon and wastes space. Remove it; the ☰ menu covers it.
- **The 7-day rows use only the left 55% of the card.** Use the full width, like wx_A.png: day · icon + rain % · low · a range bar (week min→max, colored, with a dot for now on today) · high.
- **The hourly icons are black on navy** (invisible clouds). The icons must be white/tinted on dark.
- **The hour strip sits in a card inside a card.** Use one card only: the summary line, then the strip.
- **Rain tile:** "— · last 6 h: the forecast did not say". Hide it with no data, or say "Dry last 6 h" when the hourly data shows 0.
- **Wind compass:** the "5" sits on top of the tail line. Keep the center clear.
- **The radar strip is satellite with pixel noise.** Use the dark basemap + the latest radar frame (the H8 rule), same as the Weather map.

### 3.2 · Surf page polish (techy, not kindergarten)
- **Tide chart:**
  - Replace the bold solid fill under the curve with a thin line (1.5–2 px) plus a faint vertical gradient (~15% → 0%).
  - Small H/L dots, labels in a smaller weight, and light tick marks.
  - Same style everywhere tides draw: the Surf page, the Tide page, home.
- **7-day chart:** the floating colored squares read as odd.
  - Use range bars per day (min→max height, from the 0 baseline), in the quality color, thin and rounded, with a y-axis tick on every foot (surfui.patch).
  - Size and quality word under each day.
  - Highlight today with an outline, not a fill.
  - No "Best" when every day matches.
- **Icons on the tiles** for first-glance reading: Wind (wind-lines glyph), Swell (wave glyph), Buoy (buoy glyph), Water (thermometer/drop glyph). Use one consistent icon set, matching stroke weight, top left next to the label.
- **The Buoy tile is tappable** → opens Surf › Buoys (the map with the buoy markers), scrolled to that buoy. Add a chevron.

### 3.3 · Weather map: lighter marker, calmer readout, past vs future timeline (10:20 PM)
- **The spot marker is too big** (a big rounded square with a thick white border). Replace it with a small dot (~14 px) plus a thin ring and a soft glow. Same marker on every layer.
- **The readout card shows too much.** Keep 1 line: "5 kt SSW · g6". Put the surf line and the station line behind a tap on the card (expands). Never truncate ("Thin high cloud ·…").
- **The timeline starts at midnight**, so at 10:19 PM all of today's bars are past and the slider sits at the far right with only 2 h ahead:
  - The default window is **now → +48 h**, with the slider at the left edge (now).
  - Past hours, if shown, are dimmed/blurred (about 30% opacity, no values) with a "past" label. Never treat them the same as the forecast.
  - The day chips start at Today and scroll the window.
  - Same on Wind, Radar (the past 2 h of radar frames stay full color, since they're real), and Clouds.
- **The wind timeline bars** are tiny and unlabeled. Use the same mini-chart anatomy as home (a scale label, now marker, 3 time ticks).

### 3.4 · No shorthand in the UI
- "g6" means gusts to 6 kt, but nobody knows that. Always write "gusts 6". Calm days (gusts within 3 kt of the wind speed): drop gusts entirely: "5 kt SSW".
- Audit all user-facing text for the same kind of shorthand and spell it out:
  - "g6" / "G15";
  - "kt" stays (with a one-time "kt = knots" note in Settings › Units, or offer mph);
  - "HRRR/ECMWF", "SCT/BKN", "hPa", "MLLW", "NDBC";
  - station IDs (44099, KORF) only in secondary text, with a name first ("Cape Henry buoy");
  - "Tmrw", "avg".
- Add a test that fails if user-visible text matches /\bg\d+\b/ or the raw METAR cloud codes.

## Section 4 · Wed 9 Dec 7:25–7:47 AM phone check vs Apple Weather / The Weather Channel / Surfline

### 4.1 · "Now" temperature 10° off (TOP accuracy bug)
**Evidence, 7:46 AM, Virginia Beach:**

| | Now | High / low | Sky |
|---|---|---|---|
| Ours | **45°** "High cloud · forecast" | 53° / 45° | |
| Apple | 35° | 57° / 33° | Cloudy |
| The Weather Channel (Pembroke) | 41° (feels 39°) | 55° / 46° | |

Our hourly showed 45° at 7 AM. That's a forecast value, and it's wrong for a cold clear-ish dawn.

**Fixes:**
- "Now" temperature, wind and sky come from the nearest station observation under 60 min old (KNTU / KORF / NDBC, the same 45-min rule for sky).
- Label the source quietly: "Oceana station · 7:35".
- The forecast fills in only when there's no observation.
- H/L for today must include the observed overnight low.
- Log the cause in the causes doc.

### 4.2 · Accuracy scoreboard (local, no data held)
- Every hour the app is open, store on the phone: our forecast for now (made 1/6/24 h earlier) vs the station observation for temp, wind and sky.
- Settings › "How accurate are we?" shows the mean miss per variable for this spot, plus the same for each model in the blend.
- **The blend weights itself from this** (a model that's been closer this week counts more), computed on the phone, never uploaded.
- Also a public version from the server: daily, per curated spot, comparing the cached forecast against stations. No user data involved. A public page "Our record".
- **"Our record" covers EVERY forecast feature with a measurable truth** (decided 9 Dec). One public page with a section per feature:
  - temperature / wind / sky "now" vs stations;
  - rain vs radar and station precipitation;
  - surf size vs buoys (plus Jwilly's logged checks);
  - tide vs CO-OPS observed water level;
  - sunrise/sunset color step vs logged ratings;
  - fog vs station visibility;
  - drone wind at 400 ft vs the nearest sounding/aircraft data where available.
  - Each section shows the hit rate (exact and within one step), sample size and last 30 days. Honest misses included.
  - The design doc goes in docs/our-record.md first.

### 4.3 · Weather page, still not Apple-clean
- **7-day:** still half width with no range bars. Match Apple's layout exactly in structure: day · icon over rain % · low (dim) · range bar scaled to the week's min/max, colored cool → warm, with a dot for now on today · high. Full width.
- **Hourly icons:** still black on navy. Use filled white/colored icons (a yellow sun, white cloud, blue rain), like Apple.
- **Tile headers** get small icons (eye for visibility, drops for humidity, gauge for pressure, moon, wind, sunrise, drop for precipitation), the same icon set as the Surf tiles.
- **New tiles, all from data we already have:**
  - Averages ("+4° above the usual high", from climatology / Open-Meteo historical normals);
  - Pressure as a gauge with a trend arrow;
  - Precipitation ("<0.05" today · 0.2" expected tomorrow").
- **Wind tile:** wind, gusts, direction rows plus the full compass ring with tick marks (Apple style).

### 4.4 · Sky › Sunrise
- The hero card still shows the sentence instead of the Color map (S1.4). Must render.
- "Why: Gap to the ESE: no station or satellite can say" reads as nonsense. When there's no evidence: "Can't see the ESE horizon yet · satellite updates after first light", or hide the why.
- The Cams tile layout is broken ("Virginia Beach Pier · faces E ↗" wrapping into columns). One line per cam: name · arrow.
- **Truth, 9 Dec sunrise:** called "Some color ●●●○○ (2–4)". The Croatan/Sandbridge cams show orange/peach with a glowing low deck ≈ 3–4. **HIT.** Log it.

### 4.5 · Surf truth, 9 Dec
- Ours: VB 1–2 ft Poor–fair · "Best 7a–12p clean and offshore".
- Surfline: 1st St Jetty 1–2 ft, Croatan 0–1 ft, "Clean but only knee+… offshore winds… dawn to midday".
- **HIT** on size, window and wind. Log it.
- The tide chart is still the bold fill (3.2).

## Section 5 · Alerts that hold no user data (DESIGN DOC FIRST, build after testers)
Write docs/alerts-design.md comparing these, with what each stores and where. **No code in this batch.** DECIDED 9 Dec: build options 1, 2 and 3 after testers. Option 4 is off the table.
1. **On-phone checks (Android):** an installed PWA can use Periodic Background Sync to recheck the forecast for saved spots and show a local notification ("Sunrise looks Good at Croatan · 6:50"). Nothing leaves the phone. Chrome-on-Android only; the browser decides how often.
2. **Public spot feeds:** the server publishes "firing now" events per curated spot to public channels people subscribe to themselves: ntfy (open source, self-hostable), Nostr, RSS. We never know who's subscribed.
3. **Calendar reminders:** "Add a sunrise check" creates a calendar event (.ics) on the phone with the time, nothing else. Works on iPhone.
4. **(Only if needed later) minimal Web Push:** stores only an anonymous push token + rounded area + threshold; deleted on unsubscribe; documented publicly. Needs Jwilly's sign-off since it holds data.


## Launch plan (decided 9 Dec)
- **Goal: public launch in the new year** (early January 2027).
- **Stages:**
  1. Finish (this batch + the next);
  2. Plan a shoot / planner review (not tested yet; likely sizable);
  3. 3–4 person test;
  4. Launch: share card, Our record page live, alerts 1–3 after.
- Nothing new gets added unless it's on this list.

### 4.6 · 9 Dec 8:03 AM additions
- **Fog: HIT.** "Fog possible now" (home) → the Weather page with the fog window shaded on the chart; the VB Pier cam at 8:03 shows haze/mist over the beach. Log it. The fog banner → the Weather page flow is correct; keep it.
- **The Buoy tile must open the Buoys tab** (the map with the markers), scrolled to that buoy (3.2, confirmed again). The whole tile is tappable, with a chevron.
- **Surf quality still one step kind at North End:** ours VB "Poor–fair 1–2 ft"; Surfline North End "Very poor 0–1 ft", 1st St Jetty 1–2 ft, Croatan 0–1 ft. Log it. The S1.2 quality cap applies; also check that "Virginia Beach" isn't pulling 1st St Jetty's exposure for the whole beach.
- **Home "now" is still 45°** at 8:03 (Apple 35° at 7:46). 4.1 covers it.

### 4.7 · Swipe back from the left edge (+ keep back arrows)
- **Every page keeps its ‹ back button** (top left, same size and place everywhere).
- **Add an edge-swipe back:**
  - A touch that starts within 20 px of the left edge and drags right.
  - The page follows the finger (with the previous page peeking underneath).
  - Release past 35% of the width, or with a fast flick, → go back. Otherwise snap back.
  - A light haptic on Android at the threshold.
- **Where:**
  - In the installed iPhone app (standalone), where iOS gives no swipe-back.
  - In a Safari tab, don't add ours (Safari already does it).
  - On Android, the system back gesture already works (B2); don't double it.
- **Never on maps, sliders, charts or the hour strip** (they own horizontal drags), except within that 20 px edge zone.
- **Test:** every page → edge swipe → lands on the previous page. A swipe that starts on the map/strip never navigates.

### 4.8 · 9 Dec 8:15 AM
- **The "Rain in 39 min · Light · from 8:55 AM" banner is good.** Truth check: Jwilly logs whether it rained ~8:55. Our record (rain vs radar/station).
- **The hour strip disagrees with the banner:** 9a shows a plain cloud with no rain %. When the nowcast says rain inside an hour slot, that hour shows a rain icon + %.
- **One sky word:** the home tile said "Partly cloudy · clouds moving fast" while the Weather page said "Mostly cloudy" (same minute). One shared selector (the Section 0 item 2 test should catch it; check it landed).
- A stray dashed line sits under the home Weather tile's bottom-left (an empty rain bar?). Remove it or label it.

### 4.9 · 9 Dec 8:19 AM
- **The rain banner vanished** 4 min after "Rain in 39 min · from 8:55". The nowcast flip-flops. Add hysteresis: once shown, keep the banner until the next 2 nowcast updates agree it's gone, then fade it with "Rain no longer expected". Log both calls for the rain record.
- **The home Weather tile says too much:** "Partly cloudy · clouds moving fast · H53° L45°" competes with the hour temps.
  - Line 1: the big temp. Line 2: ONE short condition ("Mostly cloudy").
  - H/L moves under the big temp, smaller and dimmer ("H 53 · L 45"), so it never reads like another hour.
  - Drop "clouds moving fast" from the tile (keep it on the Sky page).
  - Hour temps a weight lighter than the big temp.
- **Tide page redesign:** decided C, see 4.10.

### 4.10 Tide page redesign (decided: C, 9 Dec)
Mockups: docs/mockups/tide_C2.png (today) and docs/mockups/tide_7day.png (extended). Copy both into docs/mockups/ in the docs-only commit.
- **Order, top to bottom:** Now line ("Falling · 3.5 ft" + "Low 0.2 ft at 2:22 PM, in full light") → one chart (thin 1.75 px line, faint fade, ft scale, night shaded, sunrise/sunset ticks, clean-surf window band, now dashed line) → **Good windows today** → High/Low list → "Next 7 days ›" button → source line.
- **Good windows today** sits ABOVE the high/low list. Up to 3 rows: surf window (from the surf engine's clean window), low-tide reflections (daylight low ±45 min), sunset/sunrise with tide state at that time. Windows are computed in code from tide extrema + suncalc + surf clean window. No model text. Hide a row if it doesn't apply; hide the card if none apply.
- **No emoji anywhere on this page.** Use ScoutNGo line icons: 17 px stroke icons (1.6 stroke, #8fd6ff) in a 30 px rounded-square chip with a faint blue tint. Icons: wave (surf), aperture (reflections/light), sun-on-horizon (sunset/sunrise), arrow down (low), arrow up (high), horizon (calm/mirror). Put them in one shared icon file so the rest of the app can reuse them.
- **High/Low list:** icon chip, word Low/High, time (big, tabular numbers), height (small, dim). Next 3 events from now, may cross midnight.
- Drop the Range and Station rows from the main list; station lives in the source line at the bottom. Mirror morning moves into the 7-day page (it's a day pick).
- **Next 7 days page (new, "our way"):** one card per day: day + date, the two daytime extremes as small text top right, a mini curve 0–24 h with night shaded and **daylight lows dotted in gold**, then one line with an icon for that day's best tide moment (daylight low in good light, low at sunset/sunrise, calm pre-dawn low = mirror, high tide surf push). Today gets the now line. Tap a day → same Tide page layout for that date (chart + windows + list). Back swipe / ‹ returns.
- Data: NOAA CO-OPS predictions for the station, 8 days in one request, cached locally. Everything computed in code.
- Gate: contact sheet with tide today + 7-day + one tapped future day, iPhone width.

### 4.11 Truth log 9 Dec, 8:25 AM (add to the record)
- Surfline North End: today **Flat** (0.4 ft), tomorrow Flat. Ours: **1–2 ft Poor-Fair**. Probable surf over-call again. Check against the buoy + period weighting from SIMPLE-7b; log as a miss unless someone sees 1–2 ft.
- Tide times: Surfline (North End) high 7:31a 4.1 ft / low 1:58p 0.4 ft. Ours (Cape Henry) high 7:51a 3.5 / low 2:22p 0.2. Different station, about 20 min apart. Check that the nearest-station pick is right for the Oceanfront (Rudee Inlet or Lynnhaven may fit better than Cape Henry) and show the station name on the chart.

### 4.12 · One Wind page for everyone (decided 9 Dec, 8:34 AM)
Mockups: docs/mockups/wind_A.png (top) + wind_A2.png (scrolled). Copy both into docs/mockups/.
- **Today there are 3 wind pages:** Wind (Map/Charts), Surf › Wind (Data/Map, the beach compass), and the old page behind "More details". Make it **ONE Wind page with only two tabs: Map | Charts.** Delete the "More details ›" row (hide behind a flag, don't delete code). No Data/Map sub-toggle anywhere.
- **The home Wind tile opens this page in every home mode** (Weather first, Surf first, Everything). Today Surf-first home opens the surf-only wind page.
- **Surf › Wind tab** shows the same Charts content, with the "At the beach" card moved to the top. The map icon (top right) opens the Wind Map tab.
- **Charts tab, top to bottom:**
  1. Big now word/number ("Calm" under 5 kt, else "8 kt").
  2. One line: what's next ("Building to 8 kt from the NW by noon"). Under it, small: "Gusts 2 now · Cape Henry station, 8 min ago".
  3. Next 24 h chart: thin wind line, gust band with a dashed top, kt scale, night shaded, now dot, direction arrows every 3 h pointing where the wind goes. Replaces the bar + gust-caps chart.
  4. Hour list: time · speed · "NW → SE" · gusts. Calm rows say Calm with no direction.
  5. **At the beach** card (coastal spots only): small land/ocean picture with the arrow, plus one plain line ("Offshore by noon. Calm now, back to calm after 5p").
     - **Spot on a lake, river or bay (not ocean):** the card becomes **On the water**: "Glassy until 10a, reflections" / "Ripples after 11a". Glassy = under 3 kt; ripples = 3–7 kt; choppy = over 7 kt. Computed in code from wind speed + distance to water (OSM water polygons, cached).
     - **Nowhere near water:** no card.
  6. **By height · next 12 h** grid with numbers in the cells, amber over 10 kt (drone kit limit when set).
  7. Station + "5 forecasts agree" in one card with line icons. No model names on the main page (HRRR/ECMWF only under How we got this).
- Same ScoutNGo line icons as the Tide page (shared icon file).

### 4.13 · Wind and surf numbers disagree across pages (8:32 AM, same minute)
- **Wind for 10a–2p:**
  - home tile: 6 / 8 / 10 kt;
  - Wind page: "building to 8 kt by 2 PM";
  - Surf › Wind: 4 at 11a, 5 at 1p, 3 at 3p;
  - map: 2 kt now.
  - **One shared wind selector** feeds every page and tile. Add a test that home, Wind page and Surf › Wind give the same number for the same hour.
- **Surf size:**
  - home and Surf header: 1–2 ft Poor–Fair;
  - Buoys page, same minute: "≈ 0.2 ft at this beach, forecast ≈ 0.3 ft";
  - Surfline: Flat.
  - The header must come from the same beach estimate the buoy page uses. If the beach estimate is under 1 ft, say "Flat" or "Ankle high", never 1–2.
  - **Log as a MISS** for 9 Dec. This is the over-call from 7b still alive; find where the 1–2 comes from (a floor or rounding up?) and write it in the causes doc.
- **The "SURF FIRST" pill in the home header:** remove it, same as WEATHER FIRST (3.1).
- **Map readout "2 kt · g2":** 3.4 covers it (calm = "Calm", no gusts).

### 4.14 · Location search that works like Google Maps (do this one early, right after Section 0)
It's still wonky: places people know don't come up. What other open-source map apps do:
- **Photon** (komoot, open source, built on OSM) for search-as-you-type, with typo tolerance and location bias.
- **Nominatim** only when Enter is pressed. Its public policy is max 1 request/s summed over ALL users, a custom User-Agent, cache results, and **no autocomplete**.

**Build it like this:**
1. **Local first, instant, offline:**
   - curated spots;
   - starred spots;
   - the last 10 searches;
   - shown before any network call.
   - Fuzzy match ("sandbrige" → Sandbridge, "1st st jetty" → 1st Street Jetty).
2. **As you type** (after 2 chars, 250 ms debounce, cancel the old request):
   - Photon `/api?q=…&lat=…&lon=…&zoom=10&location_bias_scale=0.3&limit=8&lang=en`, biased to the current spot or the phone's rough area (rounded).
   - Also fire one request with no bias (limit 4) and merge, so "Lisbon" still finds Portugal.
   - Dedupe by name + 1 km.
3. **On Enter, or when Photon returns nothing:**
   - Nominatim through our /api edge function, which throttles to 1 req/s globally, caches 30 days, and identifies as "ScoutNGo (+https://github.com/Jwillyah/scoutngo)".
   - For US street addresses (starts with a number), use the US Census geocoder.
4. **Paste handling, parsed in code:**
   - "36.85, -75.97";
   - degrees-minutes;
   - Google Maps / Apple Maps share links (pull the @lat,lon or ll=);
   - plus codes if cheap.
5. **Each result row:**
   - name (bold);
   - what it is in plain words (Beach, Park, Pier, City, Address);
   - town, state;
   - distance from you.
   - Tap = go straight home on that spot (H3 rule).
6. **Privacy:**
   - All geocoder calls go through our edge function, so Photon / Nominatim see our server, not the user's IP.
   - Log nothing.
   - Recent searches live only on the phone, with a "Clear" option.
7. **If free Photon gets slow or rate-limited:**
   - note it in the report;
   - fallback options are Stadia Maps or Geocode Earth (both Pelias, open source).
   - Don't add a paid key in this batch.

**Gate:** a test list must each return the right place in the top 3, on cellular and on WiFi:
- Rudee Inlet; First Landing State Park; Croatan Beach; 1st Street Jetty; sandbrige (typo); Kitty Hawk Pier; Outer Banks; Brew River Salisbury MD; 23451; an address on Atlantic Ave; New Smyrna Beach; Lisbon; Uluwatu; "36.85, -75.97"; a Google Maps link.
- Record the time to the first result (target under 600 ms on WiFi).
