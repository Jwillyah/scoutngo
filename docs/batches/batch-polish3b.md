BATCH POLISH-3b · follow-up to POLISH-3 (25 Dec). Run after POLISH-3 lands. Fixes only.

1 · Fresh install must look like the real app
- After deleting and re-adding the Home Screen app (25 Dec 11:30), Sandbridge Home showed only Weather, Surf, Tide, Wind (no Drone, Sky or Plan a shoot), a big empty gap above Map, "NWS" tags on Fri and Sat, and Surf 2–3 ft. The old install 15 min earlier said 3–4 ft Fair (Surfline 3–4 ft, so 3–4 was right).
- Check the first-open "What do you do?" picker (Surf, Shoot, Drone, Fish/boat, Just weather) still shows on a fresh install, and that its pick sets the Home layout. Report whether it showed.
- Every setting, flag or saved choice a fresh install lacks defaults to the current design: grey Surf page, all Home tiles for the picked activity, the new week strip. No empty gap above Map.
- The surf number comes from the same selector on a fresh install as on an old one. Find why the fresh install used the NWS surf forecast (2–3 ft) instead of the blend (3–4 ft). Test: empty storage + the 25 Dec fixture → 3–4 ft, no "NWS" tag.
- Test: a cold start with empty storage renders the same Home as a used install with the same data and the same pick.

2 · Landing page matches the app
- The app is weather-first for everyone, but the landing page leads with surf and has no weather row.
- Line under the headline: "Weather, surf, light, drone and tide for any spot. Free and open source. Your spots stay on your phone."
- "Example · what you'll see" order: Weather first (temp, rain timing, wind, e.g. "52° · dry until 4 PM · 8 kt NW"), then Surf, Shoot, Drone, Tide. Wind moves into the Weather row (keep "the whole map, live" as Weather's sub-line).
- Example values use our real words: surf "Fair", not "Fun".
- Keep "Where's the color tonight?" and "Open ScoutNGo" as they are.

3 · Home surf tile: show the day, not five green boxes
- 25 Dec 11:40, "near Norfolk" Home: the Surf tile's strip is 5 equal green boxes (now, 1p, 3p). It shows no height and no best window. The Surf page's "Next 24 h · height and quality" bars say much more.
- Make the Home strip a mini version of that chart, from the same selector: bar height = surf height, colour = quality, a "now" line, and the best window outlined with its label ("Best 10a–dark").
- Same daylight span the tile already uses. No new data.

4 · Tide station regression (Buchanan Creek is back)
- 11:40, fresh install, "near Norfolk": the Home Tide tile says "Buchanan Creek · low 6:14p, high 11:20p", and the Surf page for Virginia Beach shows the same creek times (high 10:57a, low 6:14p). The open-coast VB station was fixed in 8d-2c; Sandbridge showed low 2:35p from its own station the same morning.
- The Surf page always uses the surf spot's own open-coast station, never the user's nearest station.
- The Home Tide tile: for a weather/general Home, use the nearest station with the place named; when the Home has a surf spot, the tide follows the surf spot.
- Find why a fresh install picks the creek (likely a missing saved spot/station default; see section 1). Test: empty storage + Norfolk location → Surf page tide = VB open-coast station.

5 · Home weather tile: "B with colour" (approved mockup, canvas HOME TILES v2)
- No station line on Home ("Norfolk · 10:51 AM" moves to the Weather page only).
- Header: WEATHER label, big temp, condition icon, condition sentence and H/L on the right.
- Icons above each hour (sun gold, cloud light grey, rain blue).
- The hourly row becomes a temperature curve tinted by temperature (cold blue → teal → amber), with each hour's temp labelled, a "now" dot, sunset marked with a dashed line and the dark hours shaded.
- Chips under it: rain timing ("Dry all day" / "Rain from 3 PM") and fog. Rain hours draw as blue bars under the curve.
- The tile background follows the sky: blue with a soft sun glow when sunny, grey when overcast, deep navy at night.
- Everything from the existing weather selectors. No new data.

6 · Tide: scrub on the tile AND on the whole Tide page (canvas HOME TILES / v2)
- Home tile: default shows the next turn, the curve, now dot, night shaded. Drag the line and the readout follows ("4:10p · 1.2 ft · falling"); swipe sideways for Sat and Sun.
- Tide page: day chips across the top (Today, Sat, Sun, Mon, Tue ›, swipe or tap). A big curve 6a to 6a with night shaded, now marked, every turn dotted. Drag anywhere on it: the big readout shows time, height, rising/falling, and time to the next turn. The four turns as a 2×2 grid below. Shoot chips: "Sunset 4:53p · rising tide", "Full moon · bigger range".
- Model tides (EOT20) show the curve and times only, never heights, as TIDES-1 decided.
- 44 px touch target for the drag, works with one thumb, no page scroll while dragging horizontally.

7 · Sky page bugs (25 Dec 11:43, near Norfolk)
- "THE LIGHT" heading is drawn on top of "Updated 3 min ago · HRRR + GFS + ECMWF + ICON + GEM". Put the updated line under the timeline or in How we got this.
- The WHY card says "Only a thin cloud band low on the horizon" on a Flat (1) call with clear sky. Same false reason as 22 Dec. WHY must come from the same inputs as the score: clear sky → "Clear sky. Nothing up there for the sunset to light." Add a test with a no-cloud fixture.
- The Color tonight map still shows mismatched imagery strips on the left and right edges (green bands). Use one imagery source for the whole frame, or crop to it.

PROOF: tsc -b, oxlint --deny-warnings, npm test, style + speed audits. Screenshots 390×844: landing page, fresh-install Home for Surf and for Shoot, used-install Home, Tide page mid-drag, Sky page.
RULES: two gates (sections 1–4, then 5–7), watchdog 60 min, max 2 agents, wait if load is over 6, hard stop 4 h. Push after each gate. Revert a section that fails twice. Don't ask, log decisions.
REPORT (under 10 lines): whether the picker showed, why the fresh install used NWS, why the creek tide came back, what landed per section.
