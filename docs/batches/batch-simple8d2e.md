# Batch SIMPLE-8d-2e · land the parked patches (22 Dec evening)

Continues 8d-2d (main at cc84dc1). Max 2 agents, one gate at a time, hard stop at 2.5 h, wait if load is over 6. Jwilly has quit WD Discovery (the ReportCrash load).

## 0 · Answers to the parked questions (docs/batches/simple8d2-parked/README.md)
- **Marine alerts:** only ask for marine zones when the spot is within about 40 km of a marine zone (coast or bay). That applies to Drone too. Inland spots ask nothing.
  - Where one event covers several zones, show the nearest zone's window (Thu 1 PM) as the headline.
  - The sheet adds one line: "Starts earlier offshore: Wed 4 PM."
- **Moon headline:** dropping the "Supermoon tonight" eyebrow at 375×667 is OK.
  - The moon card outranks the sunset card only when the sunset call is 2 or lower.
  - At 3 or higher, sunset color stays first and the moon is the second card.
- **6.3 freshness:**
  - Use the age form everywhere, Surf included ("Updated 40 min ago"). Tapping it shows the exact time.
  - Don't show "Open-Meteo best match". Say what we actually do: "Updated 40 min ago · 6 models blended" on weather, "· wave model + Cape Henry buoy" on surf.
  - The source detail lives in "How we got this".
- **5.3 clouds:**
  - Zoomed out, the tag reads "Global satellite · infrared · 3:00 PM". Zoomed in, "GOES-East · 3:10 PM".
  - Add GOES-West only if it's the same code path with another tile URL. If it needs more, park it for after launch.
- **5.4 seams:**
  - "Show satellite estimate" was off, the default.
  - The lighter block was over Canada and the North Atlantic. Check it against the Canada box edges (60°N, −52°, 49.5°N) first.
  - Fix: no hard cut at a coverage box edge. Feather the edge over a few tiles, and outside coverage show nothing at all, never a cut-off rain field.
- **Gate:**
  - Use the /tmp folders from the parked patch.
  - Set SCOUTNGO_TIMING_RUNS=1 for normal gates. A timing audit that fails gets rerun alone, up to 3 times, judged on the median.
  - The full median-of-3 pass runs nightly only.
- **Morning leftovers:**
  - The shoot card at 8 AM (1743 px): skip it. Plan a shoot v2 replaces that card.
  - Norfolk tide: an inland or harbor pin may use its harbor station, labelled by name. An ocean spot must use an open-coast station (Home now shows Virginia Beach, which is right).
  - The Drone chart under 24 px goes to the polish batch.
  - Unpinned audit clocks: pin them in section 1.

## 1 · Gate
- Apply docs/patches/8d2d-gate.patch with the answers above (TIMING_RUNS=1, rerun on fail, /tmp folders, pinned audit clocks).
- **Gesture audit fix.** It failed 2 of 3 runs alone ("only 3 of 6 drags arrived as flicks"). Make the synthetic drag deterministic (fixed velocity and step timing) so it measures the app, not the runner.
- **Tap paint.** The Weather tile takes 246 ms on main, alone, against a 230 ms ceiling, so this is real and not the patch. Find the slow part of the Weather tile's first paint and fix it. Don't raise the ceiling. Report before/after.
- Report gate time and peak load.

## 2 · Land the patches
- 5.1–5.3 (one patch, rebased), with the 5.3 tag wording above.
- 6.3, with the wording above. Run its 9 remaining audits.
- 5.4: the feathered edges as above.

## 3 · Sky floor fix (from 8d-2d 3b, not yet done)
- The 22 Dec sunset was called "A little" 2. In reality it was completely clear, a clean gradient: 1.
- "Pastel glow" (2) needs thin high or mid cloud, or real haze, toward the sun or overhead. With no cloud at all, the sun side scores 1 ("Clean gradient").
- The Belt of Venus (pink band opposite the sun on clear evenings and mornings) is its own line and never raises the score.
- The Why card said "Only a thin cloud band low on the horizon" and there was none. Log which model and field gave it. If station observations in the last 2 hours say clear, they win.
- Replay: 21 Dec sunset stays 2, 22 Dec sunset drops to 1, 11/12/13 Dec unchanged. Report the table.

## Park order if short
3 runs first after section 1 if time is tight (it's a truth fix). Then park 5.4, then 6.3.

## Report (under 12 lines)
Gate time and peak load, tap paint before/after, what landed, the sky replay table, what's still parked.
