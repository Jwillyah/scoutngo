# Thin high cloud toward the sun, from the satellite (an idea, not built)

Status: **parked for after launch** (Jwilly, 22 Dec, batch-simple8d2f.md section 2).
Nothing in this note is in the app. It is written down so the next step is
not lost.

## Why

The 21 Dec sunset (2-2.5, thin high streaks) and the 22 Dec sunrise (2-3)
were scored 1 because no model had the cirrus. The 22 Dec sunset, completely
clear and a 1, had the same forecast. No rule that reads the forecast can
tell the three apart: it is a data miss, not a rule miss.

What the app does instead today (src/core/skyFloor.ts, SIMPLE-8d-2f 2): with
no cloud in any model the call is 1, with the second line "Could be 2 if
thin high cloud shows up · look at the sky", and the record grades it 1-2.

An airport report cannot fill the gap. ASOS's ceilometer sees cloud to about
12,000 ft, so "CLR" says nothing about cirrus, and a clear report never
cancels a model's high cloud.

## The idea

Look for the cirrus the models missed in the GOES frames the app already
loads, and compute the answer in code, the same way the nowcast does
(src/core/goesNowcast.ts). No new host, no new request shape: the tiles are
the GIBS GOES-East Band 13 tiles (src/core/goes.ts GOES_LAYER.infrared)
the nowcast and the map already ask for.

1. Only for the no-cloud 1: the floor's case with `note` set (nothing thin in
   any model, no haze). Every other call stays as it is.
2. Along the sun's line, the nowcast's own samples (SAT_STEP_KM out to the
   first 150 km or so, where cirrus over you or just toward the sun lights),
   each moved upwind by the wind at cloud height as `advect` already does.
3. A sample is "thin cold cloud" when it is COLD_BY_C or more under the
   ground's temperature but warmer than DEEP_BELOW_C: thin cirrus is partly
   see-through and reads warmer than a deck (the -20 to 2 °C on 2 Nov, against
   -55 to -25 °C for the deck that rained on 11 Oct; the figures are in
   measurements/2026-11-02-goes-nowcast.md).
4. Some share of the first stretch thin and cold, none of it deep: the 1
   becomes 2, "could go 2-3", with a why that says the satellite saw it
   ("The satellite sees thin high cloud toward the sun"). Never a 3 from this
   alone: it lifts the floor, it does not light a layer.
5. Only inside the nowcast's window (3 h to 30 min before the event), when
   the frame is fresh enough to stand for the event. Earlier, the note stays.

## What is not known yet, to settle before building

- **Can Band 13 see streaks this thin?** Its pixels are 2 km. Thin, narrow
  cirrus can be sub-pixel and read near the ground's own temperature. The
  classic cirrus tests are a split window (Band 13 minus Band 15) or, by day,
  the 1.37 µm cirrus band (Band 4); whether GIBS serves either as a tile, and
  with a colour table that can be read back to a number, has to be checked
  first. A sunrise read has no daylight bands.
- **Thresholds from evidence, not taste.** The 21 and 22 Dec frames were not
  kept, so they cannot be read now. Keep the frame toward the sun (the
  samples, not the image) for the next few no-cloud forecasts, rate each
  evening, and set the share from those, in a measurements/ file.
- **Contrails.** Persistent trails are thin cold cloud too (src/core/vivid.ts
  already flags ice supersaturation). They light like cirrus, so they may
  count; say which in the why.
- **Night and the sea.** The ground temperature is the 2 m air from the
  forecast; over cold water at sunrise a warm-reading thin layer may sit
  close to it. Check the ground figure before trusting a small difference.

## Rules it must keep

- Code computes it; the model is never asked whether cirrus is there.
- It never says an area is clear: no cirrus seen is "the satellite does not
  see thin high cloud", never "clear sky".
- Nothing new leaves the phone: the same tiles, the same house identity.
- A test in the repo: a fixture frame with thin cold samples lifts the 1 to
  2; one with none, or with deep cloud, does not.
