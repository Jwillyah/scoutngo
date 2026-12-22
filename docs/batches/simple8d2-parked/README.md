# SIMPLE-8d-2: what is left after 8d-2b (21 Dec, 23:01 stop)

Landed: 0 (9b106ef, then bbd60df), 3 (2f2b542), 5 (adeb0e5), 1–2 (ce6f1eb).

| Section | Patch | Applies on | State |
|---|---|---|---|
| 4 surf day view | `docs/patches/8d2-surf-day.patch` | ce6f1eb | Refused by the gate at 22:50 on the abroad audit: "Bali: the surf page still says "Asking for the tide…" after 8 s". Every other audit passed (gesture on its rerun). Outside the US there is no NOAA station, so the day's Tide tile should say "No tide station nearby" (tideNoneWords), not wait. Fix that, then gate. Full vitest passed (7199). |
| 6 sky cams | none | | Not started. |
| 7 settings, day sheet, calendar | none | | Not started. |

Open from the landed sections, for Jwilly:
- Sun page: the phase from the −4° glow to sunrise is now called "Dawn glow" (one string, `SUN_PHASE_WORD`).
- High Surf waves are said in feet as issued, even with metres set.
- Weather tile at 320 px: "WEATHER" runs into "Now" and "H 59° · L 59°" into the first hour (on the base too; the audit checks clipping, not overlap).
- Drone tile at 375×667 with advisory + fog: its chart is 11.6 px and drops its scale labels; the line says "limit 23", the chart "limit 23 kt".
- Weather map: wind days 4–7 come from ECMWF IFS 0.25° (GFS also answered), two requests per block on 7d.
- Gate fake: `scripts/openMeteoFake.mjs` counts `forecast_days` from its fixed 30 Oct while the weather map audit's clock is 2 Nov, so a `forecast_days` ask there comes up 3 days short.
- Surf page: the 7-day range chart is still under the new day view. Should the strip replace it?
