# The Weather map's speed (Batch SIMPLE-5, B3.7)

Run: 2026-12-06T03:35:45.268Z by scripts/measure-weather-map.mjs. Chromium 153.0.8010.12, 390 x 844 (Pixel 7 profile), CPU throttled 4x (Emulation.setCPUThrottlingRate), 5 runs, every request answered by the gate's fixtures on this machine (no network in the times). App: http://127.0.0.1:5180. Spot: Virginia Beach Fishing Pier. Clock: 2026-11-02T20:00Z. Machine load (1 min) at the end: 3.9.

| what | median ms | worst ms | budget ms |
|---|---|---|---|
| first paint (Wind tile tap to the first frame with the dark ground) | 588 | 621 | 1000 |
| basemap (tap to the vector tiles: water, coast, roads) | 956 | 1013 | none |
| first idle (tap to the map's first 'idle' event) | 997 | 1036 | none |
| layer switch, Wind to Radar | 116 | 138 | 300 |
| layer switch, Radar to Clouds | 79 | 93 | 300 |
| layer switch, Clouds to Wind | 245 | 250 | 300 |
| layer switch, all | 116 | 250 | 300 |

Raw (ms): first paint 578, 621, 588, 575, 588; basemap 1013, 1012, 799, 785, 956; settled 1036, 1027, 977, 870, 997; Radar 127, 101, 116, 138, 98; Clouds 76, 67, 79, 84, 93; Wind 243, 217, 250, 249, 245.
