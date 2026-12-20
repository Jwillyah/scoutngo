# Sky replay, 9-14 Dec 2026 sunsets, Norfolk and Lynnhaven Inlet

Fetched: 2026-12-19T23:32:56.469Z by a one-off script (not kept in the repo), User-Agent `ScoutNGo (+https://github.com/Jwillyah/scoutngo)`, no other header.

Inputs, in measurements/replay/:

- `sky-<date>-<venue>-sunset.json`: Open-Meteo Historical Forecast API (`https://historical-forecast-api.open-meteo.com/v1/forecast`), the forecast runs as issued (stitched from each run's first hours), not the reanalysis archive. The app's own query (src/lib/skyFireData.ts firePathsUrl) with only the host changed: eight points along the sun's line and two on the opposite sky, rounded to 2 decimals; `hourly=cloud_cover_low,cloud_cover_mid,cloud_cover_high`; `models=best_match,gfs_hrrr,gfs_seamless,ecmwf_ifs025,icon_seamless,gem_seamless`; one day, GMT. Example (9 Dec, Norfolk): https://historical-forecast-api.open-meteo.com/v1/forecast?latitude=36.85%2C36.74%2C36.64%2C36.42%2C36.20%2C35.98%2C35.53%2C35.08%2C37.08%2C36.84&longitude=-76.29%2C-76.54%2C-76.78%2C-77.27%2C-77.76%2C-78.25%2C-79.21%2C-80.16%2C-76.11%2C-75.95&hourly=cloud_cover_low%2Ccloud_cover_mid%2Ccloud_cover_high&models=best_match%2Cgfs_hrrr%2Cgfs_seamless%2Cecmwf_ifs025%2Cicon_seamless%2Cgem_seamless&start_date=2026-12-09&end_date=2026-12-09&timezone=GMT
- Venues: Norfolk 36.85, -76.29 (the 9 Dec page's, tests/skyPage1209.test.ts); Lynnhaven Inlet 36.9068, -76.0886. Sunset and azimuth from suncalc; the hour used is the one nearest sunset (22:00 GMT every day).
- `korf-sunset-metars-2026-12-09-14.txt`: KORF METARs 16-23Z from the Iowa Environmental Mesonet ASOS archive (URL in the file's header).
- Not available, so not in the replay: the GOES frame toward the sun, the line stations' reports (the gap read), AOD (the clean-air 0.1 is used, as the app does with none).

Replay: tests/skyReplay.test.ts, the page 90 min before sunset with KORF's latest report before it, through fireVerdict, eventCall and skyStep.

| day | expected | Norfolk | Lynnhaven | KORF at the page | why |
|---|---|---|---|---|---|
| 9 Dec | 1-2 | 3 (Maybe, 2/5) | 3 (Maybe, 1/5) | CLR (19:51Z); OVC110 at 21:51Z | low+mid 85-95% on the line, GEM still lights high cloud; nothing seen overcast before sunset, no satellite |
| 11 Dec | 4+ | 3 (Maybe, 0/5 with the station) | 3 (Maybe, 1/5) | BKN080 (19:51Z), OVC100 (20:51Z) | line clear of low/mid under the deck; a Go needs the gap seen open, no gap read or satellite kept |
| 12 Dec | 3 | 3 (Go held to Maybe, 4/5) | 1 (no clouds to catch the light) | CLR | Lynnhaven's line has 0-7% high cloud over its first 50 km |
| 13 Dec | 1-2 | 3 (Maybe, 3/5) | 3 (Maybe, 1/5) | BKN050 (19:51Z), CLR after | low+mid 54-91%, broken; nothing under 12,000 ft at KORF by sunset |
| 14 Dec | 1 | 1 (Skip, a lid of cloud) | 1 (Skip, a lid of cloud) | OVC012 -RA | matches |
- 10 Dec was fetched too (not one of the batch rows); its files are kept for the next replay.
