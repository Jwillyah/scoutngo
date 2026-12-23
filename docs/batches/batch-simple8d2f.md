# Batch SIMPLE-8d-2f · regate and land (22 Dec night)

Continues 8d-2e (main at 2928300). Max 2 agents, one gate at a time. **The gate watchdog is 60 min** (a full gate takes about 50). Hard stop at 4 h, wait if load is over 6. Land in this order, one gate each, push after each.

## 1 · Section 1 of 8d-2e (gate changes + the tap paint fix)
- Regate as is. It passed everything it ran before the watchdog cut it.
- Tap paint still swings between 110 and 250 ms. Spend at most 30 min looking for the ~100 ms first-frame task (style or layout). If you find it, move it after first paint. If not, land as is and note it.

## 2 · Sky floor, with Jwilly's decision
The replay shows 21 Dec sunset and 22 Dec sunrise dropping to 1 because no model had any cloud, yet the real sky had thin high streaks. That's a data miss, not a rule miss. Decision:
- **A clear airport report never cancels high cloud.** ASOS only sees cloud below about 12,000 ft, so "CLR" says nothing about cirrus.
- When the models show no cloud at all, score 1 with a second line: "Could be 2 if thin high cloud shows up · look at the sky".
  - The record grades it as 1–2, so 21 Dec (2–2.5), 22 Dec sunrise (2–3) and 22 Dec sunset (1) all land within one step.
- Next step, parked for after launch: a satellite check for thin high cloud toward the sun, from the GOES tiles we already load, computed in code. Write it into docs/design as an idea and don't build it.
- **Haze band:** only when the aerosol data (Open-Meteo aerosol optical depth) shows real haze. Otherwise no haze line.
- Replay table again: 21 Dec sunset, 22 Dec sunrise, 22 Dec sunset, 11/12/13 Dec.

## 3 · 5.1–5.3 + 6.3 (Weather page, world-zoom clouds, freshness line)
- Regate and land.
- **GOES-West:** only if it's the same code path with another tile URL. Otherwise park it.

## 4 · Section 0 answers from 8d-2e (not started)
- Marine alerts only for spots within about 40 km of a marine zone, Drone included.
- The nearest zone's window is the headline, with "Starts earlier offshore: …" in the sheet.
- The moon card outranks the sunset card only when the sunset call is 2 or lower.
- Ocean spots use an open-coast tide station. Harbor or inland pins may use their harbor station, named.

## 5 · Leftover README questions
- **Best-sky audit clock:** pin it like the other audit clocks.
- **Gesture hold-before-release:** follow the app, not the test. A flick has no hold and a drag-to-scrub does. Make each test match the gesture it tests.
- **5.4 feathered edges:** stays parked. Fix the 11 box-edge test failures in the polish batch.

## Report (under 12 lines)
What landed (commit per section), gate time and peak load, tap paint runs, the sky replay table, what's still parked.
