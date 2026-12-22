# Batch SIMPLE-8d-2c · finish 8d-2, sky fixes from the 21–22 Dec truth (22 Dec)

Continues 8d-2b (main at 89f8cfe). Read `docs/design/truth-2026-12-21.md` first (attached; copy it in). **Max 3 agents, one gate at a time, hard stop at 3 h, wait if load is over 6.** Stop leftover wait loops first. Park in this order: 4, 3.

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
- **Tide station on Home:** the Home Tide tile names its station. Check the "near Norfolk" pin against NOAA's predictions for that station today. Surfline's ocean high at North End was 5:04p, and ours said 7:40p. Is it a harbor station or a bug?
- Gate and push.

## 4 · 8d-2 sections 6 and 7
- **6 · TV tower cams:** link-out only (WTKR first, then WAVY, 13News Now). Show the 1–3 that face the sun at the call time, using the same ±60° rule as 2.1.
- **7 · Settings, day sheet, calendar:** as in `batch-simple8d2.md`.

## Report (under 15 lines)
Leftovers first, then the sky replay table, then the phone checklist.
