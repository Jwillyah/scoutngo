# Sky replay, 22 Dec 2026 sunset: Norfolk, Lynnhaven Inlet, Ft Story

Fetched: 2026-12-22T23:25:08Z (forecast; Ft Story asked again a few minutes later with the app's own rounding of one line point, 36.04) by one-off curl calls, User-Agent `ScoutNGo (+https://github.com/Jwillyah/scoutngo)`, no other header. Four requests to the forecast API (one per venue, Ft Story twice) and one to the IEM archive. Wrapped into the replay's files by a one-off node script that checked each URL equals the app's own query for that event (src/lib/skyFireData.ts firePathsUrl, host swapped), as measurements/2026-12-22-sky-replay-21-22.md did.

Inputs, in measurements/replay/:

- `sky-2026-12-22-<venue>-sunset.json`: Open-Meteo Historical Forecast API, the runs as issued. Events (suncalc): Norfolk 21:52:54Z (sun azimuth 240.91), Lynnhaven 21:51:56Z (240.89), Ft Story 21:51:33Z (240.88); hour used 22:00 GMT.
- `korf-metars-2026-12-22-sunset.txt`: KORF METARs 22 Dec 16-23Z (IEM ASOS archive, URL in the file). CLR in every report, 16:51 to 22:51 GMT.
- Not available: the GOES frame, the line stations, AOD (the clean-air 0.1), Color tonight's grid.

What the forecast as issued had at 22 GMT: no mid or high cloud on any point of the line in any model. Low cloud only from two models:

- icon_seamless cloud_cover_low at the spot's own point: 26% Norfolk, 44% Lynnhaven and Ft Story (and 26% at the next Lynnhaven point; 24-44% on the opposite sky).
- ecmwf_ifs025 cloud_cover_low 1-6% at points 4-6 of the line (about 70-110 km out).

In the models' mean that is low 1.7% (Norfolk) and 4.7% (Lynnhaven, Ft Story) over the spot: under the scene's 10% drawing line and over 0, so the page said "Only a thin cloud band low on the horizon". The field was ICON's cloud_cover_low; KORF reported CLR in the same hours.

Replay: tests/skyReplay.test.ts, the page 90 min before the event, through fireVerdict, eventCall and skyStep; the why line through src/core/skyFace.ts eventFace. Before is 6ed3e63, after is this change.

| day | event | venue | expected | before | after | note |
|---|---|---|---|---|---|---|
| 9 Dec | sunset | Norfolk, Lynnhaven | 1-2 | 3 | 3 | unchanged (it.fails, no observation kept) |
| 11 Dec | sunset | Norfolk, Lynnhaven | 4+ | 3 | 3 | unchanged (it.fails) |
| 12 Dec | sunset | Norfolk | 3 | 3 | 3 | unchanged |
| 12 Dec | sunset | Lynnhaven | 3 | 1 | 1 | unchanged (it.fails) |
| 13 Dec | sunset | Norfolk, Lynnhaven | 1-2 | 3 | 3 | unchanged (it.fails) |
| 14 Dec | sunset | Norfolk, Lynnhaven | 1 | 1 | 1 | unchanged |
| 21 Dec | sunset | Norfolk, Lynnhaven, Ft Story | 2-2.5 | 2 | 1 | no cloud in the forecast (all means 0.0); now it.fails |
| 22 Dec | sunrise | Norfolk, Lynnhaven, Ft Story | 2-3 (Ft Story 3) | 2 | 1 | high 1.3-1.4% mean, under the 10% thin layer; now it.fails |
| 22 Dec | sunset | Norfolk, Lynnhaven, Ft Story | 1 | 2, "a pastel glow", "Only a thin cloud band low on the horizon" | 1, "No clouds to catch the light", "No cloud to light" | the airport's CLR answers ICON's low band |

Not tuned to the rows: the 21 Dec sunset and the 22 Dec sunset had the same forecast (no mid or high cloud anywhere on the line), so no rule that reads the forecast can give one 2 and the other 1.

The rows as the probe printed them (after):

```
2026-12-09 sunset norfolk: step 3 Maybe | why "Possible: pink on the clouds to the ENE (behind you) after the sunset (5 of 5 models)." | scene "Clouds at all 3 levels · not expected to light" | whyline "Clouds at all 3 levels · not expected to light." | mean sky high 83.6, mid 84.5, low 16.5 | high [83,84,84,85,84,84,83,86] | KORF 091951Z 04003KT 10SM CLR 11/05
2026-12-09 sunset lynnhaven: step 3 Maybe | why "Possible: pink on the clouds to the ENE (behind you) after the sunset (4 of 5 models)." | scene "Clouds at 2 levels · not expected to light" | whyline "Clouds at 2 levels · not expected to light." | mean sky high 83.4, mid 83.9, low 8.9 | high [83,83,84,85,84,84,84,86] | KORF 091951Z 04003KT 10SM CLR 11/05
2026-12-11 sunset norfolk: step 3 Maybe | why "Possible: pink on the clouds to the ENE (behind you) after the sunset (4 of 5 models)." | scene "Clouds at 2 levels · no gap toward the sun expected" | whyline "Clouds at 2 levels · no gap toward the sun expected." | mean sky high 0.0, mid 11.6, low 16.9 | high [0,0,0,0,0,0,0,0] | KORF 111951Z 29009G18KT 10SM FEW050 BKN080
2026-12-11 sunset lynnhaven: step 3 Maybe | why "Possible: pink on the clouds to the ENE (behind you) after the sunset (4 of 5 models)." | scene "Clouds at 2 levels · no gap toward the sun expected" | whyline "Clouds at 2 levels · no gap toward the sun expected." | mean sky high 0.0, mid 11.6, low 11.9 | high [0,0,0,0,0,0,0,0] | KORF 111951Z 29009G18KT 10SM FEW050 BKN080
2026-12-12 sunset norfolk: step 3 Maybe | why "Likely: 4 of 5 models see lit high cloud. Final call within the hour, from the stations." | scene "The high cloud is lit from under through a gap toward the sun." | whyline "The high cloud is lit from under through a gap toward the sun." | mean sky high 31.1, mid 0.0, low 0.0 | high [6,35,52,46,44,41,25,48] | KORF 121951Z 05004KT 10SM CLR 09/M03
2026-12-12 sunset lynnhaven: step 1 Skip | why "No clouds to catch the light." | scene "High cloud · no gap toward the sun expected" | whyline "High cloud · no gap toward the sun expected." | mean sky high 18.7, mid 0.0, low 0.0 | high [6,9,42,58,45,37,13,54] | KORF 121951Z 05004KT 10SM CLR 09/M03
2026-12-13 sunset norfolk: step 3 Maybe | why "Possible: pink on the clouds to the ENE (behind you) after the sunset (5 of 5 models)." | scene "Clouds at all 3 levels · not expected to light" | whyline "Clouds at all 3 levels · not expected to light." | mean sky high 78.6, mid 52.7, low 40.7 | high [83,84,69,69,79,80,79,80] | KORF 131951Z 14007KT 10SM BKN050 16/04
2026-12-13 sunset lynnhaven: step 3 Maybe | why "Possible: pink on the clouds to the ENE (behind you) after the sunset (5 of 5 models)." | scene "Clouds at all 3 levels · not expected to light" | whyline "Clouds at all 3 levels · not expected to light." | mean sky high 80.1, mid 49.6, low 42.9 | high [82,84,75,58,79,79,79,80] | KORF 131951Z 14007KT 10SM BKN050 16/04
2026-12-14 sunset norfolk: step 1 Skip | why "A lid of cloud." | scene "Clouds at all 3 levels · not expected to light" | whyline "Clouds at all 3 levels · not expected to light." | mean sky high 82.5, mid 71.5, low 95.9 | high [82,82,83,83,82,83,84,57] | KORF 142011Z 16018G29KT 3SM -RA BR
2026-12-14 sunset lynnhaven: step 1 Skip | why "A lid of cloud." | scene "Clouds at all 3 levels · not expected to light" | whyline "Clouds at all 3 levels · not expected to light." | mean sky high 82.6, mid 71.0, low 97.3 | high [82,82,83,84,82,83,84,71] | KORF 142011Z 16018G29KT 3SM -RA BR
2026-12-21 sunset norfolk: step 1 Skip | why "Clear toward the sun: a clean gradient, no cloud to catch the color." | scene "No cloud to light." | whyline "No cloud to light." | mean sky high 0.0, mid 0.0, low 0.0 | high [0,0,0,0,0,0,0,0] | KORF 211951Z VRB05KT 10SM CLR 16/01
2026-12-21 sunset lynnhaven: step 1 Skip | why "Clear toward the sun: a clean gradient, no cloud to catch the color." | scene "No cloud to light." | whyline "No cloud to light." | mean sky high 0.0, mid 0.0, low 0.0 | high [0,0,0,0,0,0,0,0] | KORF 211951Z VRB05KT 10SM CLR 16/01
2026-12-21 sunset fortstory: step 1 Skip | why "Clear toward the sun: a clean gradient, no cloud to catch the color." | scene "No cloud to light." | whyline "No cloud to light." | mean sky high 0.0, mid 0.0, low 0.0 | high [0,0,0,0,0,0,0,0] | KORF 211951Z VRB05KT 10SM CLR 16/01
2026-12-22 sunrise norfolk: step 1 Skip | why "Clear toward the sun: a clean gradient, no cloud to catch the color." | scene "Only a thin cloud band low on the horizon." | whyline "Only a thin cloud band low on the horizon." | mean sky high 1.4, mid 0.0, low 0.1 | high [2,1,1,1,1,1,0,0] | KORF 220951Z AUTO 05009KT 10SM CLR
2026-12-22 sunrise lynnhaven: step 1 Skip | why "Clear toward the sun: a clean gradient, no cloud to catch the color." | scene "Only a thin cloud band low on the horizon." | whyline "Only a thin cloud band low on the horizon." | mean sky high 1.3, mid 0.0, low 0.0 | high [1,1,2,1,1,1,0,1] | KORF 220951Z AUTO 05009KT 10SM CLR
2026-12-22 sunrise fortstory: step 1 Skip | why "Clear toward the sun: a clean gradient, no cloud to catch the color." | scene "Only a thin cloud band low on the horizon." | whyline "Only a thin cloud band low on the horizon." | mean sky high 1.3, mid 0.0, low 0.0 | high [1,1,2,1,1,1,0,1] | KORF 220951Z AUTO 05009KT 10SM CLR
2026-12-22 sunset norfolk: step 1 Skip | why "No clouds to catch the light." | scene "No cloud to light." | whyline "No cloud to light." | mean sky high 0.0, mid 0.0, low 1.7 | high [0,0,0,0,0,0,0,0] | KORF 221951Z 04010KT 10SM CLR 14/07
2026-12-22 sunset lynnhaven: step 1 Skip | why "No clouds to catch the light." | scene "No cloud to light." | whyline "No cloud to light." | mean sky high 0.0, mid 0.0, low 4.7 | high [0,0,0,0,0,0,0,0] | KORF 221951Z 04010KT 10SM CLR 14/07
2026-12-22 sunset fortstory: step 1 Skip | why "No clouds to catch the light." | scene "No cloud to light." | whyline "No cloud to light." | mean sky high 0.0, mid 0.0, low 4.7 | high [0,0,0,0,0,0,0,0] | KORF 221951Z 04010KT 10SM CLR 14/07
```
