BATCH PLAN A SHOOT v2 · rebuild the planner from the approved mockups (27 Dec)

Mockups: ScoutNGo Design canvas, section "PLAN A SHOOT v2" (boards PS_Pick, PS_Plan, PS_Shot, PS_Kit, PS_Scout, PS_Lineup, PS_Drone). Build what they show, in the new brand look.

Why: the 22 Dec test produced no plan. No positions, no lens, no settings, no moon. The picked day (Wed 23) was ignored and the map opened on Tue 22 at 11:30 AM. Kit was empty, and it dropped me on the Kit page mid-plan.

RULES (don't re-open)
- The model proposes, code computes. Sun and moon positions (suncalc), bearings and distances (@turf/turf), field of view, moon size in frame, line-up distances, exposure, wind by height and frame size are all code. If the model is used at all, it only writes the one-line "what the shot is", and code overrides any number it gives.
- Nothing about the user leaves the phone. Kit, plans, calendar files and share cards are made on the phone. See-it-first links send a rounded spot (2 decimals) to the owner's site, never the user's location.
- Hide, don't delete: the old planner flow goes behind a flag.
- Personal kit stays in docs/private/jwilly-kit.json (gitignored). The public app ships with the pick list only.
- No house numbers or addresses on share cards. No em dashes in any text.

1 · Kit, once (PS_Kit)
- "What's coming with you?" Bodies, lenses, drone, each from "Pick from the list" (Sony, Canon, Nikon, Fuji bodies and lenses, DJI drones), plus "+ Add" for anything custom. A lens can be marked "not packing".
- Optional "How you shoot" line. Plans lean toward it, for example tighter framing or backlight.
- "Import a kit file" (local JSON). Saved on the phone only.
- Asked once, the first time a plan needs a lens. Never drops the user on the Kit page mid-plan; it opens as a sheet and returns to the plan.

2 · Pick the shot (PS_Pick)
- The spot header (name, walk distance) and "What's the shot".
- Code-suggested moments first, ranked for the next 7 days: full moonrise or moonset near sunset or sunrise, sunset, sunrise, golden hour. Each row gives day, time, direction, why ("rises ENE over the ocean, 31 min before sunset"), and a weather risk word from the existing forecast.
- A row of 3 buttons: Other time · Line-up · See it first. Kit summary at the bottom with Edit.
- The picked day and time are the plan's moment everywhere. "Now" is never kept after a different day is picked. Test: pick Wed 23 → the map and every chip show Wed 23 at the picked time.

3 · The plan (PS_Plan)
- Header: the shot, the day, spot, number of positions and the window ("VB Pier · 3 spots · 4:35–5:21p").
- Chips show the planned moment, not now: "Moon 4:21p ENE · Sunset 4:52p WSW", plus one condition chip ("Gusts 30+ kt · no drone").
- Map with 2–3 numbered positions. Each has a cone for its lens's field of view at the planned focal length, the sun and moon direction lines at the planned time, and a time bar over the window. Cones are on by default.
- One card per position: what the shot is, best time, where to stand, body and lens at focal length, settings, support (tripod). "Steps, settings and the line-up ›" opens section 4.
- Positions are chosen in code from the target (pier end, horizon point), the sun or moon bearing and the kit. The light for each position (front, side, back, silhouette) is classified in code.

4 · One spot (PS_Shot)
- Where to stand, in plain words with the computed numbers ("Waterline, about 900 ft south of the pier, so the pier end sits at 57°. Slide about 30 ft south every 5 min to keep the moon on it.").
- Body, lens, settings at the best time (from the exposure code), and moon size as % of the frame (computed from focal length and sensor).
- A step-by-step timeline for the day (arrive, moonrise, clears the haze at 2°, sunset, darker settings, last light). Settings change when the light changes.
- "Weather is the risk" box from the forecast, with when we check again.
- Add to calendar: a local .ics with alarms (for example 4:00 and 4:15). Viewfinder. "Saved on this phone."

5 · Find a line-up (PS_Lineup)
- Target: any picked point (default the pier end). Moon or Sun, Rise or Set, Full only.
- Searches 12 months. Lists the times the body rises or sets behind the target: date, time, % lit, minutes before or after sunset, and where to stand ("Stand ≈ 860 ft south").
- Default filter: moons over 90% lit that rise within an hour of sunset.
- The pier geometry comes from the map data (OSM pier way), not a fixed 1,300 ft guess. Standing spots must be on the beach, not in the water or a building.

6 · See it first (PS_Scout)
- Look around: Street View and Apple Look Around links. Live cams facing the shot first (free first, paid marked). Traffic cams near here (link-out only). Good to know: hours, photos people took, airspace (in-app).
- Every link opens on the owner's site. No embedded video, no frame processing.

7 · Drone spot (PS_Drone)
- One extra card when the kit has a drone and the wind allows it: the shot (for example top-down of the pier shadow), the time window, height, frame size on the ground (computed from the camera FOV and height), wind by height against the drone's limit, airspace (LAANC needed or not), TFR check link, battery for the window. Add to calendar · Preflight.
- If gusts are over the limit, no drone card, and the header chip says why.

8 · Clean-up
- The old wizard, the old Kit page leftovers ("02" numbering, the white square where the drone icon should be, "Shelve") and the old navy look go behind the flag.
- Day sheet, Plan and map sheet use the new brand look.

PROOF (replays, all in code tests)
- 23 Dec, VB Pier: moonrise 4:21 PM at about 55°, 99.8% lit, clears 2° about 4:35 PM, sunset 4:52 PM at 241°, last light 5:21 PM. The plan's chips and timeline match within 2 min and 2°.
- Line-up for the VB Pier end, on the real pier: 864 ft (263.4 m) end to end, bearing 81.7°, the beach 534 ft back from the end (measurements/2026-12-27-vb-pier.md). 23 Dec ~260 ft S, 21 Jan ~210 ft S, 20 Feb pier base, 21 Mar pier base, 19 Apr ~220 ft N. Each within 15% of the real pier's trigonometry, on the sand (tests/pierLineupReplay.test.ts). The earlier table (860 / 760 / 280 ft S, base, 330 ft N) was worked from a 1,300 ft guess for the pier; it stays only as the code's check against its own inputs.
- Calibration venue Brew River Dock Bar, Salisbury MD (38.3648, -75.6069): at midday the south bank comes out as the strong position.
- The picked-day test from section 2.
- tsc -b, oxlint --deny-warnings, npm test, style, colour, speed and offline audits. Screenshots 390×844 of each board's screen, side by side with the mockup, in a contact sheet.

RULES
- Run `caffeinate -dimsu` for the whole run so the Mac doesn't sleep.
- Gate watchdog 60 min, max 2 agents, one gate at a time, wait if load is over 6. Group into at most 4 gates (1+2, 3+4, 5+6, 7+8). Push after each gate. Revert a section that fails twice and move on. Hard stop 6 h.
- Quit WD Discovery and Creative Cloud if they're back.
- Don't ask, log decisions.

REPORT (under 12 lines): per section landed / parked, the replay results, the real pier length, anything decided.
