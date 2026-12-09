# SIMPLE-8 · causes (9 Dec run, batch-simple8.md)

## 4.1 · "Now" 45° when it was about 34°

9 Dec, 7:46 AM, Virginia Beach: every screen said 45° (home Weather tile, the
Weather page new and old, the menu row, the old home and the drone page). Each
read the forecast's 7 AM hour (`hourlyAt(wx, 'temperature_2m', now)`), and
today's high and low were only the forecast's hours.

The nearest station, KNTU (Oceana, 6 km), reported 1.1 °C (34 °F) at 6:56 AM
(`METAR KNTU 091156Z … 01/01 … T00110006`). That report was already on the
phone: the station store kept each airport's latest report, but only for wind,
the sky word and fog, never the air temperature. `api/metar.ts` fetched two
hours of reports and passed on only the newest, so the night's reports (low
34 °F) never reached the phone either.

Fix (SIMPLE-8 4.1): one selector, `src/core/tempNow.ts` /
`src/lib/tempNowHere.ts`: the nearest airport report under 60 minutes old,
else the forecast said as such, else a dash; the source is named quietly
("Oceana station · 7:35 AM"). Today's high/low takes that station's reports
since local midnight with the forecast hours still to come. `/api/metar` takes
`{station, hours}`. Held in tests/tempNow.test.ts (the 9 Dec KNTU reports
replayed: 34° now and low 34°; without them, 45°) and
src/components/tempNowOne.test.tsx.

Open for Jwilly: only airports are used for temperature (NOAA coastal and NDBC
stations would need an air-temperature request each).

## 4.13 · "1–2 ft Poor–fair" at North End when Surfline said Flat (9 Dec, logged MISS)

Not a floor and not rounding up. Replayed from the kept morning
tests/data/surf-mornings/2026-12-09-0907-vb-north-end (its sea and wind the
CDN's stale copy the phones got from about 8:03; buoy rows cut to 8:32):

- the forecast face at North End (facing 100°) was 0.84 ft;
- three buoys agreed on 0.6–0.7 m of 13 s swell from the E, which worked to
  North End's facing read 1.40 ft (44099), 1.72 (44100) and 1.66 (44056);
- agreeing swell is followed whole (the SIMPLE-7 rule), so the lean added
  0.78 ft: centre 1.62 ft, printed "1–2 ft" Poor–fair. The same with an empty
  skill history.
- The Buoys tab read the same 44099 report at the venue's map-tile facing
  (about 345°, the bay side): 0.17 ft at the beach, 0.26 forecast. One page,
  two beaches.

The page now reads one beach (the surf spot at its facing), and an estimate
under 1 ft is said in words ("Flat" under 0.6 ft, "Ankle high" 0.6–1 ft;
src/core/surfSizeWords.ts). What is left is a real miss: the transform turns
0.6 m of 13 s E swell into 1.4 ft at North End where Surfline saw 0.4 ft. Not
tuned on one morning; more mornings first (docs/batches/run-queue-3.md).

## 4.13 · four wind numbers for the same hours (9 Dec, 8:32 AM)

The home tile read the briefing forecast leaned to the station (`windAt`);
Wind › Charts read the map grid at the marker, else the five-model median; the
Wind page's hour strip read the five-model median from the NEAREST hour
(`hourIndexOf` rounds at half past, so at 8:32 "now" was 9 AM and every label
sat an hour off). Kept forecasts tests/data/wind-2026-12-09-vb reproduce the
strip's 4 / 5 / 3 kt at 11a / 1p / 3p. Now one series (`windHours`, the hour
holding now onward) feeds the tile, Charts and the strip
(src/components/windOneNumber.test.tsx).
