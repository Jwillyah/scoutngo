# 2026-12-07 · the clouds bar's "missing hours" (Batch SIMPLE-7, S2.11)

Run: Mon 7 Dec 2026, 6:53 PM EST, by agent skytruth (one request, by hand, with curl).
Request: https://api.open-meteo.com/v1/forecast?latitude=36.85&longitude=-76.29&hourly=cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high&minutely_15=precipitation&wind_speed_unit=ms&forecast_days=7&timezone=GMT
(the briefing's own URL shape, src/lib/tideSheetData.ts briefWindUrl, with only the cloud names; Norfolk, the batch's point;
User-Agent "ScoutNGo (+https://github.com/Jwillyah/scoutngo)").
Caveat: this is the run out at 6:53 PM, not the one the phone drew at 5:02 PM; it shows the shape, not that answer.

Hours in the answer: 168; hours with cloud_cover null: 0.

| hour (GMT) | local | cloud_cover | low | mid | high |
|---|---|---|---|---|---|
| 2026-12-07T15:00Z | 10 AM EST | 99 | 99 | 0 | 0 |
| 2026-12-07T16:00Z | 11 AM EST | 86 | 86 | 0 | 0 |
| 2026-12-07T17:00Z | 12 PM EST | 0 | 0 | 0 | 0 |
| 2026-12-07T18:00Z | 1 PM EST | 31 | 31 | 0 | 0 |
| 2026-12-07T19:00Z | 2 PM EST | 0 | 0 | 0 | 0 |
| 2026-12-07T20:00Z | 3 PM EST | 5 | 5 | 0 | 0 |
| 2026-12-07T21:00Z | 4 PM EST | 0 | 0 | 0 | 0 |
| 2026-12-07T22:00Z | 5 PM EST | 10 | 0 | 0 | 10 |
| 2026-12-07T23:00Z | 6 PM EST | 98 | 0 | 0 | 98 |
| 2026-12-08T00:00Z | 7 PM EST | 0 | 0 | 0 | 0 |
| 2026-12-08T01:00Z | 8 PM EST | 100 | 0 | 0 | 100 |
| 2026-12-08T02:00Z | 9 PM EST | 4 | 0 | 0 | 4 |
| 2026-12-08T03:00Z | 10 PM EST | 0 | 0 | 0 | 0 |
| 2026-12-08T04:00Z | 11 PM EST | 0 | 0 | 0 | 0 |
| 2026-12-08T05:00Z | 12 AM EST | 0 | 0 | 0 | 0 |

Reading: no hour is missing from the answer. The hours that looked missing are hours of 0-10% cloud, which
src/core/layerTimeline.ts percentBand drew 0 px (or under 1 px) high: 12, 2, 3, 4 and 5 PM, and 10 PM (0%).
