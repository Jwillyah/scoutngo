# The sea to the beach: what the one transform does (SIMPLE-8d-1, Section 1.0)

One function turns a sea into surf at a beach: `seaFaceFt` in
`src/core/surfTransform.ts`. It serves **both** the buoy line ("Cape Henry
8.9 ft 11 s ≈ 5.3 ft at this beach", `src/lib/surfPageData.ts buoyFaceWeighed`)
and the forecast (`surfAt` → `rangeHourAt`, the headline, the week bars, the
chart, and the "Big swell possible" readings `dayReadings` / `modelDayReadings`).
No screen breaks a sea any other way.

## What goes in

A list of parts, each a height (m), a period (s) and the direction it comes
from:

- **Buoy**: its spectral split (swell + wind waves), else its whole sea as one
  part (`buoySeaParts`).
- **Forecast**: Open-Meteo Marine's swells and wind waves, plus whatever of the
  whole sea they leave out as one more part (`forecastSeaParts`), **read at the
  spot's handoff cell** (below), not in the beach's own coastal cell.

## What it does to each part

```
face_i = H_i × factor × periodShare(T_i) × √partShare(off_i)
```

| step | what | where it was set |
|---|---|---|
| direction | the share of the part's energy that reaches the beach: cos² of its angle off the beach normal, spread over ±50° (five directions), normalised to 1 head-on. 0.66 at 50° off, 0.14 at 100°, nothing from 140° | 14 Nov, VB (`measurements/2026-11-16-surf-transform.md`) |
| period | the share of the height that breaks as a face: smoothstep of T / 11 s. 0.43 at 5 s, 0.57 at 6 s, 0.78 at 7.7 s, 1 from 11 s | 8 Dec, VB (`tests/surfVb8Dec.test.ts`) |
| beach | the region's factor (`src/core/beachFactor.ts`): VB 0.83, OBX 1.17, elsewhere 1 | the beach observations |

The parts combine by energy, root-sum-square. A part with no period, or no
direction at a beach with a known facing, is left out (never guessed).

## Where the forecast is handed over (Section 1.3, 1.4)

`src/core/surfHandoff.ts`. The sea was read in the beach's own model cell,
which had already dissipated half the swell (`measurements/2026-12-12-big-swell.md`).
Now each spot walks its own beach normal: points at 5–40 km, each to 2
decimals, asked in one request (`src/lib/tideSheetData.ts handoffMarineUrl`).
The model answers each with its grid cell. The handoff is the nearest cell
that:

- is sea (the model has a wave height there);
- has a clear line to the spot (no land cell between it and the coast's first
  sea cell: an island on the line cuts off everything past it);
- does not border the coast (the first sea cell on the line never qualifies
  while open water lies beyond);
- is deep enough: it holds at least 90% of the height of the farthest open
  cell on the line. The phone has no bathymetry; "deeper than half a
  wavelength" is read off the model, which has: where the shelf has stopped
  taking height off.

On the 12–16 Dec runs that is 25 km at Sandbridge, 30 km at 1st St (their beach
cells were one cell; now each has its own), 30 km at Kitty Hawk, 25 km at the
Outer Banks Pier, 20 km at Bluff Beach (`tests/surfTruthReplay.test.ts`). The
water temperature stays the beach cell's. The other wave models (the bigger-swell
watch) are asked at the same handoff cell, so the watch and the call read one
sea.

## The physics cross-check (Section 1.1)

`src/core/surfKomar.ts`: Komar–Gaughan, Hb = 0.39 · g^(1/5) · (T · H0²)^(2/5),
after the same direction window, parts by energy, × a shelf factor by region
(VB 0.6, OBX 0.95, uncalibrated 0.8), face range Hb to 1.3 × Hb. It is
computed beside the transform and shown in the truth replay; it does not yet
move the headline.

## Open (for Jwilly)

The replay meets 3 of 6 rows, not the batch's 5 (`tests/surfTruthReplay.test.ts`,
the `fails` case flips when it is met):

- **Nags Head buoy, 6.6 ft 7 s SE → 7–8 ft.** A 7 s sea 70° off the pier's
  facing: the transform gives 3.5 ft (period 0.70 × direction √0.43), Komar
  after the direction window 5.2. 7.7 (the found-doc check) is Komar with the
  direction ignored. Either the direction window is too harsh for OBX (refraction
  on a narrow shelf turns more of a SE sea onto the beach than the ±50° spread
  allows) or the row's 7–8 is NWS's advisory wording, not faces.
- **Sandbridge 13 Dec 9:37 AM 0–1 vs 1st St 13 Dec 9:12 AM 2–3.** The same
  ~1.9 ft 8 s E swell, 25 minutes apart, 15 km apart, nearly head-on to both.
  No transform reading the offshore sea can give both; one of these two rows is
  the one the pass line lets fail.
- **Using Komar for the headline** would pass more rows on OBX and Bluff but
  re-opens 8 Dec (VB's 5–6 s windswell, buoys 5.6–6.9 ft, beach 1–2): Komar's
  T^0.4 makes short-period sea break nearly as tall as groundswell.
