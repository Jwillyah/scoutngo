# SIMPLE-8d-2: what is left after 8d-2g (23 Dec, 12:48 stop)

Landed in 8d-2c:
- 1, the surf day view (0cbf08f);
- 3, the found fixes (c820429);
- 2, sky (5056315);
- 6.1, marine alerts (ca21ecf);
- 6.2, the full moon line (cb54523).

Landed in 8d-2f:
- 1, the gate and the tap paint fix (fba54c3).

Landed in 8d-2g:
- 1, the weather back-off: passive taps respect it; Retry and pull clear it, then ask (82dfa81);
- 2, the sky floor: a no-cloud 1 reads "could be 2", graded 1–2 (abdecf8);
- 3, the Weather page header, world-zoom clouds and the freshness line (2de8b0e).

| Item | Patch | State |
|---|---|---|
| 4 + 5 section 0 answers, best-sky clock, gesture holds | `docs/patches/8d2g-45-answers.patch` + `.msg.txt` (against 51011c0; applies cleanly on top of 2 and 3, checked) | Ready. Suite 7336 passed; tsc and lint clean; dry runs passed (home fit, briefing, one surface, tap in, best sky, gesture). Not gated: no gate slot before the stop. Marine "near" uses the NWS marine-zone polygons, shipped as src/data/marineZones.json (183 KB, 57 KB gzipped, its own chunk). |
| 5.4 radar feathered edges | `docs/patches/8d2e-2-radar.patch` | Polish batch. |
| GOES-West, satellite cirrus check | none / `docs/design/sky-satellite-cirrus.md` | After launch. |
| 4 cams, settings, day sheet, calendar | none | Polish batch. |

For Jwilly:
- **Back-off:** "back online" (the app's connectivity check flipping to online) still clears the back-off like Retry. Make it passive? It's a one-line change.
- **Sky:** every no-cloud call is "1, could be 2", graded 1–2; haze above AOD 0.3 changes only its words. If a no-cloud, no-haze sky should be a plain 1, the 22 Dec Ft Story sunrise becomes a miss. The air line says "muted (haze)" from AOD 0.25. Move it to 0.3 to match?
- **Moon:** the home only builds a sunset card for a Go (4–5), so at a 3 the moon shows. Should a 3 build a card? The rule also counts sunrise cards.
- **Tides:** Rudee Inlet's point is the jetty beach facing 110°, so it counts as an ocean spot. Is that right for an inlet? Back Bay has no harbour station, so it reads Sandbridge. OK?
- **Offline:** the 183 KB marine-zone chunk may join the offline precache. The speed and offline audits haven't run on it.
