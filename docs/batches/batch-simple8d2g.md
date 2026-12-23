# Batch SIMPLE-8d-2g · back-off fix, then land 2–5 (23 Dec)

Continues 8d-2f (main at 7a08c20). Max 2 agents, one gate at a time, gate watchdog 60 min, hard stop at 4 h, wait if load is over 6. One gate per section, push after each.

## 1 · Weather back-off (blocks everything else)
The rule, decided:
- **Passive taps and page opens never clear the back-off.** Opening a page or tapping a stale Home tile respects it, and nothing extra goes out.
- **Only an explicit action clears it:** the Retry button, or pull-to-refresh. Those send one fresh request at once.
- **Order:** the explicit action clears the back-off first, then fetches. That's what keeps Retry working.

Tests:
- The weather audit, which fails on main 2 of 5, must pass 5 of 5.
- The refresh audit must still pass (Retry works).

Gate it alone, then land it.

## 2 · Sky floor (parked patch)
Land it. Answers to the README:
- **Haze:** it lifts a no-cloud call to "1, could be 2" only when aerosol optical depth shows real haze (above about 0.3). It never lifts the call to a plain 2.
- **Ranged grading:** "1, could be 2" grades as 1–2.
  - It's a hit if the truth is inside the range, and "within one step" if it's one outside.
  - Show the range on the record as it is. Don't round it to one number.
- **12 Dec Lynnhaven (called 1, real 3):** log it in the record as a miss. Don't tune for it now.

## 3 · Weather page, world-zoom clouds, freshness line (parked patch)
Land it as written.

## 4 + 5 · Section 0 answers (parked patch)
Definitions:
- **"Near" for marine alerts:** the spot is within 40 km of the edge of a marine zone polygon (distance to the polygon, not its centre).
- **"Ocean spot" for tides:** a spot whose beach faces open ocean, from the beach-facing data we already have (surf spots and E-facing beaches). Spots inside a bay, inlet or river are harbor spots.
- **Moon card:** it outranks the sunset card only when the sunset call is 2 or lower.

## Still parked
- 5.4 feathered edges: goes to the polish batch.
- GOES-West and the satellite cirrus check: after launch.

## Report (under 10 lines)
What landed (commit per section), the weather audit runs, gate time and peak load, what's still parked.
