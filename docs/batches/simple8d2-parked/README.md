# SIMPLE-8d-2: what is left after 8d-2c (22 Dec, 15:26 stop)

Landed in 8d-2c:
- 1, the surf day view (0cbf08f);
- 3, the found fixes (c820429);
- 2, sky (5056315);
- 6.1, marine alerts, with the 6.4 surf check in measurements/2026-12-22-surf-check.md (ca21ecf);
- 6.2, the full moon line (cb54523).

| Section | Patch | Applies on | State |
|---|---|---|---|
| 5.1 + 5.2 Just weather header, scroll clear | `docs/patches/8d2c-wpage.patch`, message `8d2c-wpage.msg.txt` | cb54523 | Gate refused at 15:10 on tap paint alone. The Weather tile's page shell took 233 ms against its 230 ms ceiling at 4x CPU, on the rerun with nothing else running. The patch changes the Weather page, so it may be the cause. The other 60 audits passed, the new weather scroll audit among them (8 looks). Regate; if tap paint fails again, look at the sky portal on first paint. |
| 5.3 clouds at world zoom (GMGSI below zoom 4) | `docs/patches/8d2c-wmap3.patch`, message `8d2c-wmap3.msg.txt` | 7dacb03 + 5.1/5.2 | Done in code, never gated. The suite and the weather map, map layers, clean map and api url audits passed with it in the tree at 13:42. One later change has not been run: a ref stops the source being retiled on every effect (1129 `/api/noaa` requests at zoom 1.3). |
| 5.4 radar seams at world zoom | none | | Cause not proven. At world zoom the radar draws one zoom deeper than the basemap (view 1.3: radar z2, basemap z1). About 1236 LibreWXR requests went out within one zoom step. The fixture basemap has no land, so the lighter block does not show there. Needs real basemap tiles at z1–2 in a fixture, then a look at the per-tile soften and the `RADAR_COVER` boxes. |
| 6.3 freshness line | `docs/patches/8d2c-fresh-wip.patch` | 7dacb03 + 6.2 | Draft only, never type-checked. It has the shared selector (`src/core/freshLine.ts`) and FreshLine in PageShell, wired on the Weather, Surf and Sky pages. Still to do: Drone, Wind and Tide, and which source answered the Drone wind. |
| 4 cams, settings, day sheet, calendar | none | | Not started. |

For Jwilly:
- Marine: Drone asks for marine alerts at any US spot, which is one call and 17 weather.gov requests each 30 min. Only near the coast? Where one event covers several zones, the nearest zone's window is shown (Thu 1 PM), not offshore ANZ686's (from Wed 4 PM). Is that right?
- Moon: the headline card drops the "Supermoon tonight" eyebrow to fit 375×667 and outranks the sunset colour card on those days. OK?
- 6.3: Surf says "Updated 9:12 AM" (a clock); the brief says "40 min ago" (an age). Which one? And what should the line call Open-Meteo's own model pick?
- 5.3: GMGSI is infrared even by day. The tag now says "GOES-EAST" instead of "SATELLITE". GOES-West has never been in the app; add it?
- Gate time: measurements/2026-12-22-gate-load.md. Most of the load is Chrome's GPU process (software WebGL) at 2–6 cores, then WebKit, Spotlight and ReportCrash. ReportCrash runs because WebKit's network process faults when it closes. Turn ReportCrash and Spotlight off for the scratch and temp dirs?
- Still open from the morning: the shoot card at 8 AM (1743 px), the Norfolk tide station, the Drone chart under 24 px on 10 looks, and the unpinned audit clocks.
