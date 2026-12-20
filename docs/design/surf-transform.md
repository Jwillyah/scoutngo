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
| beach | the factor the app uses at the point (`src/lib/beachFactorHere.ts factorHere`): your own field reports there once you have three, else the region's (`src/core/beachFactor.ts`: VB 0.83, OBX 1.17, elsewhere 1) times a listed jetty's own within 0.5 km (`src/core/jettyFactor.ts`: 1st St Jetty 1.33, Croatan 1) | the beach observations; the jetties' cam looks |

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

## The replay (SIMPLE-8d-1b, Section 1)

`tests/surfTruthReplay.test.ts`, the face at the handoff through the one
step, at the factor the app uses there with no field reports:

| row | expect | a1f5da0 | now | |
|---|---|---|---|---|
| Nags Head buoy 44086, 14 Dec noon (re-timed, 8d-1c) | 7–8 | 3.5 (9 AM) | 6.0 | inside, close-low |
| Kitty Hawk 14–15 Dec | 5–7 | 5.5 | 5.5 | inside |
| Bluff Beach 13 Dec 4:39 PM | 5–7 | 4.8 | 4.8 | inside (band 4–6) |
| Sandbridge 13 Dec 9:37 AM | 0–1 | 1.6 | 1.6 | out, one end off |
| Sandbridge 15 Dec 6–9 AM | 4–5 | 4.2 | 4.2 | inside |
| 1st St Jetty 12 Dec 3:08 PM, 13 Dec 9:12 AM | 2–3 | 1.6 | 2.1 | inside |

5 of 6, the batch's line (SIMPLE-8d-1c: Jwilly re-timed the Nags Head row to
noon, the advisory's first hour, and logs it close-low at 6.0; Komar reads
7.7 there). What each row showed:

- **1st St Jetty.** The replay had scored it at the VB region's factor alone.
  The app never does: at the jetty it multiplies the jetty's seed, 1.33
  (Surfline's cams, 14 Nov 3:13 PM: jetty 2–3 while the open beach was 1–2).
  At that factor both hours read 2–3 (2.6, 2.1); they need at least 1.27.
  No new factor was fitted; the check now reads what the app reads.
- **Bluff Beach.** The handoff, 20 km out on the 45° normal, is cell
  9.542 N 82.125 W, NE of Isla Colón, open Caribbean: every point on the line
  from 0 to 50 km is a sea cell. Its sea is 2.1 m at 7 s from 50° (5° off):
  4.8 ft, inside. At Surfline's 9 s the period share would be 0.91, not 0.70;
  the model's cell says 7 s.
- **Nags Head.** The 7 s sea is not dropped as wind sea: from 6 s it is
  swell, and the size step drops no part by its kind. What takes 6.6 ft to
  3.5 is the period (0.70) and the angle (SE, 70° off the pier's 65°, √0.43).
  44086's own split at 9 AM (2.0 m 7.1 s SE wind waves, 0.3 m 10 s NE swell,
  `tests/data/surf-2026-12-replay/44086-2026-12-14.json`) gives 3.7, the
  buoy tile's own number. NWS's 7–8 ft is the advisory for noon to midnight;
  in that window 44086 went from 2.8 m at 8 s to 5.5 m at 9.5 s, and the
  step reads 6.0 at noon (inside 7–8), up to 13.4 at 5 PM. The row sets a
  9 AM reading against the afternoon's forecast; nothing on file says what
  the beach was at 9:24.
- **Sandbridge 13 Dec.** The swell is head-on (75–81°, 2–8° off the 73°
  facing), so no facing or exposure mask can take it down. A Sandbridge
  factor under 0.62 would give 0–1, but takes 15 Dec to 2.6 (out of 4–5);
  15 Dec needs at least 0.95. No one number holds both, so none is set.

## Open (for Jwilly)

- **Nags Head, decided 19 Dec:** re-timed to noon (44086 2.8 m 8 s SE),
  logged close-low at 6.0. Read at 9 AM it could not be met without a
  direction or period share no other row supports.
- **Sandbridge 13 Dec vs 15 Dec.** The pass line lets one row fail; this is
  the one. A factor that depends on the sea (period, angle) would need more
  Sandbridge looks than these two.
- **Using Komar for the headline** would pass more rows on OBX and Bluff but
  re-opens 8 Dec (VB's 5–6 s windswell, buoys 5.6–6.9 ft, beach 1–2): Komar's
  T^0.4 makes short-period sea break nearly as tall as groundswell.
