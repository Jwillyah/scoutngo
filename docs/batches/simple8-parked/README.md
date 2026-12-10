# SIMPLE-8 · parked pieces (9 Dec run)

Each is complete as written and unit-tested in its agent's tree; none is on main.

## weather-tile-rain-4.8-4.9.patch · home Weather tile and rain banner (4.8, 4.9)
Base: the tree of 977a6c4 + 4.1 (= main at 238e4a7 for these files). Not dry-run; the last edit (useRainHold) is not re-checked by tsc/lint.
Nowcast-wet hours show the rain icon on the home strip; the dashed stubs removed (dry quarters not drawn); banner hysteresis (src/core/rainHold.ts: holds until 2 dry updates, then "Rain no longer expected" for 10 min); rain calls kept 36 h on the phone (src/lib/rainRecord.ts); tile: big temp, "H 53° · L 45°" under it, one condition.
Risk: home fit at 390×664 (the H/L line adds height).
