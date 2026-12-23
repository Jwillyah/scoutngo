# What leaves the phone: every outgoing request (audit, 20 Dec)

SIMPLE-8d-1d, Section 5, per `docs/design/privacy-location.md`; updated by
SIMPLE-8d-1e, Section 5 (the NOAA function, Overpass, Street View, the Wind
page's ground picture). Found from the
code (every `fetch`, URL constant and URL builder in `src/` and `api/`, plus
`index.html`), cross-checked against the hosts `scripts/gate/fixtures.mjs`
answers and the list on the privacy page (`src/lib/hosts.ts`).

The services and their rules are one list: `SERVICES` in
`src/core/locationGate.ts`. The About page prints its lines ("What leaves your
phone") and `tests/locationGate.test.ts` holds requests to it. A row marked
**not yet** is not done; the test's NOT_YET list can only shrink.

"Via function" means the phone asks this app's own function in `api/`, so the
provider sees our server, never the phone's IP address. Those functions log
nothing (`tests/apiNoLogs.test.ts`).

## Coordinates in a request

| Service | Host(s) the phone asks | Coordinates sent | Via function | Evidence |
|---|---|---|---|---|
| Weather, sea, sky forecasts (Open-Meteo forecast, air quality, ensemble, previous runs) | this app (`/api/forecast`) | the 0.05° grid (about 5 km), snapped by the gate before it leaves; the function refuses anything finer | yes | `src/lib/weatherStore.ts:206` edgeUrl, `:412` send; snap `src/core/locationGate.ts` snapEdge; `api/forecast.ts:51` onGrid, `:88` |
| The home's first forecast | this app (`/api/home`) | the 0.05° grid | yes | `index.html:76`; `api/home.ts:55`, `:80` |
| Waves (Open-Meteo Marine) | this app (`/api/forecast`) | the offshore handoff cells (points 5–40 km out along the beach's normal, `src/core/surfHandoff.ts:46`), then the 0.05° grid | yes | `src/lib/tideSheetData.ts:279` handoffMarineUrl, `:16` |
| Open-Meteo directly | api.open-meteo.com, marine-api…, air-quality-api…, ensemble-api…, previous-runs-api… | 2 decimals (about 1 km) | **not yet**: only when our function is not there (404/405, a dev server) | `src/lib/weatherStore.ts:415` edgeMissing |
| National Weather Service for a place: points (office, grid square, station list), alerts at the spot, marine and public zones (since 8d-2c 6.1 also the marine zones within 40 km of a beach: the phone sends its cell once, `zones-marine-near`; the function asks weather.gov for that cell and 16 more, 20 and 40 km out on 8 bearings, each its own cell centre, `src/core/marineAlerts.ts` marineZoneCells, and answers the zone ids only) | this app (`/api/noaa`), then api.weather.gov | the **0.02° cell centre** from the gate, in a POST body; the function refuses anything finer and asks with the project's User-Agent only | yes (since 8d-1e; was the phone, directly) | gate `src/core/locationGate.ts:88` nwsPointsAsk (and nwsZonesAsk, nwsAlertsAsk); `src/lib/noaaAsk.ts:9`; callers `src/lib/nwsHourly.ts:30`, `src/lib/vividData.ts:124`, `src/lib/skyFireData.ts:249`, `:279`, `src/lib/coastData.ts:32`, `src/lib/stormData.ts:243`; `api/noaa.ts:41` onCell, `:85`, `:119` |
| Lightning map | this app (`/api/noaa`), then nowcoast.noaa.gov | a box 1.5° each way round the pin, **snapped outward to the 0.02° grid** (was rounded to 1 decimal, from the phone) | yes (since 8d-1e) | `src/core/locationGate.ts` lightningBox, `:97` lightningAsk; `src/lib/stormData.ts:186`; `api/noaa.ts:43` onGrid |
| Place search, naming a pin | this app (`/api/geocode`), then Photon and Nominatim | the typed words; a pin to name, or the search bias, to 2 decimals | yes | `src/lib/geoProxy.ts:13`; `src/lib/search.ts:134`, `:252`; `src/lib/spotSearchData.ts:104`; `api/geocode.ts:195` |
| Address search, last tries | this app (`/api/census`, `/api/search`) | the typed address; the Mapbox bias to 2 decimals | yes | `src/lib/spotSearchData.ts:321`; `src/lib/mapboxSearch.ts:25`, `:164` |
| Calendar feed (only if you subscribe) | this app (`/api/calendar`), which asks Open-Meteo and aviationweather.gov itself | the spot to 2 decimals, in the feed URL | yes | `src/core/calendarFeed.ts:38`; `api/calendar.ts:41`, `:67` |
| Street View (only when opened) | this app (`/api/streetview`), then Google | the spot to **4 decimals** (about 11 m; was 6), in the body; the function refuses finer (decided 20 Dec: the photograph needs it, so it stays above the 2-decimal rule, in NOT YET) | yes | `src/core/locationGate.ts` streetViewCoord; `src/lib/groundView.ts:34`; `api/streetview.ts:46` |
| Wind page ground picture | server.arcgisonline.com (World Imagery **tiles**, z/y/x) | which map tiles (zoom 15 at the pier: six tiles), composed on the phone; was an export with a box to 5 decimals | no (tiles) | `src/core/groundTiles.ts:41`; `src/lib/thumb.ts:27`; `src/components/WindPageV2.tsx` Dial |
| Trees, buildings, hazards, open ground, best-sky spots | overpass.kumi.systems, overpass.private.coffee, overpass-api.de | every box in the query **rounded outward to 0.01°** (about 1 km; was unrounded), in the POST body; the answer is cut back to the precise box on the phone | no | `src/lib/overpassClient.ts:103`, `:124` snapOverpassQuery, `:152` keepInside; callers `src/lib/overpass.ts:45`, `src/lib/trees.ts:30`, `src/lib/place.ts:47`, `src/lib/buildings.ts:43`, `src/lib/openGroundQuery.ts:55`, `src/lib/bestSkyOsm.ts:80` |
| Map, terrain, aerial and lidar tiles | server.arcgisonline.com, tiles.openfreemap.org, s3.amazonaws.com, state imagery hosts, imagery.nationalmap.gov, s3-us-west-2…, overturemaps… | a map cell (z/x/y or a tile box): marked as tiles, exempt | no (tiles) | `src/lib/offlineSources.ts:11`, `:17`; `src/data/imagerySources.ts:45` |
| Rain and cloud layers | api.librewxr.net, gibs.earthdata.nasa.gov, mesonet.agron.iastate.edu (radar tiles) | map cells: marked as tiles | no (tiles) | `src/lib/worldRain.ts:20`; `src/lib/skyObsData.ts:261` |
| Clouds at world zoom (0 to 3): NOAA/NESDIS's global geostationary mosaic (GMGSI, longwave, hourly), and its list of published hours | this app (`/api/noaa`), then nowcoast.noaa.gov | a map tile at zoom 0 to 3 (a quarter of the world at its finest) and an hour, in a POST body; the function refuses zoom 4 and finer; no place | yes (since 8d-2c) | `api/noaa.ts` (ask `gmgsi`, `gmgsi-times`); `src/lib/gmgsiLayer.ts`; `src/core/gmgsi.ts` |

## No coordinates

| Service | Host(s) | What it learns | Via function | Evidence |
|---|---|---|---|---|
| National Weather Service by id: the grid square's hourly forecast, its station list, a station's latest report, a zone's forecast and alerts (the marine zones' in one question since 8d-2c 6.1: `/alerts/active?zone=ANZ656,ANZ634,…`), an office's products, the national warnings | api.weather.gov | ids only: a station (KNTU), a zone (ANZ656), an office (AKQ) and its **grid square** (`/gridpoints/AKQ/97,64`, about 2.5 km, taken from the answer `/api/noaa` got for the 2 km cell) | **direct for launch** | `src/lib/nwsHourly.ts:38`; `src/lib/skyFireData.ts:253`, `:283`, `:358`; `src/lib/skyObsData.ts:242`; `src/lib/nearWind.ts:122`; `src/lib/coastData.ts:89`, `:94`, `:105`, `:185`; `src/lib/vividData.ts:128`, `:132`; `src/lib/stormData.ts:260` |
| Tides | api.tidesandcurrents.noaa.gov | a station number and dates | **direct for launch** | `src/lib/noaa.ts:25`; `src/lib/waterline/datums.ts:14` |
| Buoys | this app (`/api/buoy`), then NDBC | a buoy number | yes | `src/lib/buoy.ts:14`; `api/buoy.ts:145` |
| River gauges | waterservices.usgs.gov | gauge numbers: those within 5 km, picked on the phone from a bundled list (`src/data/usgsWaterTemp.ts`); no coordinate in the request | **direct for launch** | `src/lib/waterTemp.ts:34`, `:174`, `:175` |
| Airport weather, pilot reports | this app (`/api/metar`, `/api/pirep`), then aviationweather.gov | a station id | yes | `src/lib/skyFireData.ts:196`; `src/lib/skyObsData.ts:156`; `api/pirep.ts:30` |
| Soundings, station reports, SPC watches | mesonet.agron.iastate.edu | a site id, station ids, the national files whole | **direct for launch** | `src/lib/skyObsData.ts:107`; `src/core/asos.ts:8`; `src/lib/stormRiskData.ts:26` |
| SPC outlooks | www.spc.noaa.gov | nothing: the national day 1 and 2 files (`day1otlk_cat.lyr.geojson`), no place in the URL | **direct for launch** | `src/lib/stormRiskData.ts:25`, `:98` |
| Space weather (K index) | services.swpc.noaa.gov | nothing: one file for everyone | **direct for launch** | `src/lib/kp.ts:25` |
| Hurricanes | this app (`/api/nhc`) | nothing: the active storms | yes | `src/lib/coastData.ts:23`; `api/nhc.ts:45` |
| UV | this app (`/api/uv`), then the EPA | the ZIP code | yes | `src/lib/uvHere.ts:29`; `api/uv.ts:57` |
| FAA airspace | services6.arcgis.com | nothing: the whole country's shapes (`where=1=1` or a type filter, no geometry, no box, no point) | **direct for launch** | `src/lib/faaLiveData.ts:20`, `:64` queryUrl, `:83` |
| TFRs | this app (`/api/tfr`), then tfr.faa.gov | nothing: every TFR in the country | yes | `src/lib/faaLiveData.ts:21`; `api/tfr.ts:38` |
| Update check | api.github.com | the public repository name | no | `src/lib/build.ts:208` |
| Call sheet (only on Write) | api.anthropic.com | what you ask, with your key | no | `src/lib/callSheet.ts:21` |

## The gate and the build test (what is done)

- `src/core/locationGate.ts`: the 0.02° cell centre (`urlCoord`, `urlPoint`)
  for direct requests, the 0.05° grid (`snapEdge`) for the forecast function,
  the NOAA function's questions (`nwsPointsAsk`, `nwsZonesAsk`,
  `nwsAlertsAsk`, `lightningAsk` on `lightningBox`), the outward box snap
  (`outwardBox`, 0.01° for Overpass), Street View's 4 decimals
  (`streetViewCoord`), the `SERVICES` list and `requestProblem`.
- `api/noaa.ts` (8d-1e): POST only, the place in the body (Vercel logs
  request paths); takes a 0.02° cell centre (odd hundredths) or a lightning
  box on the 0.02° grid (even hundredths, at most 3.2° a side), refuses
  anything else, and asks upstream with `ScoutNGo
  (+https://github.com/Jwillyah/scoutngo)` and an Accept, nothing from the
  phone's request. No log line (`tests/apiNoLogs.test.ts`), no CDN cache (a
  POST is not kept). `tests/noaaFunction.test.ts`.
