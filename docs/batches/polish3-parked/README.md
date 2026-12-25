# POLISH-3: what is parked (25 Dec)

## 3 and 6, the Surf page and small copy: parked, ready

`docs/patches/polish3-36.patch` (against da1749b, message in
`polish3-36.msg.txt`). Gate one failed on two audits that still expected the
hidden blue page: weather map counted 4 map icons, and overflow looked for
"More details". Both are fixed in the patch. Gate two passed both, then failed
on projection: "timed out, a failure to LOOK", in the 3D projection audit,
which this patch does not touch. Two failures under the batch's rule, and no
time left before the stop for a third gate. Apply it and gate it as it is.

## 7, radar edges: parked

`docs/patches/polish3-7-radar.patch` (against c4ac33a) is 8d-2e's feather
patch plus two changes:

1. **The seams test's assertions, corrected.** The 11 failures that parked it
   were the test's, not the painter's. It compared the step at the edge to
   the step one feather-width in, which is 0 where the field is whole. It also
   asked for exactly 200 where rounding gives 199, and for whole rain inside
   Canada's box at zoom 2, where the patch itself caps the ramp. Every open
   edge it reads ramps now: the biggest step along the line is 3 to 7 of 200,
   where the old cut was 200 in one pixel.
2. **A try at fading only open edges.** A box would fade only where no US
   (MRMS) box lies across the line.

**Why it is still parked:**

- **Networks meet with a step.** Canada's box fades toward its south edge
  where NEXRAD takes over, and NEXRAD's own 60 km fade is about 4 px at
  zoom 2. Along 100°W the rain steps 32 to 200 over 4 px near 50°N. That is a
  seam, not a fade.
- **Closing the shared edges moves the cut.** Change 2 leaves a new hard step
  (200 to 19) at 66.5°W, the corner of the US box.
- **The fix is real site lists.** Each network needs its radar sites with
  range rings (MSC, OPERA, JMA), as NEXRAD already has, in place of the
  boxes. That is not polish.

## Not done in landed sections

- **1, the Wind tile still opens the Weather map.** The batch wants it to open
  its page. It is a one-line change in App.tsx, but 7 browser audits (a11y,
  wind, weather map, planner, pages, one number, clean map) expect the map
  first.
- **5, the day sheet's "new look".** Not done. The light words, the merged
  hours and the full-moon rows landed.

## For Jwilly

- **0, Sandbridge's beach number.** The card now leads with the swell: 2.6 ft
  at 12 s from the ESE, "+ 5.6 ft wind chop, blowing out to sea", and no
  verdict, because most of the buoy's sea heads away. Its number at the beach
  is still about 2.3 ft. The batch expected 3 to 4, but only 0.8 m of swell
  reached the beach and the VB beach factor (0.83) rests on one look (10 Nov).
  A second look at a 12 s swell would move it.
- **6, the drone tile.** "Too windy" now shows only over the limit. From 85%
  of the limit up to it, the tile says "Breezy".
