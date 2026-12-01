# The radar's past frames and its colours (Batch SIMPLE-4, Sections 2.2 and 2.3)

Run 2026-12-01T02:39:23.459Z by scripts/measure-radar-frames.mjs, from the live services.
Parameters: Iowa State tile z/x/y 7/33/49 (past frames); zoom 5 tiles 8/13, 9/13, 8/12, 9/12, 7/12, 7/13, 8/11, 9/11 (light share, scheme); LibreWXR's three newest scans.

## past: Iowa State's composite at past times

Newest scan 2026-12-01T02:40:00.000Z.

```
    0 min  202612010240  HTTP 200   63258 bytes  md5 aab40bf3c1  171 ms
  -10 min  202612010230  HTTP 200   63349 bytes  md5 833585fed9  357 ms
  -60 min  202612010140  HTTP 200   32922 bytes  md5 07b2f0cd14  168 ms
 -120 min  202612010040  HTTP 200   13163 bytes  md5 889ddd1105  68 ms
   10 min  202612010250  HTTP 503      29 bytes  md5 0fbecf93bc  62 ms
```

## list: LibreWXR's frames

12 scans, 10 to 10 minutes apart, from 2026-12-01T00:40:00.000Z to 2026-12-01T02:30:00.000Z; 6 nowcast frames to 2026-12-01T03:30:00.000Z.

## light: how much of Iowa State's echo is under 20 dBZ

28011 echo pixels; 26875 under 20 dBZ (96%).

```
 -40 to -30 dBZ  2
 -30 to -20 dBZ  164
 -20 to -10 dBZ  1693
 -10 to 0 dBZ  8383
   0 to 10 dBZ  12959
  10 to 20 dBZ  3674
  20 to 30 dBZ  895
  30 to 40 dBZ  214
  40 to 50 dBZ  24
  50 to 60 dBZ  2
  60 to 70 dBZ  1
```

## scheme: LibreWXR's scheme 0 against scheme 2 and Iowa State

Scheme 2's colour bands, as scheme 0 values (each band is 5 dB wide from 10 dBZ, so value - 32 = dBZ):

```
rgb(136,221,238)  values 42 to 46  (7441 px)
rgb(0,153,204)  values 47 to 51  (5302 px)
rgb(0,119,170)  values 52 to 56  (3380 px)
rgb(0,85,136)  values 57 to 61  (2975 px)
rgb(255,238,0)  values 62 to 66  (866 px)
rgb(255,170,0)  values 67 to 71  (56 px)
rgb(255,119,0)  values 72 to 75  (16 px)
```

Iowa State's dBZ on the same pixel, median, for scheme 0 values with 50 or more pixels:

```
value 42 (value - 32 = 10 dBZ)  Iowa State median 11 dBZ  (136 px)
value 43 (value - 32 = 11 dBZ)  Iowa State median 12.5 dBZ  (183 px)
value 44 (value - 32 = 12 dBZ)  Iowa State median 13.5 dBZ  (242 px)
value 45 (value - 32 = 13 dBZ)  Iowa State median 15 dBZ  (314 px)
value 46 (value - 32 = 14 dBZ)  Iowa State median 15.5 dBZ  (392 px)
value 47 (value - 32 = 15 dBZ)  Iowa State median 16.5 dBZ  (474 px)
value 48 (value - 32 = 16 dBZ)  Iowa State median 17.5 dBZ  (435 px)
value 49 (value - 32 = 17 dBZ)  Iowa State median 18.5 dBZ  (438 px)
value 50 (value - 32 = 18 dBZ)  Iowa State median 19.5 dBZ  (433 px)
value 51 (value - 32 = 19 dBZ)  Iowa State median 21 dBZ  (389 px)
value 52 (value - 32 = 20 dBZ)  Iowa State median 22 dBZ  (317 px)
value 53 (value - 32 = 21 dBZ)  Iowa State median 22.5 dBZ  (286 px)
value 54 (value - 32 = 22 dBZ)  Iowa State median 23.5 dBZ  (276 px)
value 55 (value - 32 = 23 dBZ)  Iowa State median 24 dBZ  (250 px)
value 56 (value - 32 = 24 dBZ)  Iowa State median 25.5 dBZ  (213 px)
value 57 (value - 32 = 25 dBZ)  Iowa State median 25.5 dBZ  (174 px)
value 58 (value - 32 = 26 dBZ)  Iowa State median 26 dBZ  (152 px)
value 59 (value - 32 = 27 dBZ)  Iowa State median 26.5 dBZ  (141 px)
value 60 (value - 32 = 28 dBZ)  Iowa State median 28.5 dBZ  (103 px)
value 61 (value - 32 = 29 dBZ)  Iowa State median 30 dBZ  (75 px)
value 62 (value - 32 = 30 dBZ)  Iowa State median 29 dBZ  (78 px)
value 63 (value - 32 = 31 dBZ)  Iowa State median 32 dBZ  (57 px)
```
