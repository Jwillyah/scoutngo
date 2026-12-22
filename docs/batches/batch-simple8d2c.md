# Batch SIMPLE-8d-2c · finish 8d-2, sky fixes from the 21–22 Dec truth (22 Dec)

Continues 8d-2b (main at 89f8cfe). Read `docs/design/truth-2026-12-21.md` first (attached; copy it in). **Max 3 agents, one gate at a time, hard stop at 3 h, wait if load is over 6.** Stop leftover wait loops first. Park in this order: 6.3, 6.2, 4, 5.4, 3.

## Rules
Same as 8d-1. The model proposes, code computes; one selector per number; hide, don't delete.

## 1 · Surf day view (parked patch)
- Apply `docs/patches/8d2-surf-day.patch`.
- **Tide fallback:** any Tide tile that's still "Asking for the tide…" after 5 s, or has no station, says "No tide station nearby". This fixes the Bali abroad audit.
- **One week view:** the week strip replaces the old 7-day chart on the Surf page. Keep the old chart behind a flag.
- Gate and push.

## 2 · Sky (truth notes, 21 and 22 Dec)
1. **Facing:** a spot only qualifies for sunrise or sunset if its view faces within ±60° of the sun's azimuth (suncalc, in code). Crab Creek ("faces SW") and Lynnhaven ("faces WSW") can't be sunrise picks. Test: 22 Dec, sun at 119°.
2. **Headline:** when a nearby spot beats here, the headline reads "Flat here · Good 9 mi NE at Ft Story", not just "Flat".
3. **Freeze the call** when the color window opens.
   - During the window, show "Called X · now looks Y".
   - After the window, show "This morning: called X".
   - Store the frozen calls on the phone, for the record page later.
4. **Window start:** the color window opens at sun −8° when high or mid cloud is present. Mirror it after sunset.
5. **Clipping:** the bottom line on the Sky page clears the footer.
6. **Sky floor:**
   - Clear low and mid cloud toward the sun, with clean air → at least 2 ("Pastel glow").
   - Thin high cloud overhead or toward the sun → 2–3.
   - The overcast cap still wins when the gap is shut.
- **Replay:** 11 Dec (4+), 12 Dec (3), 13 Dec (1–2), 21 Dec sunset (2–2.5), 22 Dec sunrise (headline 2–3, at Ft Story 3). Rebuild what you can from the historical forecast data, as in 8d-1b, and report the table.
- Gate and push.

## 3 · Found fixes
- **Small screens:** under 360 px, the Weather tile drops one hour column so nothing overlaps.
- **Drone chart:** 24 px minimum height; drop the scale labels if there's no room.
- **Test clock:** the gate's fake forecast uses the same clock as the weather-map audit (the real cause of "No wind here").
- **Tide station on Home:** the Home Tide tile names its station. Check the "near Norfolk" pin against NOAA's predictions for that station today. Surfline's ocean high at North End was 5:04p, Windy's was 5:45p, and ours said 7:40p. Is it a harbor station or a bug?
- Gate and push.

## 4 · 8d-2 sections 6 and 7
- **6 · TV tower cams:** link-out only (WTKR first, then WAVY, 13News Now). Show the 1–3 that face the sun at the call time, using the same ±60° rule as 2.1.
- **7 · Settings, day sheet, calendar:** as in `batch-simple8d2.md`.

## 5 · Weather page and map at world zoom (22 Dec 10:10 AM screens)
1. **The box is still there:** the "Just weather" Home still has the dark square panel behind the big temperature. Use one shared header with the Weather page, with no box. If the box is the rain or sun scene, make it full-bleed behind the whole page or drop it. Check whether the earlier header prompt landed. If it did and this is a regression, say so.
2. **Scroll clear:** the 7-day list still slides under the Map button (the last row is cut off). The list scrolls clear of the footer and the Map button on both pages.
3. **Clouds at world zoom:** GOES-East only covers the Americas, so zoomed out it shows a dark edge. At zoom 0–3, use NOAA's global geostationary mosaic (GMGSI, hourly, public; IR at night) through our function. At zoom 4+, keep GOES-East/West at 10 min. The tag names the source and the frame time.
4. **Radar at world zoom:** rain draws (mostly dry in the East today; patches in the Midwest, the Gulf and Europe are real), but there are hard rectangular seams. One part of the basemap is a lighter, different-zoom block (Canada / North Atlantic). Load the tiles at one zoom, fade them in, and leave no rectangles. Where there's no radar coverage, show nothing rather than a block.

## 6 · Marine alerts and the full moon (22 Dec 10:34 AM)
1. **Gale Watch missing (bug):** NWS has a Gale Watch for our coastal waters, 7 PM Wed to 1 PM Thu (TWC shows it), and our alerts row shows nothing. Likely cause: we only ask for the land zone. Also fetch active alerts for the marine zones next to the spot (the coastal ANZ zones within ~40 km, found from the snapped 0.02° cell through the function; no exact point leaves the phone). Show marine alerts on Home, Surf and Drone in plain words ("Gale Watch, Wed 7 PM to Thu 1 PM: winds 34+ kt offshore"). Test it live on this watch and with a stored fixture. Report the zones queried.
2. **Full moon headline (parkable):** promote the parked "moon + sunset combo line". On days when the full moon (≥95% lit) rises within 90 min of sunset, Home and Sky get one line: "Full moon rises 4:xx PM ENE, xx min before sunset." Computed with suncalc on the phone. Check the rise time against the Naval Observatory within 5 min for 23 Dec at VB. Tapping it opens Sky › Moon › Next big moonrise.
3. **Freshness line (parkable):** every forecast page shows the same quiet line in the same place: "Updated 40 min ago · ECMWF + HRRR" (the run time and the models actually used, from one shared selector). Some pages already have "Checked 7:52"; make them all match.
4. **Surf check today:** report our 22 Dec 1 PM surf for the VB oceanfront next to Windy's raw model wave (2.3 ft, 9.8 s, from the E) and Surfline. A note only, no tuning.

## Report (under 15 lines)
Leftovers first, then the sky replay table, then the phone checklist.
