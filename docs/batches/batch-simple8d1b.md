# Batch SIMPLE-8d-1b · finish 8d-1: docs, surf tuning to pass, shoot, leftovers (19 Dec)

Continues 8d-1 (stopped at d4a53bd with sections 0, 1 and 3 in). **Max 3 agents, one gate at a time, hard stop at 3 h.** Park in this order: 6, 5, 4.

## Rules
Same as 8d-1. Read `docs/batches/batch-simple8d1.md` for the full text of every item named here.

## 0 · Docs fast path, then commit the docs (first, 15 min max)
- **Gate fast path:** when every staged file is under `docs/` or `measurements/`, or is a `.md` file, the hook runs only the text checks (markdown lint, link check, no secrets). It skips the app build, browser and gesture audits, which can't be affected by those files. Any code file in the commit still runs the full gate.
- **Commit the docs:** batch-simple8d1.md, batch-simple8d1b.md, batch-simple8d-shoot-trim.md (attached now; it was missing) and the 3 design notes, through the fast path. Push.

## 1 · Surf: get the replay to pass (5 of 6)
Where we are (a1f5da0): Kitty Hawk 5.5 ✓, Sandbridge 15 Dec 4.2 ✓, Bluff 4.8, Nags Head 3.5, Sandbridge 13 Dec 1.6, 1st St 1.6.
1. **Nags Head 6.6 ft @ 7 s → 3.5 (expect 7–8):**
   - Short-period storm sea heading toward the beach must count in the energy sum. Only wind sea blowing *out to sea* is dropped.
   - Check whether 7 s gets classed as wind sea and thrown away, or capped by a period factor.
2. **Bluff 4.8 (expect 5–7):** check the handoff cell is open Caribbean, and check the 9 s period factor.
3. **Small days are swapped:** Sandbridge 13 Dec reads 1.6 (real 0–1), while 1st St reads 1.6 (real 2–3).
   - Check each spot's facing and exposure mask against the 76° ENE swell from that day.
   - Then add one small per-spot factor, kept between 0.6 and 1.6, in a public constants file. Each factor has a one-line reason, and is tuned on these truth-log rows: 1st St 12 Dec 3:08 PM and 13 Dec 9:12 AM, Sandbridge 13 Dec 9:37 AM.
   - It must not break the big-day rows.
4. **8d-1 surf items not done:** 2 (each model through the beach step, then combine), 7 (rating cap, plus "Fun or better" from the rating), 8 (size words), 9 (offshore chop), 10 (beach wind station plus one wordset).
- **Rerun the replay table** and report before/after for every row. If 5 of 6 is still out of reach, stop at the best honest result and say which row and why.

## 2 · Shoot (8d-1 section 2)
Per `batch-simple8d-shoot-trim.md`:
- Done always gives 2–4 positions, never "0 positions".
- Hide the weather layers and extra toggles on the plan map; weather shows only as read-only chips.
- The after-dark default and the night state.
- One Save offline.

## 3 · Sky leftovers
1. **8d-1 section 3, bullet 6 fixes:**
   - the radius ranking;
   - one color window time;
   - the brown strip;
   - one title, one marker style;
   - underline only real links;
   - the "thin cloud band" wording.
2. **The planner says "sun behind cloud"** when the sky call is overcast.
3. **Replay inputs for 9–14 Dec:** rebuild them from Open-Meteo's historical forecast data (the forecast as it was issued, not reanalysis) for Norfolk and Lynnhaven. Save them in `measurements/replay/`, and run the sky replay: 9 Dec 1–2, 11 Dec 4+, 12 Dec 3, 13 Dec 1–2, 14 Dec 1. Report the table.

## 4 · One-number sweep (8d-1 section 4)
## 5 · Privacy: what leaves the phone (8d-1 section 5)
## 6 · Alert wording and the drone tile (8d-1 sections 6 and 7)

## Report (under 20 lines)
Leftovers first, then the surf replay table (before → after), then the sky replay table, then the phone checklist.
