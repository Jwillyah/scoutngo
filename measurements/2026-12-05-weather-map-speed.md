# The Weather map's speed (Batch SIMPLE-5, B3.7)

Run: 2026-12-05T20:05:19.327Z by scripts/measure-weather-map.mjs. Chromium 153.0.8010.12, 390 x 844 (Pixel 7 profile), CPU throttled 4x (Emulation.setCPUThrottlingRate), 5 runs, every request answered by the gate's fixtures on this machine (no network in the times). App: http://127.0.0.1:5180. Spot: Virginia Beach Fishing Pier. Clock: 2026-11-02T20:00Z. Machine load (1 min) at the end: 3.9.

| what | median ms | worst ms | budget ms |
|---|---|---|---|
| first paint (Wind tile tap to the map's first frame with its style) | 1098 | 1217 | 1000 |
| first idle (tap to the map's first 'idle' event) | 1149 | 1218 | none |
| layer switch, Wind to Radar | 95 | 124 | 300 |
| layer switch, Radar to Clouds | 78 | 80 | 300 |
| layer switch, Clouds to Wind | 276 | 299 | 300 |
| layer switch, all | 95 | 299 | 300 |

Raw (ms): first paint 1194, 1002, 1098, 941, 1217; settled 1195, 1149, 1099, 942, 1218; Radar 124, 97, 76, 69, 95; Clouds 80, 78, 76, 77, 78; Wind 276, 297, 299, 274, 272.
