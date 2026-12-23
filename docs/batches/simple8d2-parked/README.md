# SIMPLE-8d-2: what is left after 8d-2f (22 Dec night, 00:04 stop)

Landed in 8d-2c:
- 1, the surf day view (0cbf08f);
- 3, the found fixes (c820429);
- 2, sky (5056315);
- 6.1, marine alerts (ca21ecf);
- 6.2, the full moon line (cb54523).

Landed in 8d-2f:
- 1, the gate (a timing audit runs once, alone; a failure reruns up to 3 times, on the median; gates in /tmp; deterministic gesture drags; pinned audit clocks) and tap paint (the page clock kept for the minute, the nowcast after first paint) (fba54c3);

Everything below applies on fba54c3. The stack 2 → 3 → 4/5 applies cleanly; its suite has 7371 passed (with the back-off WIP).

| Item | Patch | State |
|---|---|---|
| 2 sky floor | `docs/patches/8d2f-2-sky.patch` + `.msg.txt` | Ready: suite, tsc, lint and its own dry run pass. Its gate (21:40) failed the weather audit on a flake that is on main too (below), so I stopped it. |
| 3 Weather page, world-zoom clouds, freshness line | `docs/patches/8d2f-3-weather-fresh.patch` + `.msg.txt` | Ready. 11 audits pass. |
| 4 + 5 section 0 answers, best-sky clock, gesture holds | `docs/patches/8d2f-45-answers.patch` + `.msg.txt` | Ready: suite 7330, and its dry run passes (home fit, briefing, one surface, tap in, best sky, gesture). |
| weather back-off flake | `docs/patches/8d2f-weather-backoff-WIP.patch` | **Wrong as is.** Cause: tapping a stale Home calls requestRefresh, which clears the back-off, so the next source (the marine forecast) sends one request. The weather audit fails 2 of 5 runs alone on fba54c3, against 0 of 3 on cd05f16. The WIP makes a tap go through the back-off, but it breaks Retry: the refresh audit fails 3 of 3 with it and passes on main. That refused the combined 2–5 gate at 23:16; every other audit passed. Retry probably goes through the same tap first. Fix the order, then gate 2, 3 and 4/5. |
| 5.4 radar feathered edges | `docs/patches/8d2e-2-radar.patch` + `.msg.txt` | On today's real tiles the straight cuts go from 5 to 0, but tests/radarSeams.test.ts fails 11 box-edge checks at zooms 2–4. Polish batch. |
| GOES-West | none | It needs a second GIBS layer plus a longitude split and its own frame times, not just another tile URL. Parked until after launch. |
| Satellite cirrus check | `docs/design/sky-satellite-cirrus.md` | An idea, not built. Parked until after launch. |
| 4 cams, settings, day sheet, calendar | none | Polish batch. |

For Jwilly:
- **Haze:** real haze (a known AOD from 0.25 to under 0.5) still lifts a no-cloud call to 2, as 8d-2e said. 8d-2f says "only when the aerosol data shows real haze". Should it be a line only, never lifting the score? "Real haze" moved from 0.2 to 0.25 to match the air line.
- **Graded as a range:** only the no-cloud 1 is graded 1–2. Should the thin-high "could go 2–3" call be graded as a range too?
- **12 Dec Lynnhaven:** called 1 against a real 3. It's the one replay row more than one step off.
- **Moon:** only a Go (4–5) makes a home sky card, so the moon stays first at a 3. The home has one moment card, so "the moon second" isn't a second card; its line stays on the Sky page. Is a second card wanted?
- **Marine "near":** within 40 km of a shipped station, buoy or surf spot. A coast with none of those gets no marine lines. Accept that, or ship coastline data?
- **Ocean spot:** coastFacing says "open" or "island". The nearest open-coast station wins if it's within 6 km of the nearest station. OK?
- **A tap no longer lifts the weather back-off:** only pull-to-refresh and Retry get one try past it. This was the weather audit's intermittent failure. The old comment said a tap was "a person asking" like a pull.
- **Tap paint:** the Weather tile's first try still reads 149–159 ms, over its 150 ms budget but under its 230 ms ceiling. The Wind, Tide and Surf tiles are still 312–320 ms against their known ceilings.
- **Gate clocks:** 22 audits still use their own day; they're listed in tests/gateClock.test.ts.
