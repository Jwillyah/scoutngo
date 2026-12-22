# The "near Norfolk" tide, against NOAA (22 Dec 2026)

Run: two scratch scripts (not in the repo), 22 Dec 2026 about 08:07-08:30 EST, from the SIMPLE-8d-2c tree at
a798c1f. They read NOAA's station list (mdapi stations.json?type=tidepredictions, 3502 stations), ran the app's
own order on it (src/core/tideWater.ts tideStationOrder, 3 candidates), and asked NOAA's datagetter for each
station's high/low predictions (interval=hilo, MLLW, feet, begin 20261221, end 20261222, time_zone gmt), printed
in America/New_York. Requests carried the house User-Agent and the station id and dates only.

The app's tile on 21 Dec (truth log, docs/design/truth-2026-12-21.md): high 7:40p, low 2:30a, curve low ~2:42p.
Surfline North End (ocean): low 11:13a, high 5:04p.

## Buchanan Creek entrance and the bay side (part 2)

```
8638776 Little Creek, NAB 36.9117,-76.1750 ref 8638863 (Chesapeake Bay)
   L Dec 20, 10:47 PM -0.3 | H Dec 21, 5:24 AM 2.9 | L Dec 21, 11:55 AM -0.2 | H Dec 21, 5:46 PM 2.1 | L Dec 21, 11:43 PM -0.5 | H Dec 22, 6:20 AM 3.1 | L Dec 22, 12:52 PM -0.3 | H Dec 22, 6:44 PM 2.2
8638854 Buchanan Creek entrance 36.8617,-76.1150 ref 8638863 (Chesapeake Bay)
   L Dec 21, 1:34 AM -0.2 | H Dec 21, 7:18 AM 2.1 | L Dec 21, 2:42 PM -0.1 | H Dec 21, 7:40 PM 1.5 | L Dec 22, 2:30 AM -0.3 | H Dec 22, 8:14 AM 2.3 | L Dec 22, 3:39 PM -0.2
8638863 CHESAPEAKE BAY BRIDGE TUNNEL 36.9667,-76.1133 ref self (Chesapeake Bay)
   L Dec 20, 10:38 PM -0.3 | H Dec 21, 5:16 AM 2.8 | L Dec 21, 11:46 AM -0.1 | H Dec 21, 5:38 PM 2.1 | L Dec 21, 11:34 PM -0.4 | H Dec 22, 6:12 AM 3.0 | L Dec 22, 12:43 PM -0.3 | H Dec 22, 6:36 PM 2.2
8638888 Lynnhaven Inlet, Virginia Pilots Dock 36.9067,-76.0900 ref 8638863 (Chesapeake Bay)
   L Dec 20, 11:16 PM -0.3 | H Dec 21, 5:56 AM 2.5 | L Dec 21, 12:24 PM -0.1 | H Dec 21, 6:18 PM 1.8 | L Dec 22, 12:12 AM -0.5 | H Dec 22, 6:52 AM 2.7 | L Dec 22, 1:21 PM -0.3
8638916 Long Creek 36.9033,-76.0700 ref 8638863 (Chesapeake Bay)
   L Dec 20, 11:53 PM -0.3 | H Dec 21, 6:31 AM 1.9 | L Dec 21, 1:01 PM -0.1 | H Dec 21, 6:53 PM 1.4 | L Dec 22, 12:49 AM -0.5 | H Dec 22, 7:27 AM 2.1 | L Dec 22, 1:58 PM -0.3
8638923 Broad Bay Canal 36.9017,-76.0617 ref 8638863 (Chesapeake Bay)
   L Dec 21, 12:38 AM -0.3 | H Dec 21, 7:21 AM 1.6 | L Dec 21, 1:46 PM -0.1 | H Dec 21, 7:43 PM 1.2 | L Dec 22, 1:34 AM -0.4 | H Dec 22, 8:17 AM 1.7 | L Dec 22, 2:43 PM -0.3
pin at Little Creek, NAB: picks 8638776 Little Creek, NAB 0.0 km > 8638867 Bayville 6.6 km > 8638888 Lynnhaven Inlet, Virginia Pilots Dock 7.6 km
pin at Buchanan Creek entrance: picks 8638854 Buchanan Creek entrance 0.0 km > 8638867 Bayville 3.6 km > 8638922 Brown Cove 5.0 km
pin at CHESAPEAKE BAY BRIDGE TUNNEL: picks 8638863 CHESAPEAKE BAY BRIDGE TUNNEL 0.0 km > 8638888 Lynnhaven Inlet, Virginia Pilots Dock 7.0 km > 8638916 Long Creek 8.0 km
pin at Lynnhaven Inlet, Virginia Pilots Dock: picks 8638888 Lynnhaven Inlet, Virginia Pilots Dock 0.0 km > 8638867 Bayville 2.0 km > 8638916 Long Creek 1.8 km
pin at Long Creek: picks 8638888 Lynnhaven Inlet, Virginia Pilots Dock 1.8 km > 8638916 Long Creek 0.0 km > 8638923 Broad Bay Canal 0.8 km
pin at Broad Bay Canal: picks 8638888 Lynnhaven Inlet, Virginia Pilots Dock 2.6 km > 8638923 Broad Bay Canal 0.0 km > 8638916 Long Creek 0.8 km
```

## The harbour pin and the ocean (part 1)

```
near Norfolk 36.85,-76.29: the app's order
  8638610 HAMPTON ROADS (Sewells Point) 10.9 km local, ref self, water Hampton Roads
  8638654 Norfolk 0.8 km local, ref 8638610
  8638596 Craney Island Light 6.3 km local, ref 8638610
  NOAA hilo 8638610: L Dec 21, 12:43 PM -0.1 ft | H Dec 21, 6:27 PM 1.9 ft | L Dec 22, 12:29 AM -0.4 ft | H Dec 22, 7:00 AM 2.8 ft | L Dec 22, 1:42 PM -0.2 ft
VB North End 36.87,-75.98: the app's order
  8639168 Virginia Beach 3.1 km local, ref 8651370 (Duck), water Atlantic
  NOAA hilo 8639168: L Dec 21, 11:09 AM -0.1 ft | H Dec 21, 4:55 PM 2.9 ft | L Dec 21, 10:57 PM -0.4 ft | H Dec 22, 5:32 AM 4.4 ft | L Dec 22, 12:08 PM -0.3 ft | H Dec 22, 5:54 PM 3.0 ft
Cape Henry 8638999: H Dec 21, 5:11 PM 2.6 ft | L Dec 22, 12:28 PM -0.3 ft | H Dec 22, 6:10 PM 2.7 ft
```

## Reading

- The tile's three times are Buchanan Creek entrance's (8638854) to the minute: high 7:40 PM, low 2:42 PM on
  21 Dec, low 2:30 AM on 22 Dec. Not a bug in the times: the pin's station is a creek off Lynnhaven Bay.
- That creek's high is 2 h 45 min after NOAA's Virginia Beach ocean station (4:55 PM) and 2 h 36 min after
  Surfline's North End (5:04 PM). Sewells Point, the harbour's station, is 1 h 32 min after the ocean.
- A pin whose nearest station is Buchanan Creek reads it: its water is the Bay family (reference 8638863, the
  Bay Bridge Tunnel, which does not `read` in REFERENCE_WATER), so the nearest station on that water stays first.
