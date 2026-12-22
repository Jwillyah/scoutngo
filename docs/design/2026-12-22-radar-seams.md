# 5.4 radar seams at world zoom: diagnosis (park, 22 Dec, no fix)

I did not use the browser. The full gate held the lock (orchestrator, 16:43).
The evidence comes from code reading, real tiles fetched once with the house
User-Agent, and node scripts that run the app's own painter
(`src/lib/worldRain.ts`) on those tiles.

- Downloaded tiles: `$S/r54-dl/`. This is the LibreWXR frame
  `/v2/radar/1797972600` (12 past frames and 6 nowcast frames in that list),
  z1 and z2 at 256 px with scheme `0/1_0` (the app's own), plus the
  OpenFreeMap planet tiles at z0, z1 and z2.
- Scripts: `$S/r54-scr/`. `lw.mjs` and `cuts.mjs` run the painter; `raw.mjs`
  and `edges.mjs` read the raw tiles; `ofm.mjs` and `ofmras.mjs` read the
  vector tiles.
- Outputs: `$S/r54-painter.txt` and `$S/r54-cuts.txt`.

## Tile ids per source at view 1.3

These come from tile math in the code. I did not observe them in a browser.

- **Radar.** A raster source with tileSize 256. MapLibre rounds the zoom for
  rasters, as does the app's own `rasterTileZoom`
  (`round(1.3 + log2(512/256)) = 2`). So the radar draws **z2**: 90° by about
  20–67° tiles. The preload `tilesInView` asks the same z2 tiles for every
  frame, 18 frames.
- **Basemap.** The Weather map's ground is the vector OpenFreeMap map
  (`vectorBase && vectorDark`, tileSize 512). MapLibre floors the zoom for
  vectors, so it draws **z1**. Tile z1/0/0 covers lon -180..0, lat 0..85:
  North America and the North Atlantic.
- **The ~1236 LibreWXR requests.** I could not recount these without a
  browser. 18 frames of ≤12 z2 tiles would be ≤216 asks, so 1236 implies the
  same tiles being asked again inside one zoom step. That is unproven here.

## (a) The hard rectangular seams: PROVEN, the app's own RADAR_COVER boxes

**Cause.** The satellite estimate is off by default (H8). In that mode
`paintEstimate` calls `clearEstimate`, which wipes **every** pixel whose
estimate weight is above 0.

For the boxed networks (Canada MSC, Europe OPERA, Japan, Taiwan), the weight
is 0 inside the rectangle. `FEATHER_DEG` ramps it up outside the box. That
feather does nothing when the estimate is off, because any weight above 0 is
cleared. So LibreWXR's rain is kept inside the box and erased on the far side
of the box line, cut on a ruler-straight edge.

**Evidence.** `$S/r54-cuts.txt` part A lists every line in today's real z2
tiles where painted rain meets rain the mask cleared, for runs of 8 px or more
on one line:

| Tile | Line of the cut | Pixels on the line | Box edge it is on |
|---|---|---|---|
| z2/1/0 | lon -11.07 | 31 | OPERA west edge, -11 |
| z2/1/0 | lat 71.02 | 33 | OPERA north edge, 71 |
| z2/2/0 | lat 71.02 | 13 | OPERA north edge, 71 |
| z2/1/1 | lon -11.07 | 18 | OPERA west edge, -11 |
| z2/0/1 | lon -139.92 | 26 | Canada west edge, -140 |
| z2/0/1 | lat 49.50 | 20 | Canada south edge, 49.5 (no NEXRAD reach below it) |
| z2/3/1 | lon 126.91 | 14 | JMA west edge, 127 |

Every long straight cut sits on a `RADAR_COVER` edge (lat and lon of each box
are printed at the top of `$S/r54-painter.txt`). The 64×64 maps in that file
show it. For example, z2/1/1 rows 6–8 read `xr` at the OPERA west edge: rain
cleared on the left, drawn on the right.

**What it is not:**

- **Not the per-tile soften or upsample.** Across shared tile edges the mean
  alpha difference is 0.00–3.89 out of 255, against 0.00–0.83 one pixel
  inside (`$S/r54-cuts.txt` part B). That is a sub-1.5% step, not a seam.
- **Not LibreWXR's own tiles.** `edges.mjs` finds no straight edge of 12 px
  or more in the raw tiles south of 68°N, apart from one at -61°S. The few it
  does find are short (12–23 px), lie at 68–82°N, and fall in the estimate,
  which is cleared by default anyway.

## (b) The lighter, different-zoom block over Canada / North Atlantic: NOT PROVEN

Without a browser I could narrow this to two candidates. I could not choose
between them.

**1. The Canada box is kept whole.**
- The Canada `RADAR_COVER` box is lon -140..-52, lat 49.5..60. It reaches
  east over Labrador and the Labrador Sea, which is the "Canada / North
  Atlantic" area.
- Inside it the mask keeps everything LibreWXR sends at full strength,
  including its satellite fill and the faint 12–20 dBZ wash. That wash is
  common in these tiles: z2/0/0 has 7814 px in the 10–14 dBZ bin; see
  `raw.mjs`.
- Everything around the box is cleared, or drawn at 0.55 alpha with the
  estimate on.
- Result: a rectangle of lighter, smoother "rain" with the box's edges. Its
  smoothness can read as a coarser zoom.
- Today's frame has no rain inside the box (the `:` cells in
  `$S/r54-painter.txt`), so I cannot show the block today, only the cut lines
  of (a).

