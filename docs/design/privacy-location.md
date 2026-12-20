# Keeping the pin on the phone (design, 14 Dec)

Goal: no outside company ever gets the exact pin or the user's IP. Same app for the user: no extra taps, no slower.

## Five tools (use them together)
1. **Snap to a grid cell.** Before any request, the pin becomes the center of a 0.02° cell (about 2 km). Weather models are already grids (HRRR 3 km, ECMWF 9 km, GFS 25 km, wave models 5–25 km), so the forecast at the cell center is the same answer. Everyone in that cell sends the *identical* request, so a request can't be told apart from anyone else's in the area.
2. **Go through our edge function.** The provider sees our server, not the phone's IP. The function caches each cell for 5–10 min and logs nothing. One upstream request then serves everyone in that cell.
3. **Download the area, pick on the phone.** Fetch a whole region (the station index already works this way) and let the phone find the nearest station, alert polygon or airspace shape itself.
4. **Do the math on the phone.** Sun, moon, field of view and bearings already work this way. Add tides (harmonic constants → curve on the phone) and nearest-place names.
5. **The surf "handoff cell" is offshore anyway.** The wave request goes to the deep-water cell chosen by the spot card, never the pin.

## Service by service
| What | Needs | Today (check in the audit) | Target |
|---|---|---|---|
| Weather (Open-Meteo, HRRR, etc.) | forecast near you | probably the exact pin, maybe straight from the phone | snapped cell, via the function |
| Waves (Open-Meteo Marine) | offshore swell | probably the pin | the offshore handoff cell, via the function |
| Buoys and stations (NDBC, CO-OPS, METAR) | the nearest station | station ID (already private) | the same |
| Tides | the curve at your beach | station ID | the same; later harmonics on the phone (works worldwide too) |
| NWS alerts | is my spot inside an alert | ? | fetch all active alerts for the state or region, test the polygons on the phone |
| FAA airspace | exact edges matter | ? | download the region's airspace shapes once, test on the phone. No point sent. |
| Radar and satellite tiles | the map you're looking at | viewport tiles | through the function, plus one ring of neighbor tiles |
| Address search | turn text into a place | the typed text, via the function (as designed) | the same. Local spots and history come first, so most searches never leave the phone. |
| Reverse geocode (the pin's name) | a name for the header | the exact pin | **a local place list** (beaches, piers, towns per region, from OSM/GeoNames) → no request at all, and it fixes the house-number name too |

## One guard so it can't slip back
- **One "location gate" module is the only code allowed to build a URL with coordinates.** It always snaps (or uses a station ID or offshore cell) and always routes through the function, except for marked map-tile URLs.
- **A test fails the build if any outgoing request has coordinates with more than 2 decimals,** or goes to a weather, ocean, geocode or FAA host without going through the function.

## What the user sees
- Nothing changes on the phone, and speed is the same or faster (shared cache).
- An About page, "What leaves your phone", lists every request in plain words, for example "Weather: the 2 km area you're in, through our server."

## Order
- **8d-1 (before launch):**
  - Audit every outgoing request.
  - Build the location gate and the build test.
  - Snap weather and waves to cells, routed through the function.
  - Write the "What leaves your phone" page.
- **After launch:**
  - Local place names.
  - Alerts and airspace tested on the phone.
  - Tide harmonics on the phone.
  - Region tiles (from surf-engine-v2).
