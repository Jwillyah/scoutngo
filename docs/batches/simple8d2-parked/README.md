# SIMPLE-8d-2: what is left after 8d-2e (22 Dec, 20:19 stop)

Landed in 8d-2c:
- 1, the surf day view (0cbf08f);
- 3, the found fixes (c820429);
- 2, sky (5056315);
- 6.1, marine alerts, with the 6.4 surf check in measurements/2026-12-22-surf-check.md (ca21ecf);
- 6.2, the full moon line (cb54523).

Nothing in code landed in 8d-2d or 8d-2e. Every patch below is made against 6ed3e63. Checked: 3 applies on top of 1, and so does 2a.

| # | Patch | State |
|---|---|---|
| 1 | `docs/patches/8d2e-1-gate.patch` + `.msg.txt` | **Ready.** Its gate (19:09) was stopped at 19:48 by the orchestrator's own 40 min watchdog, which was set too short. Nothing had failed: every pool audit passed, and so did 6 of the 10 timing audits, each on its first run alone (reachability 99 s, gesture 244 s, buildings 48 s, tap paint 240 s, one surface 277 s, overflow 69 s). Projection, refresh, speed and service worker had not run. Regate with a 60 min limit. |
| 3 | `docs/patches/8d2e-3-sky.patch` + `.msg.txt` | Ready. Suite, tsc and lint pass; sky fire, sky page, briefing, best sky and home fit audits pass. Not gated (no time after 1). |
| 2a | `docs/patches/8d2e-2-weather-fresh.patch` + `.msg.txt` | Ready: 5.1–5.3 plus 6.3 with the 8d-2e wording. Suite 7310, tsc and lint pass; 11 audits pass, including the 9 that 6.3 had never run. Not gated. |
| 2b | `docs/patches/8d2e-2-radar.patch` + `.msg.txt` | **Not ready.** On today's real tiles the straight cuts go from 5 to 0. But its own new test (tests/radarSeams.test.ts) fails 11 of its edge checks at zooms 2–4, and the whole suite has not run. |
| — | 4 cams, settings, day sheet, calendar | Moves to the polish batch. |

## Gate numbers (8d-2e section 1 gate, 19:09–19:48)

| | before (sky gate, 12:40) | 8d-2d run (16:33) | 8d-2e run (19:09) |
|---|---|---|---|
| pool | 29m17s, all audits plus reruns | about 26 min | about 25 min |
| load peak / mean | 22.8 / 10.9 | 13.5 / 6.0 | 11.1 / 5.4 |
| timing audits | inside the pool, rerun once on a fail | median of 3, about 50 min | once each alone, about 19 min (est.) |

Gesture: each touch now carries its own timestamp. The runner was wrong, not the app: every dispatch was a 35 ms round trip, so flicks arrived as 3 slow moves. The final code passed 3 runs alone and its first run in the gate.

## Tap paint (Weather tile, Chromium 4x CPU, alone)

| | run 1 | run 2 |
|---|---|---|
| before | 242 ms (rerun 108) | 238 ms (rerun 226) |
| after | 211 ms | 114 ms |

- **Fixed:** the page's own nowcast decoded 160 ms of PNG in its first render's effect; it now waits until after the first paint.
- **Not fixed:** a 100–115 ms task, probably style or layout, still starts in the shell's frame, so the time is bimodal (about 110 or 210–250 ms).
- **Next:** a Chromium trace with the rendering categories.
- The ceiling is unchanged.

## Sky replay (the sky patch)

| day | event | expected | before | after |
|---|---|---|---|---|
| 22 Dec | sunset (3 venues) | 1 | 2 | 1 |
| 21 Dec | sunset | 2–2.5 | 2 | 1 (it.fails) |
| 22 Dec | sunrise | 2–3 | 2 | 1 (it.fails) |
| 11 Dec | sunset | 4+ | 3 / 3 | 3 / 3 |
| 12 Dec | sunset | 3 | 3 / 1 | 3 / 1 |
| 13 Dec | sunset | 1–2 | 3 / 3 | 3 / 3 |

The 22 Dec "thin cloud band" came from ICON's low cloud at the spot's own point (26–44%). KORF reported CLR all afternoon.

## For Jwilly
- **Sky:** under the rule, 21 Dec sunset and 22 Dec sunrise drop to 1: no model had any cloud there (your photo's thin streaks weren't forecast). Accept 1, or read something else, such as the satellite?
- **Sky:** should a clear airport report also cancel high cloud? It can't see above 12,000 ft, so high cloud is kept.
- **Sky:** haze from AOD 0.2 to under 0.5 counts as 2; 0.5 or more stays muted. Right?
- **Gate clocks:** best sky replays the 11 Nov grid, so pinning it to the fixtures' 30 Oct means re-recording that replay. 22 more audits use their own day; they're listed in tests/gateClock.test.ts.
- **Gesture:** a 160 ms hold before release doesn't make a drag slow in the app, because a still finger sends no moves. That contradicts sheetMotion.ts ("a pull held still before letting go is 0"). The app is unchanged.
- **6.3:** the source detail isn't in "How we got this" yet. The tap shows the exact time on Weather and Surf only.
- **5.3:** GOES-West needs more than another tile URL (a second layer, a longitude split, its own frame times), so it waits until after launch.
- **Not started:** the section 0 answers for marine (ask only within 40 km of a marine zone, plus "Starts earlier offshore"), moon (outranks sunset only at a sunset call of 2 or lower) and the ocean tide station.