- `tests/locationGate.test.ts` builds real requests from a precise pin
  (36.841234, -75.981234) with the app's own builders (Open-Meteo through
  edgeUrl, the handoff cells, five weather.gov fetchers, the lightning box, the
  geocode bodies, the calendar feed, and since 8d-1e the Street View body,
  the ground picture's tiles and every Overpass query as it leaves) and fails
  on a coordinate with more than 2 decimals, or a weather, ocean, geocode or
  FAA host asked without the function, outside NOT_YET; on a weather.gov or
  nowCOAST request carrying a place that is not `/api/noaa`; or on an
  `/api/noaa` body off the cell centre. `tests/overpassBox.test.ts` holds
  the 0.01° box and the cut on the phone, `tests/groundTiles.test.ts` the
  tiles. A source scan fails when a file other than the
  gate formats a coordinate into a URL, outside its own shrink-only list.
- Map-tile hosts are exempt only where `SERVICES` marks them `tiles`.

## Not yet (listed, not done)

NOT_YET in `tests/locationGate.test.ts` is now `forecast-direct`, `nws`,
`storm-maps`, `tides`, `gauges`, `airspace`, `street-view` (8d-1e removed
`ground-photo` and `map-data`; `nws` now means the id requests only).

1. **Direct for launch** (decided 20 Dec): requests by an id, or for whole
   national files, go from the phone. weather.gov by id (stations, zones,
   offices, products, the grid square), NOAA tides (a station), USGS (gauge
   ids), IEM (site and station ids, national files), SPC and SWPC (national
   files), the FAA's ArcGIS (the whole country). None carries a coordinate;
   each provider sees the phone's address. The weather.gov **grid square**
   (`/gridpoints/AKQ/97,64`, about 2.5 km) is the closest of these to a
   place: it is taken from the answer for the 2 km cell, so weather.gov can
   put the phone's address and that square together.
2. **Open-Meteo directly** only when the forecast function does not answer
   (a dev server), at 2 decimals.
3. **Open-Meteo builders** (11 files in the scan's list) still round to 2
   decimals themselves; the gate's edgeUrl re-snaps them to 0.05° before they
   leave. Moving each builder onto the gate is the next step.
4. **Street View** carries 4 decimals (about 11 m), decided for the
   photograph; above the 2-decimal rule, so it stays listed.
5. **Search, Mapbox bias and the calendar feed** format 2 decimals themselves,
   through our functions; not yet on the gate's cell centre.
6. **The function's cache**: `api/forecast.ts` keeps an answer for an hour
   (`S_MAXAGE` 3600, 10 min stale), `api/home.ts` for 10 minutes. The design
   asks 5–10 min per cell; unchanged here. `api/noaa.ts` is a POST and is not
   cached at the CDN: one upstream request per phone's question.
7. **The weather grid**: the design asks a 0.02° cell for weather. The forecast
   function already uses the coarser 0.05° grid (Batch N); left as it is.
