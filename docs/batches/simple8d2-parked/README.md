# SIMPLE-8d-2: what is left after 8d-2c (22 Dec, 11:01 stop)

Landed in 8d-2c: 1 surf day view, tide fallback and one week view, plus the
one surface audit's pinned clock (0cbf08f); 3 found fixes (c820429).

| Section | Patch | Applies on | State |
|---|---|---|---|
| 2 sky | `docs/patches/8d2c-sky.patch` | c820429 | Gate killed at its 45 min limit (10:56): load 13–20, 11 audits timed out at 900 s (screenshot timeouts), none reported a problem. Its dry run passed 11 of 12 audits; the twelfth was one surface's 1743 px, fixed in 0cbf08f. Regate on a quiet machine. Replay table in its message and in `measurements/2026-12-22-sky-replay-21-22.md` (in the patch). |
| 4 cams, settings, day sheet, calendar | none | | Not started. |

For Jwilly:
- Shoot card: 1685 px against its 1688 px limit at the pinned 10:30 AM, 1743 px at 8 AM real time (an overflow on the phone). Collapse the field pack (161 px) or the suggested positions (162 px) to one row?
- Tide at the "near Norfolk" pin: Buchanan Creek entrance (8638854), right to the minute against NOAA, 2 h 45 min behind the ocean (measurements/2026-12-22-tide-norfolk.md). Prefer the open-water station within 20 km, or the nearest ocean station when Surf is picked?
- Drone chart: 10 looks (375×667 with advisory + fog, 390×664 with advisory) still under 24 px; make the tile taller or drop its time words there.
- Sky (in the parked patch): keep the ±60° facing rule on? First Landing's data faces 300°, so it is not a sunrise pick; change its facing?
- A US tide still loading at 5 s says "No tide station nearby" until NOAA answers.
- Unpinned audit clocks: bestsky, near banner, planner and two weather-map sections set a page clock the fake forecast doesn't share.
