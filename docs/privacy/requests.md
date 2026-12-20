# What leaves the phone: every outgoing request (audit, 20 Dec)

SIMPLE-8d-1d, Section 5, per `docs/design/privacy-location.md`. Found from the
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
| National Weather Service: points, hourly grid, alerts at the spot, marine and public zones, forecast discussion, station list | api.weather.gov | the **0.02° cell centre** from the gate (since this section; was the pin to 2 decimals) | **not yet**: no function for weather.gov | `src/lib/nwsHourly.ts:29`, `src/lib/stormData.ts:258`, `src/lib/coastData.ts:68`, `src/lib/vividData.ts:123`, `src/lib/skyFireData.ts:248`, `:278` |
| Lightning map | nowcoast.noaa.gov | a box to 1 decimal (about 10 km) | **not yet** | `src/lib/stormData.ts:40`, `:185` |
| Place search, naming a pin | this app (`/api/geocode`), then Photon and Nominatim | the typed words; a pin to name, or the search bias, to 2 decimals | yes | `src/lib/geoProxy.ts:13`; `src/lib/search.ts:134`, `:252`; `src/lib/spotSearchData.ts:104`; `api/geocode.ts:195` |
| Address search, last tries | this app (`/api/census`, `/api/search`) | the typed address; the Mapbox bias to 2 decimals | yes | `src/lib/spotSearchData.ts:321`; `src/lib/mapboxSearch.ts:25`, `:164` |
| Calendar feed (only if you subscribe) | this app (`/api/calendar`), which asks Open-Meteo and aviationweather.gov itself | the spot to 2 decimals, in the feed URL | yes | `src/core/calendarFeed.ts:38`; `api/calendar.ts:41`, `:67` |
| Street View (only when opened) | this app (`/api/streetview`), then Google | the spot to **6 decimals**, in the body | yes, but **not yet** snapped | `src/lib/groundView.ts:14`, `:32`; `api/streetview.ts:62` |
| Wind page ground picture | server.arcgisonline.com (export) | a box to **5 decimals** round a centre rounded to 3 | **not yet** on a tile grid | `src/lib/thumb.ts:13`, `:29` |
| Trees, buildings, hazards, open ground | overpass.kumi.systems, overpass.private.coffee, overpass-api.de | a box round the spot, **not rounded** (in the POST body) | **not yet** | `src/lib/overpassClient.ts:31`; `src/lib/overpass.ts:45`, `src/lib/trees.ts:30`, `src/lib/buildings.ts:43`, `src/lib/openGroundQuery.ts:55` |
| Map, terrain, aerial and lidar tiles | server.arcgisonline.com, tiles.openfreemap.org, s3.amazonaws.com, state imagery hosts, imagery.nationalmap.gov, s3-us-west-2…, overturemaps… | a map cell (z/x/y or a tile box): marked as tiles, exempt | no (tiles) | `src/lib/offlineSources.ts:11`, `:17`; `src/data/imagerySources.ts:45` |
| Rain and cloud layers | api.librewxr.net, gibs.earthdata.nasa.gov, mesonet.agron.iastate.edu (radar tiles) | map cells: marked as tiles | no (tiles) | `src/lib/worldRain.ts:20`; `src/lib/skyObsData.ts:261` |

## No coordinates

| Service | Host(s) | What it learns | Via function | Evidence |
|---|---|---|---|---|
| Tides | api.tidesandcurrents.noaa.gov | a station number and dates | **not yet** | `src/lib/noaa.ts:25`; `src/lib/waterline/datums.ts:14` |
| Buoys | this app (`/api/buoy`), then NDBC | a buoy number | yes | `src/lib/buoy.ts:14`; `api/buoy.ts:145` |
| River gauges | waterservices.usgs.gov | gauge numbers (nearest worked out on the phone) | **not yet** | `src/lib/waterTemp.ts:34` |
| Airport weather, pilot reports | this app (`/api/metar`, `/api/pirep`), then aviationweather.gov | a station id | yes | `src/lib/skyFireData.ts:196`; `src/lib/skyObsData.ts:156`; `api/pirep.ts:30` |
| Soundings, station reports, SPC watches | mesonet.agron.iastate.edu | a site id, station ids, the national files whole | **not yet** | `src/lib/skyObsData.ts:107`; `src/core/asos.ts:8`; `src/lib/stormRiskData.ts:26` |
| SPC outlooks | www.spc.noaa.gov | nothing: the national day 1 and 2 files | **not yet** | `src/lib/stormRiskData.ts:25` |
| Space weather (K index) | services.swpc.noaa.gov | nothing: one file for everyone | **not yet** | `src/lib/kp.ts:25` |
| Hurricanes | this app (`/api/nhc`) | nothing: the active storms | yes | `src/lib/coastData.ts:22`; `api/nhc.ts:45` |
| UV | this app (`/api/uv`), then the EPA | the ZIP code | yes | `src/lib/uvHere.ts:29`; `api/uv.ts:57` |
| FAA airspace | services6.arcgis.com | nothing: the whole country's shapes | **not yet** | `src/lib/faaLiveData.ts:20` |
| TFRs | this app (`/api/tfr`), then tfr.faa.gov | nothing: every TFR in the country | yes | `src/lib/faaLiveData.ts:21`; `api/tfr.ts:38` |
| Update check | api.github.com | the public repository name | no | `src/lib/build.ts:208` |
| Call sheet (only on Write) | api.anthropic.com | what you ask, with your key | no | `src/lib/callSheet.ts:21` |

## The gate and the build test (what is done)

- `src/core/locationGate.ts`: the 0.02° cell centre (`urlCoord`, `urlPoint`)
  for direct requests, the 0.05° grid (`snapEdge`) for the forecast function,
  the `SERVICES` list and `requestProblem`.
- `tests/locationGate.test.ts` builds real requests from a precise pin
  (36.841234, -75.981234) with the app's own builders (Open-Meteo through
  edgeUrl, the handoff cells, five weather.gov fetchers, the lightning box, the
  geocode bodies, the calendar feed) and fails on a coordinate with more than
  2 decimals, or a weather, ocean, geocode or FAA host asked without the
  function, outside NOT_YET. A source scan fails when a file other than the
  gate formats a coordinate into a URL, outside its own shrink-only list.
- Map-tile hosts are exempt only where `SERVICES` marks them `tiles`.

## Not yet (listed, not done)

1. **weather.gov, nowCOAST, SPC, IEM, SWPC, NOAA tides, USGS, the FAA's
   ArcGIS** are asked by the phone, not through a function. weather.gov now
   gets the 0.02° cell centre; the rest send no position (ids or whole files)
   except nowCOAST's 1-decimal box.
2. **Open-Meteo builders** (11 files in the scan's list) still round to 2
   decimals themselves; the gate's edgeUrl re-snaps them to 0.05° before they
   leave. Moving each builder onto the gate is the next step.
3. **Street View** (6 decimals), **the Esri ground picture** (5) and
   **Overpass boxes** (unrounded) carry more than 2 decimals.
4. **Search, Mapbox bias and the calendar feed** format 2 decimals themselves,
   through our functions; not yet on the gate's cell centre.
5. **The function's cache**: `api/forecast.ts` keeps an answer for an hour
   (`S_MAXAGE` 3600, 10 min stale), `api/home.ts` for 10 minutes. The design
   asks 5–10 min per cell; unchanged here.
6. **The weather grid**: the design asks a 0.02° cell for weather. The forecast
   function already uses the coarser 0.05° grid (Batch N); left as it is.
