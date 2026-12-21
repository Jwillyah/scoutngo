# SIMPLE-8d-2: parked at the 19:07 stop (21 Dec)

Section 0 landed (9b106ef). Nothing below has been through the gate. Each
patch is in `docs/patches/` with its message beside it.

| Section | Patch | Applies on | State |
|---|---|---|---|
| 1–2 weather map | `8d2-weather-map.patch` | 9b106ef | Dry run: weather map fails 4 looks, Wind on 7 days at day 6 says "No wind here" (Clouds and Rain draw). Cause not found; wind grid days were raised to 8 and it still fails. Fix or park days 4–7 wind. |
| 3 surf week strip | `8d2-surf-week.patch` | 9b106ef | Dry run clean (13 audits, home fit on the last run). Ready to gate. |
| 4 surf day view | `8d2-surf-day.patch` | 9b106ef + surf-week | Partly: day view, hour bars, cursor done; the day's Swell/Tide/Water/Light tiles, the cursor driving tide and light, and the model-run time (no source yet; the line says "Forecast from —") not done. |
| 5 home fit | `8d2-home-fit.patch` | 9b106ef | Home fit fails 2 checks at 375x667 tab with the advisory + fog strip: the Sky arc is 10.5 px because "sunset 5:05p · look WSW" wraps. Six audits aborted on a mid-build edit and need rerunning. Its message says the fix is complete; amend before committing. |
| 6 sky cams | none | | Not started. |
| 7 settings, day sheet, calendar | none | | Not started. |

Already done by 8d-1, skipped: tiles fade in (270bbc8), the satellite frame
time (dc5a063), live satellite frames 10 min apart (useSkyFrames), Clouds and
Rain Live audited at zoom 3/6/9 (270bbc8).

The mockups `surfweek2.png` and `surfday.png` are not in the repo; sections 3
and 4 were built from the batch text.
