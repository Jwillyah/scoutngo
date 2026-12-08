# SIMPLE-7b · Tue 8 Dec 7:56–8:02 AM phone check (add to the current parked-run queue)

## 1 · Surf now OVER-calls (after the S2.2 fix)
**At 7:56, VB:**
- Ours: 2–3 ft Poor · choppy · NE 11 kt onshore. Swell line "1.0 ft 13 s ENE".
- Surfline North End: 1–2 ft Poor, knee–thigh, N 12 g19 cross-shore. Primary 3.2 ft 5 s from 39°; secondary 0.5 ft 12 s E and 0.9 ft 7 s SE. Today 1–2, Wed Flat, Thu Flat, Fri 0–1.
- Buoys: 44099 Cape Henry 5.6 ft 6 s NE; 44087 Thimble Shoal 2.0 ft 3 s.

**The S2.2 fix swung too far.** Short-period (≤ 6 s) N–NE windswell breaks much smaller than its open-water height, and it's partly shadowed at VB.

**Fixes:**
- Breaking height scales with period (short-period energy discounted) and with the beach-facing angle.
- Keep the 7 Dec Sandbridge fixture (2–3 ft SE 7–8 s) AND add 8 Dec VB 7:56 (target 1–2 ft).
- The swell line shows the partition that drives the call (3.2 ft 5 s NNE), not the 13 s minor one.
- Log ours vs Surfline vs buoy every morning for 7 days in run-queue-3.md.

## 2 · Surf page design (land S2.3 per surf_A.png, plus these)
- **Week chart:** a real y-axis (0 / 1 / 2 / 3 ft, scaled to the week), bars in quality colors (grey now), size labels not overlapping.
- **No "Best" marker when every day is the same quality** (Sat "Best" among all 0–1 Poor is meaningless).
- **Home Surf tile:** labels collide ("2 ft" over "clean" at the right edge). One height label, top left; the clean label above the bars, never on top of the axis text.

## 3 · Weather page
- The live page is still the old design. W1 (wx_A.png) is in this run; it replaces it.
- **Remove "Back to now".** The header always shows NOW. Tapping an hour in the strip only highlights that hour inside the strip (and shows its values there); it never changes the header. Today, at 7:59 the header showed 10 AM "Few clouds · 48° · 7 kt" while the tiles showed now "Clear · 12 kt NNE", which reads as a contradiction.
- "Few clouds" vs Cloud tile "Clear": one sky word from one source (KORF METAR + satellite).

## 4 · Tide: still two pages (D3 in this run)
- The Surf/Tide/Wind/Buoys tabs → Tide and the home Tide tile → Tide are two different pages. Land D3: one Tide page, the same URL from both places.
- **Mirror morning:** one format everywhere ("Sat Dec 12 · low 6:23 AM"), not "Sat, Sun +1".
- **Station:** still "Buchanan Creek entrance" for near Norfolk. Use Sewells Point (8638610) for Norfolk harbor spots; for VB oceanfront use the nearest ocean station.
- **Water tile:** hide it when there's no reading, instead of showing "—".
