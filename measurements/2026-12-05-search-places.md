# Search: 30 queries and 30 addresses (2026-12-05)

Run: `node scripts/measure-search-places.mjs --record` on 2026-12-05T19:05:07.800Z, live services (Photon, Nominatim, the Census geocoder through api/census.ts), the spot picker's own path (tests/searchAddressRun.ts). Identification on every request: ScoutNGo (+https://github.com/Jwillyah/scoutngo).

- B4 mix (10 businesses, 10 beaches and parks, 10 addresses): 24/30 (bar 27/30)
- S4 addresses only: 19/20 within 300 m of the county's own address point; 19/20 the right house on the right street at any distance (bar 28/30)

| id | query | result | pass | ms |
|---|---|---|---|---|
| b1 | Zekes restaurant Virginia beach | Zeke's, Virginia Beach, VA: 1.4 km from the reference | yes | 1382 |
| b2 | coach house virginia beach | no result named like /coach house/; saw nothing | NO | 964 |
| b3 | chichos pizza va beach | Chicho’s, Virginia Beach, VA: 10.7 km from the reference | yes | 983 |
| b4 | watermans surf grill virginia beach | no result named like /waterman/; saw nothing | NO | 4806 |
| b5 | rudees restaurant virginia beach | no result named like /rudee'?s/; saw Rudee Heights (Virginia Beach, Virginia) / Rudee Inlet (Virginia Beach, Virginia) / Lake Rudee (Virginia Beach, Virginia) | NO | 2152 |
| b6 | doumars norfolk | Doumar's Cones & Barbeque, Norfolk, VA: 1.9 km from the reference | yes | 968 |
| b7 | tautogs restaurant virginia beach | Tautog's, Virginia Beach, Virginia: 0.3 km from the reference | yes | 1005 |
| b8 | lynnhaven fish house | no result named like /lynnhaven fish/; saw nothing | NO | 1113 |
| b9 | hot tuna bar and grill va beach | no result named like /hot tuna/; saw nothing | NO | 3002 |
| b10 | the jewish mother virginia beach | no result named like /jewish mother/; saw nothing | NO | 1043 |
| p1 | Sandbridge Beach Virginia Beach | Sandbridge Beach, VA: 0.5 km from the reference | yes | 1004 |
| p2 | Chic's Beach Virginia Beach | Chic's Beach, Virginia Beach, VA: 5.8 km from the reference | yes | 4248 |
| p3 | Ocean View Beach Park Norfolk | Ocean View, Norfolk, Virginia: 1.5 km from the reference | yes | 1058 |
| p4 | First Landing State Park | First Landing State Park, Virginia Beach, Virginia: 2.6 km from the reference | yes | 2621 |
| p5 | mount trashmore park virginia beach | Mount Trashmore, Virginia Beach, Virginia: 1.6 km from the reference | yes | 2237 |
| p6 | Back Bay National Wildlife Refuge | Back Bay National Wildlife Refuge, Virginia Beach, Virginia: 2.7 km from the reference | yes | 1026 |
| p7 | Little Island Park Virginia Beach | Little Island Park, Sandbridge, Virginia Beach, VA: 4.1 km from the reference | yes | 1067 |
| p8 | Buckroe Beach Hampton | Buckroe Beach, Hampton, Virginia: 0.1 km from the reference | yes | 1025 |
| p9 | Norfolk Botanical Garden | Norfolk Botanical Garden, East Beach, Norfolk: 0.9 km from the reference | yes | 1076 |
| p10 | Grandview Beach Hampton | Grandview Beach, Fox Hill, Hampton: 1.2 km from the reference | yes | 1098 |
| a1 | 2401 Courthouse Dr Virginia Beach VA | Virginia Beach City Hall, 2401 Courthouse Drive, Virginia Beach: 25 m from VGIN Virginia Address Points (Virginia Beach City, 1 point) | yes | 974 |
| a2 | 717 General Booth Boulevard Va Beach | Virginia Aquarium and Marine Science Centers, 717 General Booth Boulevard, Virginia Beach: 79 m from VGIN Virginia Address Points (Virginia Beach City, 1 point) | yes | 1021 |
| a3 | 425 E Pinner Street Suffolk VA 23434 | 425 Pinner Street, Suffolk, VA: 1 m from VGIN Virginia Address Points (Suffolk City, 1 point) | yes | 986 |
| a4 | 810 Union St Norfolk | City Hall Complex, 810 Union Street, Norfolk: 9 m from VGIN Virginia Address Points (Norfolk City, 1 point) | yes | 985 |
| a5 | 114 Settlers Landing Rd Hampton VA | 114 Settlers Landing Road, Hampton, VA: 15 m from VGIN Virginia Address Points (Hampton City, 1 point) | yes | 1799 |
| a6 | 2506 Warwik Blvd Newport News | 2506 Warwick Boulevard, Newport News, VA: 3 m from VGIN Virginia Address Points (Newport News City, 1 point) | yes | 1074 |
| a7 | 1605 Great Bridge Blvd Chesapeake VA | 1605 Great Bridge Boulevard, Chesapeake, VA: 15 m from VGIN Virginia Address Points (Chesapeake City, 1 point) | yes | 999 |
| a8 | 6039 High St Portsmouth VA | 6039 High Street West, Portsmouth, VA: 110 m from VGIN Virginia Address Points (Portsmouth City, 1 point) | yes | 1445 |
| a9 | 150 Grandby St, Norfolk, VA 23510 | Dominion Enterprises, 150 Granby Street, Norfolk: 13 m from VGIN Virginia Address Points (Norfolk City, 1 point) | yes | 1120 |
| a10 | 245 W Olney Rd Norfolk VA | 245 West Olney Road, Norfolk, VA: 79 m from VGIN Virginia Address Points (Norfolk City, 1 point) | yes | 1337 |
| a11 | 116 Colley Avenue Norfolk | 116 Colley Avenue, Norfolk, VA: 156 m from VGIN Virginia Address Points (Norfolk City, 1 point) | yes | 1216 |
| a12 | 5201 Mercury Blvd Hampton | Popeyes, 5201 West Mercury Boulevard, Hampton: 3 m from VGIN Virginia Address Points (Hampton City, 1 point) | yes | 984 |
| a13 | 4521 Battlefield Blvd, Chesapeake, VA | 4521 Old Battlefield Boulevard South, Chesapeake, VA: 193 m from VGIN Virginia Address Points (Chesapeake City, 1 point) | yes | 993 |
| a14 | 442 W Washington St, Suffolk | Suffolk City Hall Building, 442 West Washington Street, Suffolk: 24 m from VGIN Virginia Address Points (Suffolk City, 1 point) | yes | 996 |
| a15 | 512 Atlantic Avenue Virginia Beach VA 23451 | Howard Johnson Virginia Beach At The Beach, 512 Atlantic Avenue, Virginia Beach: 2 m from VGIN Virginia Address Points (Virginia Beach City, 58 points) | yes | 950 |
| a16 | 2506 Warwick Blvd, Newport News, VA 23607 | 2506 Warwick Boulevard, Newport News, VA: 3 m from VGIN Virginia Address Points (Newport News City, 1 point) | yes | 986 |
| a17 | 150 Granby Street Norfolk VA | Dominion Enterprises, 150 Granby Street, Norfolk: 13 m from VGIN Virginia Address Points (Norfolk City, 1 point) | yes | 965 |
| a18 | 6039 High Street, Portsmouth | no address row; saw nothing | NO | 2793 |
| a19 | 5211 Mercury Boulevard Hampton VA 23666 | 5211 West Mercury Boulevard, Hampton, VA: 146 m from VGIN Virginia Address Points (Hampton City, 1 point) | yes | 1469 |
| a20 | 1417 Great Bridge Blvd Chesapeake | 1417 Great Bridge Boulevard, Chesapeake, VA: 11 m from VGIN Virginia Address Points (Chesapeake City, 1 point) | yes | 993 |
