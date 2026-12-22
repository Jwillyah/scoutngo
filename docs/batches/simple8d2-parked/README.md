# SIMPLE-8d-2: what is left after 8d-2d (22 Dec, 17:41 stop)

Landed in 8d-2c:
- 1, the surf day view (0cbf08f);
- 3, the found fixes (c820429);
- 2, sky (5056315);
- 6.1, marine alerts, with the 6.4 surf check in measurements/2026-12-22-surf-check.md (ca21ecf);
- 6.2, the full moon line (cb54523).

8d-2d section 1 (the gate) did not land: `docs/patches/8d2d-gate.patch`, message `8d2d-gate.msg.txt`, applies on b243d13 and carries measurements/2026-12-22-gate-load-after.md. Its own gate ran from 16:33 and was stopped at 17:28.
- **Pool:** all 50 audits passed in about 26 min, 4 at a time, at load peak 13.5 and mean 6.0. Before: the sky gate's browser audits took 29m17s, at peak 22.8 and mean 10.9.
- **Timing pass:**
  - Passed: reachability (100 s, 98 s), buildings (48 s, 48 s) and tap paint (240 s, 240 s; every tile's median within its ceiling).
  - Gesture failed 2 of 3 runs alone ("only 3 of 6 full down drags arrived as flicks").
  - One surface was on its second run. Five audits (overflow, projection, refresh, speed, service worker) never started.
- **What the median costs:** at least two serial runs per timing audit, about 50 min for all ten.
- **What's needed:** a gesture fix (it fails with nothing beside it, so the problem is not load), and a choice of timing runs.

Fixes in the patch:
- the timing pass (median of 3, alone, last);
- 4 pool workers;
- the gate's scratch folders moved to /tmp, which Spotlight does not index.

What it found:
- ReportCrash's CPU comes from WD Discovery, not WebKit.
- The Chrome GPU process already renders WebGL in software (SwiftShader); no flags changed.

| Section | Patch | Applies on | State |
|---|---|---|---|
| 5.1 + 5.2 + 5.3 (Weather page header and scroll; GMGSI clouds below zoom 4) | `docs/patches/8d2c-wmap53.patch`, message `8d2c-wmap53.msg.txt` | b243d13 | Never gated with the new gate (section 1 didn't land). One patch now, rebased onto 6.1 (`api/noaa.ts` and `locationGate.ts` both add asks; kept both). On b243d13, tsc, lint and the whole suite pass (7299). Tap paint alone at load 2.3 fails on clean b243d13 too (Weather 246 ms, Sky 256 then 236 ms); with 5.1 + 5.2 it read 231 ms, then passed. The patch is not what is slow. Gate it with the median-of-3 timing pass. |
| 6.3 freshness line | `docs/patches/8d2c-fresh.patch`, message `8d2c-fresh.msg.txt` | b243d13 (and b243d13 + 5.1–5.3) | Not gated. Done in code: one selector, one FreshLine placed by PageShell, on Weather, Surf, Sky, Drone, Wind and Tide, in the age form. tsc, lint and the suite pass (7298). Dry run: 6 audits passed; 9 aborted without looking (an edit landed after the build), so they still need a run. |
| 5.4 radar seams | none (diagnosis: `docs/design/2026-12-22-radar-seams.md`) | | The hard straight seams are the app's own `RADAR_COVER` boxes. With the satellite estimate off (the default), `clearEstimate` erases rain just outside the Canada, Europe and Japan boxes. Every long cut on today's z2 tiles sits on a box edge (lon -11.07, lat 71.02, lon -139.92, lat 49.50, lon 126.91). The lighter block is not proven: either the whole Canada box, or a z1 basemap tile (z1/0/0) that did not load. |
| 4 cams, settings, day sheet, calendar | none | | Not started. It moves to the polish batch. |

For Jwilly:
- Marine: Drone asks for marine alerts at any US spot, which is one call and 17 weather.gov requests every 30 min. Only near the coast? Where one event covers several zones, the nearest zone's window is shown (Thu 1 PM), not offshore ANZ686's (from Wed 4 PM). Is that right?
- Moon: the headline card drops the "Supermoon tonight" eyebrow to fit 375×667, and outranks the sunset colour card on those days. OK?
- 6.3: is the age form ("Updated 40 min ago") right on Surf too, in place of "Updated 9:12 AM"? Open-Meteo's answer doesn't say which model it used, so the line says "Open-Meteo best match". OK?
- 5.3: GMGSI is infrared even by day. The tag says "GOES-EAST" instead of "SATELLITE". GOES-West has never been in the app; add it?
- 5.4: was "Show satellite estimate" on when you saw the seams? Does the lighter block's edge sit on 60°N / -52° / 49.5°N (the Canada box), or on lon 0 / the equator (a basemap tile)?
- Gate: quit WD Discovery or take it out of login items. Its crash handler crashes about 55 times a minute, which keeps ReportCrash at 30–55% of a core all day. To keep $TMPDIR out of Spotlight: System Settings › Spotlight › Search Privacy, add /private/var/folders/bd/718ss1s16j3_tpqvznk386t40000gn/T. The parked gate patch moves the gate's folders to /tmp, which Spotlight does not index.
- Gate: the median-of-3 timing pass runs each of the ten timing audits at least twice, alone and in series. Keep that, or set `SCOUTNGO_TIMING_RUNS=1`?
- Still open from the morning: the shoot card at 8 AM (1743 px), the Norfolk tide station, the Drone chart under 24 px on 10 looks, and the unpinned audit clocks.
