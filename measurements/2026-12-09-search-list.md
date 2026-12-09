# Search: the 15-place list (2026-12-09)

Run: `node scripts/record-search.mjs --record` at 2026-12-09T16:44:20.287Z.

## Parameters

- Machine: the development Mac, on WiFi. **Not on cellular**: that cannot be measured from this machine; a phone on cellular adds its own radio round trip and is not in these numbers.
- Requests: DIRECT from this machine to Photon (photon.komoot.io), Nominatim (nominatim.openstreetmap.org) and, for addresses, the Census geocoder (through api/census.ts run here). The app sends them through its own function, api/geocode.ts, which is not deployed yet: the URL asked is the one that function would ask, with its headers (User-Agent `ScoutNGo (+https://github.com/Jwillyah/scoutngo)`, Accept-Language: en). A deployed function adds the phone-to-Vercel leg and Vercel-to-Photon instead of this machine-to-Photon.
- Search: the picker's own (tests/searchListRun.ts), as typed without Enter (Photon; Nominatim only when Photon has not the name), ranked on the phone from a current spot at 36.85, -75.98 (Virginia Beach). That spot is never sent.
- Time to the first result: ~0 ms when the first row comes from the phone (a pasted position, our own spots; the phone's own search, timed, is printed beside it); otherwise the whole search's time from this machine, every request it made in turn, which is when the picker shows the answer. The picker's 250 ms pause after the last key comes on top of a network row.
- Nominatim no faster than one a second; 2 s between queries.

## Result: 15 of 15 with the right place in the first three

Photon round trips this run: 14, median 5003 ms, fastest 5002 ms, slowest 5004 ms.

| # | query | right place in top 3? | top 3 | time to first result | every request (ms, status) |
|---|---|---|---|---|---|
| l1 | Rudee Inlet | yes, row 1 | Rudee Inlet (Virginia Beach, VA); 1st Street Jetty (Virginia Beach, VA) [Surf spot] | ~0 ms (on the phone; found in 9 ms) | 5004 failed photon.komoot.io; 298 200 nominatim.openstreetmap.org; 316 200 nominatim.openstreetmap.org |
| l2 | First Landing State Park | yes, row 2 | First State (East Nelson Street, Dresden); First Landing State Park (Virginia Beach, Virginia) [Nature reserve]; First State (Callaway Street West, Leesburg) [Bank] | 18739 ms + 250 ms pause (Photon did not answer in 5003 ms) | 5003 failed photon.komoot.io; 431 200 nominatim.openstreetmap.org; 5004 failed photon.komoot.io; 8003 failed nominatim.openstreetmap.org; 281 200 nominatim.openstreetmap.org |
| l3 | Croatan Beach | yes, row 1 | Croatan (Virginia Beach, VA) [Surf spot]; Virginia Beach (Croatan, VA) [Surf spot]; Croatan (North Carolina) [Hamlet] | ~0 ms (on the phone; found in 17 ms) | 5003 failed photon.komoot.io; 219 200 nominatim.openstreetmap.org; 394 200 nominatim.openstreetmap.org |
| l4 | 1st Street Jetty | yes, row 1 | 1st Street Jetty (Virginia Beach, VA) [Surf spot] | ~0 ms (on the phone; found in 13 ms) | 5003 failed photon.komoot.io; 3020 200 nominatim.openstreetmap.org; 2213 200 nominatim.openstreetmap.org |
| l5 | sandbrige | yes, row 1 | Sandbridge (VA) [Surf spot]; Sandbridge Beach (VA) [Surf spot] | ~0 ms (on the phone; found in 12 ms) | 5003 failed photon.komoot.io; 367 200 nominatim.openstreetmap.org; 235 200 nominatim.openstreetmap.org |
| l6 | Kitty Hawk Pier | yes, row 1 | Kitty Hawk Pier (Kitty Hawk, NC) [Pier]; Kitty Hawk (North Carolina) | ~0 ms (on the phone; found in 11 ms) | 5003 failed photon.komoot.io; 475 200 nominatim.openstreetmap.org |
| l7 | Outer Banks | yes, row 1 | Outer Banks Pier (Nags Head, NC) [Pier]; Outer Banks (Waves, North Carolina) [Island] | ~0 ms (on the phone; found in 10 ms) | 5003 failed photon.komoot.io; 1299 200 nominatim.openstreetmap.org; 315 200 nominatim.openstreetmap.org |
| l8 | Brew River Salisbury MD | yes, row 1 | Brew River (West Main Street, California) [Pub] | 5908 ms + 250 ms pause (Photon did not answer in 5003 ms) | 5003 failed photon.komoot.io; 890 200 nominatim.openstreetmap.org |
| l9 | 23451 | yes, row 1 | 23451 (Virginia Beach, Virginia); 23451 (Vendychany Settlement Hromada, Mohyliv-Podilskyi Raion, Ukraine); 23451 (Governorate of Jeddah, Makkah Region, Saudi Arabia) | 6314 ms + 250 ms pause (Photon did not answer in 5003 ms) | 5003 failed photon.komoot.io; 196 200 nominatim.openstreetmap.org; 301 200 nominatim.openstreetmap.org |
| l10 | 2101 Atlantic Ave Virginia Beach | yes, row 1 | Holiday Inn VA Beach-Oceanside (21st St) by IHG (2101 Atlantic Avenue, Virginia Beach) [Address] | 5553 ms + 250 ms pause (Photon did not answer in 5003 ms) | 5003 failed photon.komoot.io; 546 200 nominatim.openstreetmap.org |
| l11 | New Smyrna Beach | yes, row 1 | New Smyrna Beach (FL) [Surf spot]; New Smyrna Beach (Flagler Ave, FL) [Surf spot]; New Smyrna (Dixie Freeway, New Smyrna Beach) | ~0 ms (on the phone; found in 10 ms) | 5002 failed photon.komoot.io; 346 200 nominatim.openstreetmap.org; 8004 failed nominatim.openstreetmap.org |
| l12 | Lisbon | yes, row 1 | Lisbon (Portugal); Lisbon (Center Township, Ohio); Lisbon (Southeastern Connecticut Planning Region, Connecticut) | 6312 ms + 250 ms pause (Photon did not answer in 5003 ms) | 5003 failed photon.komoot.io; 540 200 nominatim.openstreetmap.org; 286 200 nominatim.openstreetmap.org |
| l13 | Uluwatu | yes, row 2 | Uluwatu (Citra Maja City, Maja, Indonesia) [Neighborhood]; Uluwatu (Pecatu, Kuta Selatan, Indonesia); Uluwatu (Lasarka, Dakhla, Morocco) | 6153 ms + 250 ms pause (Photon did not answer in 5003 ms) | 5003 failed photon.komoot.io; 342 200 nominatim.openstreetmap.org; 134 200 nominatim.openstreetmap.org |
| l14 | 36.85, -75.97 | yes, row 1 | Dropped pin [Dropped pin] | ~0 ms (on the phone; found in 0 ms) | none |
| l15 | https://www.google.com/maps/place/Rudee+Inlet/@36.8312,-75.9696,15z | yes, row 1 | Rudee Inlet [Dropped pin] | ~0 ms (on the phone; found in 1 ms) | none |

References: each case's reference point and tolerance are in tests/searchListRun.ts (read off a map by hand: approximate).
