# SIMPLE-8 · parked pieces (9 Dec run)

Each is complete as written and unit-tested in its agent's tree; none is on main.

## sky-1.4-4.4.patch · Sky page (1.4 and the code parts of 4.4)
Base: main at 05a3a7a (applies cleanly there; includes the "didn't load" words fix).
Two strikes, so parked by the batch rule:
1. 14:07 tests/words.test.ts: "The cam list did not load" (the house word is "didn't"). Fixed in this patch.
2. 14:27 browser audits:
   - pages: the Sunset tiles are now ["why","moon","cams"], because Call today waits for two kept calls. The pages audit still expects the old set; it needs updating to the new rule.
   - best sky (Android tab): "14 questions for 7 tiles", and page 2/3 empty. The Color card now asks the Best Sky grid itself (useBestSky, its own event), so opening Sky doubles the grid's questions and the Best Sky page's first read changes. This needs a look before re-gating: share one request between the card and the page, or have the card read the page's cached answer first.
What it does: the Color card draws a compact map from its own area read (the 8 Dec "lost its map" cause: only the Best Sky page wrote the answer the card read); Call today hidden until 2 calls; sunrise cams within ±60° of the sun's azimuth (eventSkyCams, VB: Pier, North End, Croatan); no "nobody can say" why (wording differs from the batch: the satellite read is infrared and runs before first light); one line per cam.

## surf-polish-3.2.patch · Surf page polish (3.2, with 4.6's tappable Buoy tile)
Base: 977a6c4. Not dry-run: the lock was held by gates; the only attempt failed at lint (fixed, not re-run).
Thin tide line with a 15% → 0 fade everywhere TideCurve draws plus the home tile; thin rounded week bars (low → high from a 0 axis), size + word under each day, today outlined; one line-icon set (src/components/LineIcons.tsx, token --line-icon) on the Wind/Swell/Buoy/Water tiles, with the 4.10 glyphs; the Buoy tile opens Surf › Buoys at that buoy.
Watch: .tcurve__tick is shared with the wind bar chart.

## weather-tile-rain-4.8-4.9.patch · home Weather tile and rain banner (4.8, 4.9)
Base: the tree of 977a6c4 + 4.1 (= main at 238e4a7 for these files). Not dry-run; the last edit (useRainHold) is not re-checked by tsc/lint.
Nowcast-wet hours show the rain icon on the home strip; the dashed stubs removed (dry quarters not drawn); banner hysteresis (src/core/rainHold.ts: holds until 2 dry updates, then "Rain no longer expected" for 10 min); rain calls kept 36 h on the phone (src/lib/rainRecord.ts); tile: big temp, "H 53° · L 45°" under it, one condition.
Risk: home fit at 390×664 (the H/L line adds height).

## wind-surf-size-4.13.patch · one wind number, the surf size in words, no mode pill (4.13)
Base: main + map (1.5/1.6) + the home and sky pieces as stacked in this run: cut against the tree of
21111af + home + sky + map; applies cleanly to main at the map commit (checked by `git apply --check`).
Not browser-audited (no lock turn and no gate slot left before the hard stop). tsc, oxlint and the
whole unit suite ran on the stack: two failures, both fixed in this patch (an unused `venue` after the
merge with 1.3's cams line, and tests' "Surf first" pill assertion, now "not shown").
One series for wind (`windHours`) on the home tile, Wind › Charts and the hour strip (which sat an hour
off: hourIndexOf rounded at half past); the Surf page's Buoys tab reads the surf spot's beach; under
1 ft the size is "Flat" (< 0.6) or "Ankle high"; the persona pill hidden (HOME_PERSONA_PILL). The cause
of the 9 Dec 1–2 ft over-call is in docs/batches/simple8-causes.md (a real MISS remains: the transform
reads 0.6 m of 13 s E swell as 1.4 ft at North End).
Gate it with: briefing, home fit, one number, weather, map layers, taps, style, overflow, reachability,
standalone, safari tab, wind, pages, tap in.
