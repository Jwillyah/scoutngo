# POLISH-3b: what is parked (27 Dec)

Sections 1 to 4 landed in bcd8e9a. Its gate took three runs. Run 1 failed
overflow: the Tide page's "Updated just now" line was drawn over its last
row, because the tap-in column shrank below its cards. That was fixed in the
commit. Run 2 failed airspace (exit 2, load about 9 from agents' audits),
which passed alone on the same build. Run 3 passed.

## 5, 6 and 7: parked, ready

The second gate (5 to 7) could not finish before the batch's 4 h stop
(19:09). Both patches apply cleanly to bcd8e9a. Apply them and gate them as
they are.

- `docs/patches/polish3b-56.patch`, the Home weather tile "B with colour" and
  the tide scrub on the tile and the Tide page. Unit tests pass. In the
  browser it passed home fit, one number, style, gesture, swipe back, tap in,
  taps, tap paint, reachability, pages and briefing. Overflow failed on the
  Tide page column that bcd8e9a has since fixed. Not run: standalone, a11y,
  refresh, android, safari tab, planner, weather, weather map, abroad, speed,
  offline. Under 700 px tall the weather tile hides its chips and its label
  to fit, which departs from the spec's header.
- `docs/patches/polish3b-7.patch`, the Sky page bugs: the "Updated" line over
  THE LIGHT (the same column shrink), the false "thin cloud band" WHY on a
  clear sky (now "Clear sky. Nothing up there for the sunset to light."), and
  the Color tonight map's edge strips (a letterboxed frame; now square, with
  the tiles clipped to it). Sky page, sky fire, special light, best sky,
  style, overflow and standalone all passed on private ports.

## Answers the batch asked for

- **The picker showed** on a fresh install ("What do you do outside?"), and
  its pick sets the Home. Each pick brings only its own tiles (SIMPLE-6
  H4.3); a used install shows every tile because an old setting upgrades to
  all of them. Whether a pick should bring every tile is Jwilly's call.
- **NWS on a fresh install:**
  - The "NWS" day tags were the old week strip's advisory marks, which
    da1749b had already removed.
  - The forecast swapped to NWS hourly when the first Open-Meteo answer was
    missing. That swap is gone: the app now shows a skeleton and retries.
  - The 2 to 3 ft came from Open-Meteo, not NWS. The facing was late, so the
    app read the beach cell, and a buoy whose sea mostly heads away could
    pull the call down. Both are fixed.
  - The Now station waited 4 s for the coast data, then took and kept an
    inland airport. It now waits 15 s and keeps nothing picked without the
    facing.
- **The creek tide:** the Surf page and the Surf Home asked for the tide at
  the pin, not at the surf beach. A pin near Lynnhaven puts Buchanan Creek
  first. They now read the beach's own open-coast station, retry on a
  failure, and keep no fallback.
