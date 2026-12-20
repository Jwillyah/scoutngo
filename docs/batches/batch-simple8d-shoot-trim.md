# SIMPLE-8d · Shoot mode trim for launch (from the 11 Dec 8:23 PM walkthrough)

Rule: hide, don't delete. Nothing new unless it's on the launch list. Take things away until the plan flow does one job: **where to stand, when, with what lens.**

## Two maps, never combined
- **Weather map:** what the sky is doing. Wind · Rain · Clouds · Off chips, live/24 h/3 days.
- **Plan map:** where to stand. Sun, shadows, buildings, positions, cones, airspace.
- Neither map ever shows the other's layers, and you never switch between them in place.
- The plan map shows weather only as read-only chips in the top strip: sunrise, wind, sky, tide. Tapping a chip opens the weather map (or the tide page) and back returns to the plan.
- The chips use the same shared selectors as the home (one-number rule). On 11 Dec the plan chip said "Overcast" while the home said "Partly cloudy".

## Plan map › Map panel: keep vs hide
**Keep:**
- Sun and moon lines (one toggle; drop the separate Sun arc and Moon path rows)
- Shadows
- Buildings / 3D (one control: the 3D button on the map; drop the duplicate 3D in Map style)
- Cones (on by default when positions exist)
- Airspace (Drone or Both only)
- Map style: Satellite · Map
- Tools: Viewfinder, Measure

**Hide for launch:**
- The Weather row (Off/Rain/Wind/Clouds/Tide)
- Lightning, Warnings, Storm tracks, Hazards (weather map's job, or not needed)
- Labels toggle (labels always on at a sensible zoom)
- Terrain shading ("flat here")
- Light map ("needs the scan")
- Skyline tool

## The core fix: Done must produce positions
- Today, tapping Done on step 3 lands on "6:03 AM–7:45 AM · 0 positions · That window is not now · Plan for now" with a small "+ Suggest" button. The main output of the app is missing.
- **Fix:** Done runs Suggest automatically and lands with 2–4 positions on the map. Each position gets a numbered marker, a cone, and a card with the bearing, lens/focal length and light type. All of it is computed in code; the model only proposes.
- Never show "0 positions". While it's working, show "Finding spots…". If nothing qualifies, say why and offer one fix ("No clear line to the sun within 1,312 ft · walk farther?").
- The Both · Ground · Air tabs only show when Both was picked.

## Wizard (Where → When → How)
- The 3 steps are good, keep them.
- **When:** after dark, "Now" makes no sense for a shoot. When the light is over, default to the next good window ("Sunrise tomorrow 7:07a") and label Now as "Now (dark)".
- The selected window and the plan map must agree. Today, picking Now produced a 6:03–7:45 AM window and "That window is not now".
- **How far can you walk:** 1,312 ft is a converted 400 m. Use round steps: 500 ft · ¼ mi · ½ mi · 1 mi.
- The wizard screen shows a hamburger, the map shows a back button. Use back (‹) on both.

## Plan sheet (below the map)
- **Save for offline is shown twice:** the "Save for offline" box, then "This venue is saved for offline · Take this area offline · Saved on this phone 6 areas". Show one row: "Saved for offline · 2.2 MB", with the manage link inside it.
- Order: positions → Add to calendar → flight restrictions (Drone/Both) → Save for offline → the detail rows (Cloud along each view, Wind at flight height).

## Night state
- After sunset, hide the Sun and Shadow labels and the floating "8 AM" sun-path label in 3D. Show one line instead: "Sun's down · next light 7:07a".
- The 3D night view with lit windows is good; keep it.

## Day sheet
- Cloud, Wind kt and Rain columns are all dashes. Fill them from the forecast, or hide the columns until they have data.
- After dark, default the day to tomorrow.
- The Day field runs off the right edge of the screen. Fit it.
- "Golden 7:07 AM" wraps to two lines. Shorten to "Golden 7:07a".

## One-number checks
- The tide chip on the plan map (High 9:08p, Virginia Beach) vs the home (High 11:43p, near Norfolk): different spots can be right, but the chip must name its station.
- Sky word: the plan chip and the home tile use the same selector.
