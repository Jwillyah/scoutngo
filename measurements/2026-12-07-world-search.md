# Search worldwide: 15 spots, alone and with their country (2026-12-07)

Run: `node scripts/live-world-search.mjs --record` on 2026-12-07T03:12:50.802Z, live Photon and Nominatim, the spot picker's own path (tests/searchAddressRun.ts), first run: no location, no saved spots. Identification on every request: ScoutNGo (+https://github.com/Jwillyah/scoutngo).
A hit: one of the first 3 rows named like the spot, within its tolerance of a reference point read off a map by hand: approximate (tests/worldSearchRun.ts).

- Name alone: 14/15 (bar 14/15)
- Name with country: 15/15 (bar 14/15)

| id | query | result | hit | ms |
|---|---|---|---|---|
| w1 | El Zonte | #1 Playa El Zonte (Bitcoin Beach) (Chiltiupán, La Libertad, El Salvador), 1 km from the reference | yes | 1041 |
| c1 | El Zonte el salvador | #1 Playa El Zonte (Bitcoin Beach) (Chiltiupán, La Libertad, El Salvador), 1 km from the reference | yes | 939 |
| w2 | Uluwatu | #2 Uluwatu (Pecatu, Kuta Selatan, Indonesia), 0 km from the reference | yes | 1036 |
| c2 | Uluwatu Bali | #1 Uluwatu (Pecatu, Kuta Selatan, Indonesia), 0 km from the reference | yes | 957 |
| w3 | Ericeira | #1 Ericeira (Mafra, Lisboa, Portugal), 0 km from the reference | yes | 1030 |
| c3 | Ericeira Portugal | #1 Ericeira (Mafra, Lisboa, Portugal), 0 km from the reference | yes | 943 |
| w4 | Hossegor | #1 Soorts-Hossegor (Dax, Landes, France), 1 km from the reference | yes | 1033 |
| c4 | Hossegor France | #1 Soorts-Hossegor (Dax, Landes, France), 1 km from the reference | yes | 939 |
| w5 | Pipeline | #1 Oahu (Pipeline, HI), 0 km from the reference | yes | 1040 |
| c5 | Pipeline Hawaii | #1 Pipeline (Pūpūkea, Waiale‘e), 0 km from the reference | yes | 950 |
| w6 | Jeffreys Bay | #1 Jeffreys Bay (Kouga Local Municipality, Sarah Baartman District Municipality, South Africa), 0 km from the reference | yes | 3868 |
| c6 | Jeffreys Bay South Africa | #1 Jeffreys Bay (Kouga Local Municipality, Sarah Baartman District Municipality, South Africa), 0 km from the reference | yes | 963 |
| w7 | Tamarindo | #1 Tamarindo (Santa Cruz, Guanacaste, Costa Rica), 0 km from the reference | yes | 1050 |
| c7 | Tamarindo Costa Rica | #2 Playa Tamarindo (Santa Cruz, Guanacaste, Costa Rica), 0 km from the reference | yes | 944 |
| w8 | Puerto Escondido | #1 Puerto Escondido (San Pedro Mixtepec, Oaxaca, México), 1 km from the reference | yes | 1035 |
| c8 | Puerto Escondido Mexico | #2 Puerto Escondido (San Pedro Mixtepec, Oaxaca, México), 1 km from the reference | yes | 968 |
| w9 | Byron Bay | #1 Byron Bay (New South Wales, Australia), 1 km from the reference | yes | 1030 |
| c9 | Byron Bay Australia | #1 Byron Bay (New South Wales, Australia), 1 km from the reference | yes | 972 |
| w10 | Raglan | #1 Raglan (Waikato District, Waikato, New Zealand / Aotearoa), 0 km from the reference | yes | 1056 |
| c10 | Raglan New Zealand | #1 Raglan (Waikato District, Waikato, New Zealand / Aotearoa), 0 km from the reference | yes | 942 |
| w11 | Taghazout | #1 Taghazout ⵜⴰⵖⴰⵣⵓⵜ تغازوت (caïdat de Taghazout, cercle d'Agadir-Atlantique, Maroc ⵍⵎⵖⵔⵉⴱ المغرب), 6 km from the reference | yes | 1043 |
| c11 | Taghazout Morocco | #1 Plage de Taghazout (Taghazout ⵜⴰⵖⴰⵣⵓⵜ تغازوت, Souss-Massa ⵙⵓⵙⵙ-ⵎⴰⵙⵙⴰ سوس-ماسة, Maroc ⵍⵎⵖⵔⵉⴱ المغرب), 2 km from the reference | yes | 967 |
| w12 | Nazaré | #2 Nazaré (Leiria, Portugal), 0 km from the reference | yes | 1029 |
| c12 | Nazare Portugal | #1 Praia da Nazaré (Nazaré, Portugal), 0 km from the reference | yes | 993 |
| w13 | Lofoten | not in the list; first 3: Lofoten (Boardwalk, Unga) | NO | 1061 |
| c13 | Lofoten Norway | #1 Lofoten surfsenter (Vestvågøy, Norge), 19 km from the reference | yes | 951 |
| w14 | Bondi | #1 Bondi Beach (Sydney, New South Wales, Australia), 1 km from the reference | yes | 1073 |
| c14 | Bondi Australia | #1 Bondi Beach (Sydney, New South Wales, Australia), 1 km from the reference | yes | 951 |
| w15 | Chicama | #1 Chicama (Ascope, La Libertad, Perú), 49 km from the reference | yes | 1040 |
| c15 | Chicama Peru | #1 Chicama (Ascope, La Libertad, Perú), 49 km from the reference | yes | 940 |
