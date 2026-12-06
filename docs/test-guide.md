# Test guide: every screen

Walk this on the iPhone, from the home-screen icon. Each item says how to reach the screen and what working looks like. Screenshot as described at the end.

Reading rules: a dash ("—") or "the forecast did not say" is correct when data is missing. A zero in its place is a bug. The app must never say an area is clear or safe, and never tell you what to do about a storm.

Built from the code (src/App.tsx, src/lib/menu.ts, src/config/flags.ts). Screens behind an off flag are listed at the end as hidden and are not to be tested.

---

## A. Home

1. **Home.** Opens on launch. Working: spot name at the top with a down arrow, a persona pill, the Weather tile (wide), five tiles (Sky + Drone, Wind + Tide, Surf wide), and a dock with Map and a menu button. It does not scroll.
2. **Spot name (top).** Tap it from home. Opens Find a spot (see 41). Working: opens at once, closes back to the same home.
3. **Persona pill.** Tap it from home. Opens the persona picker (Surf, Shoot, Fish, Drone, Weather). Working: picking one reorders the tiles and changes the pill word. First run with no pick shows "What do you do outside? Pick one".
4. **Moment card.** A gold card at the top, only when something is worth it (sunset, glassy water, fish run, swell, moonrise, rain, fog). Tap it. Working: it opens the page that explains it (Sky, Surf, Fish, Weather). No card on a boring day is correct. An NWS Warning in force beats every other card; in a storm the warning card says what, until when, NWS, with the measured water level and the nearest peak gust when known, and the tiles say "Storm surf · blown out" and "Not today · storm".
5. **Weather tile and strip.** On home, the big temperature and phrase, high and low, and the next 48 hours scrolling sideways. Working: tap the tile or an hour and the Weather page (see 13) opens at that hour. Under it, one rain line: "Dry next 6 h", "Rain starts ~6:40 PM" or "Raining · stops ~7:15 PM"; with no nowcast it says nothing, never "Dry" (SIMPLE-5). When rain is due within 2 h the line has bars. Fog shows as a line. While the forecast loads, light bars stand where the hours will be, never an empty strip; if it never comes, it says "The hours didn't load".
6. **Tiles (five, the same order for every persona: Sky + Drone, Wind + Tide, Surf wide; Fish is off the home, SIMPLE-5).** Each shows a label, a value, a line, a small live picture and an arrow. Tap each one to open its page (items 7 to 12). Under the value and line a tile shows its age only while it loads, or after a failed refresh ("2 h ago · couldn't refresh · Retry"), or "Didn't load" with the reason and Retry. Pull the home down to refresh every tile; tap an age to refresh. Leave the app for an hour and come back: the tiles refresh by themselves. A tile turns pressed the moment your finger lands, and its page opens within about a beat; a double tap opens one page, not two (SIMPLE-5, C1). The Wind tile says the coast's side (offshore, cross-offshore, cross-shore, cross-onshore, onshore) at a beach, nothing inland. The Surf tile says size, quality and the clean window ("clean until 5p") from the same series as Surf Now.
7. **Surf tile, then Surf page.** Tap the Surf tile. Tabs: Now, Week, Cams, Buoys.
   - Now: one-line call (size and quality apart; 14 kt onshore or more is "Poor · choppy"), then best stretch, tide, swell and water rows. A "More details" opens the longer surf body.
   - Week: bars per day, and a row per day with size, quality and wind ("Tue · 1–2 ft · Fair · 8 kt offshore"). No empty half screen.
   - Cams: surf cams, no repeats.
   - Buoys: buoy readings with their age.