**2. A basemap tile that errored.**
- The Weather map's land colour (`--d-night-mid`) is lighter than its water
  (`--d-night-low`). A missing z1 vector tile shows the background (land) over
  its ocean, or a coarser parent or kept child tile in its place.
- The repo already names this failure (MapView.tsx "A BASEMAP TILE THAT FAILED
  IS ASKED AGAIN", 26 Nov: "a blurred block with hard edges"). It is re-asked
  only after `ErroredTiles`' wait.
- z1/0/0 is exactly North America plus the North Atlantic.
- The real tiles are fine. Water is present at z0, z1 and z2. z0 and z1/0/0
  rasterise to the same 32×32 water map. z1/0/0 is 198 KB; the z2 tiles are
  0.4–1.6 MB.
- So only a slow or failed fetch would cause it. The likely trigger is the
  main thread busy painting rain tiles (each 256 px tile is redrawn at 512 px
  on a canvas). That is unmeasured.
- The gate cannot see either candidate: the fixture basemap has no land.

**What settles it** (one browser run under the lock, with the probe already
written at `$S/r54-scr/probe-radar54.mjs`):

- Real tiles served by `ctx.route` from `$S/r54-dl/`.
- View 1.3 centred on (-60, 45).
- Print the held and rendered tile ids per source, including `@overscaledZ`
  and `errored`.
- Screenshot with the radar on, then off.
- Draw the boxes in magenta.
- Read pixel luminance across the Canada box edges.

If the block is still there with the radar off, it is candidate 2. If it only
shows with the radar on and sits on the box lines, it is candidate 1.
Jwilly's own screenshot would also tell: does the block's edge sit on 60°N /
-52° / 49.5°N, or on a z1 tile line (lon 0 or -180, the equator)?

## Fix I would propose (not made)

1. **Seams (a).** Stop cutting on rectangles. For the boxed networks, build a
   reach mask from their radar sites, as `nexradTileShares` already does for
   NEXRAD: MSC, OPERA and JMA site lists with a range circle each. Then fade
   the rain out over the feather inside the reach edge instead of clearing on
   a line. That is what 8d-2c 5.4 asks: "Where there's no radar coverage, show
   nothing rather than a block". Until then, a stopgap is to clear with a
   ramp, alpha × (1 − weight), instead of "weight > 0 → clear".
2. **One zoom, faded (5.4's "load the tiles at one zoom, fade them in").**
   - At world zoom, give the radar source tileSize 512, so it asks z1 like
     the basemap. LibreWXR serves 512 px tiles (the `{size}` in the path).
   - Give the layer a short `raster-fade-duration`; it is 0 now.
   - Cut the repeated preload asks: the 1236 to recount in the browser run.
3. **Block (b).**
   - If candidate 2: keep z0 loaded under the vector basemap (a world z0
     underlay), so a failed z1 tile shows coarse water rather than land
     colour. Re-ask a failed z1 or z2 tile sooner.
   - If candidate 1: point 1 removes it.
4. **A gate check.** A fixture with real z1–z2 OpenFreeMap tiles and one real
   LibreWXR frame. Have audit-weather-map read pixels across each box edge at
   view 1.3. It fails on a step there larger than the step one tile-width
   away.
