# Batch SIMPLE-8d-2 · polish: maps, surf week, Home (14 Dec)

Run after 8d-1 has pushed. **Max 2 agents, one gate at a time, hard stop at 2.5 h.** If time runs out, park in this order: 7, 6, 3.

## Rules
Same as 8d-1. Mockups to match: `surfweek2.png` (option C) and `surfday.png` (in `docs/mockups/`; if they're missing, ask in the report and build from the text below).

## 1 · Two maps rule, and rendering
- **Off** clears the layer in place, on the same map. One zoom level is shared across chips.
- **Radar and clouds:**
  - no hard-edged forecast box or seam (the lighter rectangle east of VB, 14 Dec);
  - no grey square around the marker;
  - no blocky clouds;
  - tiles fade in.
- **Clouds move like radar:**
  - live satellite frames every 10 min;
  - the forecast crossfades between steps, or drifts with the cloud-level wind.
- **Time label:** no day name when it's today.
- **At the world zoom,** labels, the marker and the coastline line up (one projection).

## 2 · 7 days on the weather map
Live · 24 h · 3 days · 7 days. Days 4–7 are 3-hourly and labeled "less sure".

## 3 · Surf home: "This week" strip (option C)
- **Each day:** the day name, size, morning · midday · afternoon marks, and the rating word.
- **The best day** is outlined, with a line under the strip: "Best: Tue morning · …".
- **NWS advisory days** are marked.
- **Tap a day** to open the Surf page on that day.
- **Cleanups:**
  - drop the "ankle high" repeat on the surf tile and "· forecast" on the weather tile;
  - when the moment card is about surf, the tile doesn't repeat it.

## 4 · Surf page: per-day view (surfday.png)
- **Layout:** the strip on top, then a day header, three part cards, hour-by-hour bars with wind, and Swell / Tide / Water / Light tiles for that day.
- **One shared time cursor:** drag across the hours and the wind, tide and light rows follow.
- **Model-run line at the bottom:** "Forecast from 12:20 AM · next update ~1:20 PM".

## 5 · Home fit and finish
- **Nothing clipped:**
  - the Sky tile's bottom labels;
  - the surf tile's time labels;
  - the Tide tile's curve (give it its height back);
  - the alert line (wrap it, never past the right edge).
- **Labels:** the Sky tile says sunrise once; the Drone tile's scale label is clear ("25 kt" vs "limit 23"); the surf bars get a key.
- **Keep the stacked two-line advisory banner.**

## 6 · Sky cams: TV tower cams (link-out only)
- **Start with WTKR Tower Cams:**
  - the Bay Cam faces W, for sunsets;
  - the Beach and Hampton U cams face E.
- **Then** WAVY and 13News Now.
- **Show** the 1–3 cams that face the sun at the call time.
- **Only link out:** each cam opens on its owner's site. No frames are pulled or processed.

## 7 · Settings, day sheet, calendar
- **Settings:** one Home list with toggles and up/down arrows; Just weather at the bottom.
- **Day sheet:**
  - fill or hide the empty columns;
  - show tomorrow after dark;
  - the date box stays on screen.
- **Calendar:**
  - Event icons show (the Geminids icon was blank).
  - Add "hidden by cloud tonight" when the cloud cover is high.
  - Remove the empty space at the bottom of the day card.

## Phone checklist
- Weather map: Off clears in place; no rectangles or seams; clouds move; 7 days works.
- Surf home strip and the per-day page match the mockups; the cursor syncs.
- Home on a small phone: nothing clipped.
- Sky › cams: the right tower cam for sunset opens the owner's page.