8. **Tide tile, then Tide page.** One page, no tabs. Working: the next high and low with heights, the spring or neap word, and "More details" opens the day's curve. "not in NOAA's table yet" is correct when the table is missing.
9. **Wind tile, then Wind.** Opens the map on the wind layer at now (see 17 and 21). Working: arrows moving, the time bar at the foot, the day bar above it.
10. **Sky tile, then Sky page.** Tabs: Now, Sunrise, Sunset, Night. It opens on the next event: Sunrise until 30 min after sunrise, Sunset until civil dusk, then tomorrow's Sunrise (SIMPLE-5, C2). Working: the call word first, then the time and "look" (always the sun's own direction, WSW at a December sunset in Virginia; colour elsewhere is said in words, "pink ENE (behind you)"), then the Golden / Color / Blue rows, one plain why line, then the picture. Likely needs a gap toward the sun seen in the last 30 min; "Color on now" only then, else "Sunset window now · color unlikely"; after the event it says "Sunset was 4:48 PM". The Now tab puts the conditions first and the cams in a row below. Buttons: Best spot near me, Viewfinder. On Sunrise and Sunset, "More details" opens one short section on the same page: best window, the colour bar, three why lines. The old Sky color page is only reachable with Settings › Show forecast details on. The call doesn't flip between Likely and Possible every few minutes. The Night tab shows the moon (moonrise cards say whether the moon is likely visible at rise), Milky Way and the next shower.
11. **Fish page.** Off the home (HOME_FISH_TILE, SIMPLE-5); the tide turn and moon stay on the Tide page. Not to be tested from the home.
12. **Drone tile, then Drone page.** Tabs: Preflight, Wind, Airspace; opens on Preflight. Working: a wind-at-400-ft verdict against your drone's rating, airspace and a LAANC button, battery and sky rows. No Plan tab (hidden, see Z). Never says "safe to fly". Airspace and TFRs answer within 10 s: the result, the kept copy with its time, or "couldn't reach the FAA" with Retry. Never stuck on "checking…".
13. **Weather page.** From the weather tile or strip. Working: the hour you tapped, six tiles (Wind, Rain, UV, Humidity, Pressure, Cloud), a "Back to now" button when you are on another hour, "More details" opens the old long page with 7 days and radar strip.
14. **Dock: Map.** Round button, bottom left. Opens the map (see B).
15. **Dock: menu.** Round button, bottom right. Opens the menu (see C).

## B. Map

16. **Map.** From the dock. Working: the map at your spot, not black, a controls rail on the right, a layer bar at the foot, a bottom sheet that is never empty. One banner at most, which never covers a button.
17. **Layer bar (foot of the map).** Row: play, the time, now, then the chips Wind, Radar, Clouds, and a three-dot menu. Tap each chip. Working: the picture changes to that layer and the bar stays one bar.
18. **Wind layer.** Chip Wind. Working: moving arrows, labelled as a forecast. The three-dot menu opens at the foot of the screen with Height (Surface or 400 ft), Model (Blend, HRRR, ECMWF) and Layers side by side; every item can be tapped. HRRR at 400 ft and HRRR more than 2 days out still draw.
19. **Radar layer.** Chip Radar. Working: rain on the map with light rain mostly see-through, a legend, play steps through the past 2 h and the nowcast with each frame's time shown ("9:10 PM · radar −30 min", "nowcast +20 min, projected"). No sun, moon, shadow or planner lines over any weather layer.
20. **Clouds layer.** Chip Clouds. Working: cloud cover; observed for the past and now, modelled after.
21. **Tide layer.** Three-dot menu > Tide. Working: tide shown on the map for the hour. "Layers off" in the same menu clears it.
22. **Time bar and play.** Drag the thumb, tap play, tap now. Working: the time label follows, play advances and pauses, now returns. Dragging moves only the time.
23. **Day bar.** Above the time bar, tabs for each day. Working: tapping a day jumps the time to that day; each tab says "max N kt" or "calm" for wind, "avg N%" for clouds.
24. **Map controls rail.** Compass (turn the map with heading), Features, and the 2D/3D button. Working: each has a name on a long press and a 44 px touch size.
25. **Features sheet.** Tap Features. Working: the map style (Satellite, Map, and 3D when on), the weather layer choices (Off, Rain, Wind, Clouds, Tide), and tools Viewfinder, Measure, Skyline.
26. **3D map.** The 3D button, or Map style > 3D. Off by default on the iPhone (Settings › Labs). Switched on: the clay model loads, or it says "3D needs more memory than this phone allows" with Back to 2D, and stays on 2D until you tap Try again. It never reloads the app in a loop. It is gone from the screen when Labs is off.
27. **Map banners.** "Special light near me" banner (fog, rainbows, colour). Working: it is only about the current spot (not a place 12 mi away), it never shows over the home or Sky pages, and it never covers the layer or compass buttons.

## C. Menu

28. **Menu.** Dock menu button. Working: a side panel with the spot name at top (tap it to go home), a close button, and eight rows (items 29 to 36).
29. **Plan a shoot.** Opens the Day sheet first (see 37). From there "Add positions" opens the planner.
30. **Best sky near me.** Opens the page of where the colour is tonight, with a map, a list and a spot page.
31. **Viewfinder.** The sun and moon through the camera. Needs a place and camera access. Working: a live view with the sun's path; "needs a place" page if no spot is set.
32. **Calendar.** Good days ahead, by the month. Working: days marked, tap a day for what is good.
33. **Saved spots.** Your places on this phone (see 42).
34. **Field report.** The card where you tell the app what it was really like. Working: rating buttons and a note saved on this phone.
35. **Settings.** See D.
36. **About.** How it works, the hit rate, privacy. Working: a version line, links to the how-it-works page.

## D. Settings (Menu > Settings)

37. **Settings groups.** Working: scrolls, every row responds.
    - Home spot, Use my location (asks each time).
    - Units: Wind, Height, Temp, Time (12 or 24).
    - Camera + lenses (Kit) and Drone.
    - Sky calls in my calendar (toggle, with a How it works row).
    - Alerts: Special light near me, Go alert, Live sky.
    - **Labs:** "3D and Fly (testing)" switch, off by default on the iPhone. Working: off hides the 3D button and Fly; on shows them. Turn it on to run the 10-opens test in docs/launch-checklist.md item 5.
    - Back up to a file, What leaves my phone, Data and credits, More (restore, export, clear, storage, AI key), About, Debug, Last errors.
    - **Show forecast details** (off by default): on, the Sky page's details get a "Forecast details ›" row to the old Sky color page (Canvas/Gap tiles, Compare the 5 forecasts, Week of skies, the cross-section, the NWS quote).
38. **What leaves my phone.** Privacy page. Working: lists what is sent and says the spot is rounded.
39. **Data and credits.** Credits page. Working: sources and licences listed.
40. **Debug.** Touch log, memory line, Show the home page, How it works. Working: only for diagnosis; the touch log toggle shows a box over the map.

## E. Day sheet, spots, search

41. **Find a spot.** Tap the spot name on home (or the pill in the planner). Working: a search box ("Search a beach, town or spot"), your saved spots, nearby places. It finds businesses by name with the town typed after ("Zekes restaurant Virginia beach" finds Zeke's), and street addresses typed without commas or with St/Ave/Blvd. Each result says name · type · town, with its distance. When nothing is found it offers "Paste a Google or Apple Maps link" (read on the phone; short links like maps.app.goo.gl can't be read and it says so) and "Drop a pin on the map". Some local restaurants are not in OpenStreetMap at all (Lynnhaven Fish House, Waterman's): for those, the pasted link is the way in. The list also has "Right here · near <town>" (never a frozen "Near you"; a rough phone fix is refused with a note to search instead). Pick a result and the home and map move there. It says the spot is kept on this phone and forecasts are asked for the spot rounded to about 0.7 mi.
42. **Saved spots.** Menu > Saved spots. Working: your named places with a count in the menu; add one with a name; remove one; picking one moves the app there. Export or import as a file is offered in the spots panel.
43. **Day sheet.** Menu > Plan a shoot. Working: the sun's height over the day on its light bands, a table by the hour, warnings, "Share as image" (draws a picture, then the iPhone share sheet) and "Add positions".
44. **Planner (Plan a shoot, after the Day sheet).** Positions, lenses, light and drone moves on the map. Working: add a position, move it, see its cone and sun ray.
45. **Sky cams sheet and Kit.** Cams: reached from the map's sheet and the Surf page's Cams tab. Kit: Settings > Camera + lenses. Working: Cams list has no repeats (one VB Pier, one Sandbridge); road cams fold into one closed row; Kit lists cameras, lenses and the drone, and saves.
46. **First run.** Fresh install only: the landing, then the persona picker, then up to three coach marks. Working: skippable, never shown again.

## Z. Hidden behind an off flag (do not test)

Each is in the code and off in src/config/flags.ts: Drone Plan tab (DRONE_PLAN_TAB), Drone wind rows (DRONE_WIND_ROWS), old Tide, Weather and Surf page bodies as the first page (TIDE_PAGE_OLD_FIRST, WEATHER_PAGE_OLD_FIRST, SURF_PAGE_OLD_FIRST), the old home (HOME_OLD), the menu cards (MENU_CARDS), several personas at once (ACTIVITY_MULTI), the Sun, Moon, Night page (SKY_SUN_MOON_NIGHT_PAGE), the old Wind page (WIND_PAGE_OLD_FIRST), the five-day wind bar (WIND_BAR_FIVE_DAY), the Sky color "N of 5" badge (SKY_AGREE_BADGE), the flat sky picture (SKY_PICTURE_FLAT), and the planner's extra doors from the map, Now and the Viewfinder (PLANNER_EXTRA_DOORS). If any of these shows up, report it as a bug.

---

## How to report

Take a screenshot of every numbered item above, on the iPhone, from the home-screen icon.

- **What to keep:** screenshots of screens that work and that you would use again. Name each with its item number (for example "10-sky-sunset").
- **What to take away:** screens you never opened, never need, or find confusing, or any that fail. Screenshot them too and add "cut" to the name, plus one line why.
- **Broken:** screenshot it, add "bug" to the name, and note the time and the spot you were on.

Send them all in one go. The next batch trims the app from your keep and cut piles.
