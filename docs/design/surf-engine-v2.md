# ScoutNGo Surf Engine v2: every coastline, computed (design, 13 Dec)

Status: design. **Not in the launch scope**, except the pieces marked "8d-1". Feature freeze still holds.

## The idea in one line
Surfline keeps a curated list of about 9,000 named spots and runs its own model on them. We don't make a list: **a spot is whatever point on the coast you drop a pin on**, and physics turns the open-ocean forecast into a beach forecast for that point. That fits ScoutNGo's whole reason to exist: planning shoots at places you've never stood.

## What the Bluff Beach test showed (13 Dec 4:39 PM)
| | Ours | Surfline |
|---|---|---|
| Size | 2–3 ft, Poor–fair | 5–7 ft |
| Swell | NE 7 s | NE 9 s |
| Tide | "None here" | 1.1 ft, low in 7 h 15 m |
| Buoy | "No NDBC buoy within 150 km" | (none shown) |

- **We do have the data.** The open-ocean wave models we read (through Open-Meteo Marine) cover the whole planet. So the gap is not missing data.
- **We lose it on the way to the beach.** Kitty Hawk on 12 Dec showed the same ratio (ours 2–3 vs 5–7). The guess is one step that shrinks every spot by about 2–2.5×, or a bad choice of model grid cell (for Bluff, a cell inside the Bocas islands instead of the open Caribbean). 8d-0 section 4 now dumps Bluff to find out.
- **A physics sanity check.** The Komar–Gaughan breaker formula is Hb = 0.39 · g^(1/5) · (T · H0²)^(2/5). With 1.5 m offshore at 9 s, it gives about 2.0 m ≈ 6.7 ft breaking. That's right where Surfline sits. So textbook physics, done carefully, already lands near the right answer.
- **Only tides and buoys are US-only.** NOAA CO-OPS tides and most NDBC buoys are US. Everything else we use is global.

## The engine: six stages, all computed in code

```
 OCEAN IN ──► SPOT CARD ──► TRANSFORM ──► LOCAL ──► CALIBRATE ──► HONEST OUT
 models,      shore facing,  per swell:    wind vs   per region,  range +
 per swell    shadow, shelf, shadow →      shore,    from public  confidence,
 partition    handoff cell   refract →     tide,     truth only   source named
                             break         quality
```

### A · Ocean in (per model, per swell)
- Read every model we have: MFWAM, ECMWF WAM, GFS-Wave, DWD. For each one, read the wind sea plus swell 1 / 2 / 3, each with height, period and direction. Open-Meteo only has a secondary swell for some models, and a tertiary swell only for GFS-Wave.
- **Never blend models before the beach step.** Run each model through stages B to D on its own, then combine the beach answers. How far apart they land is the confidence ("models disagree"). Taking a median of the offshore numbers first is how a 12 s swell that only one model sees gets thrown away.

### B · Spot card (computed once for every coastline point, offline)
- **Shore normal:** the direction the beach faces, from the coastline shape (OpenStreetMap coastline or GSHHG).
- **Exposure mask:** cast a ray every 5° out to sea, about 500 km. A ray that hits land or an island marks that direction as blocked, fully or partly. This is the real version of our "facing window", and it works anywhere: Bocas islands, the Outer Banks, Bali.
- **Shelf and slope:** from GEBCO bathymetry (a global free grid at 15 arc-seconds).
- **Handoff cell:** the model cell where the deep-water forecast gets handed to the beach step. It must be open water deeper than half a wavelength and have a clear line to the spot. Never just the nearest cell, which is often inside a bay or half on land.
- **Size:** a few hundred bytes per spot. About 1 km spacing along surf-exposed coast, stored as static tiles.

### C · Transform (for each swell, to the beach)
1. **Exposure:** blocked directions are removed. Directional spread (about cos²) lets some energy leak around the edges.
2. **Refraction:** Snell's law over the spot's contour direction. Kr = √(cos θ0 / cos θb).
3. **Breaking height:** Komar–Gaughan (above), using the refracted deep-water height. The shelf slope adjusts it (steep reef vs. a long flat shelf).
4. **Sum the swells by energy** (square root of the sum of squares) for the total size. The top line names the dominant swell.
5. **Face-height range:** low end ≈ Hb; high end ≈ 1.3 × Hb for set waves.
- **All of this is code. No model guesses at it.** Same rule as the sun.

### D · Local
- **Wind vs the shore normal:** glassy, offshore, cross or onshore, plus chop.
- **Tide:** see below.
- **Quality:** from period, wind, size against the shelf, and tide.

### E · Calibrate (truth, public only)
- **Offshore stage:** score each model every night against every buoy we can reach (NDBC, CDIP, Copernicus Marine in-situ, IOOS) and satellite altimeter tracks (Sentinel-3/6, which measure wave height all over the world). This gives per-region model weights, published as a small file in the repo.
- **Beach stage:** our truth log, using cams and your own eyes. A small per-region correction (for example, "Caribbean trade swell reads 10% low"), shipped as public constants.
- **Surfline is a human eye-check only.** Never scraped, never training data.
- **Later, on the phone only:** "That was bigger than you said" saves a per-spot correction on your phone. It never leaves the phone.

### F · Honest out
- **A range, not a single number.** The confidence comes from how far apart the models land.
- **Every number names its source,** plus "Uncalibrated region · less sure" where we have no truth yet.

## Tides worldwide
- **EOT20** (DGFI-TUM): 17 tide constituents on a global 1/8° grid, open under CC BY 4.0. A nightly job cuts it into coastline tiles, and the phone computes the tide curve itself with the standard harmonic math.
- **Keep NOAA where it exists.** Its stations are better in bays and sounds.
- **Cheap fallback, now:** Open-Meteo's `sea_level_height_msl` already includes tides. Its docs say it's not for navigation, so label it "model tide · approx". This fixes "None here" in 8d-1.

## Privacy upgrade that comes free with this
- **Today:** the phone sends the exact pin coordinates to Open-Meteo for every forecast.
- **v2:** a scheduled job pulls the model grids per ocean region and publishes static tiles: the offshore grid plus the spot cards. The phone downloads the tile its pin falls in and runs stages C to F itself. No third party ever sees where you're looking.
- **Public data, private questions.** It matches our rules: no user data stored, the job only handles public weather data.
- **Sources for bulk grids:** NOAA GFS-Wave is public domain. Before we redistribute anything from ECMWF open data or Open-Meteo, check their terms. Open-Meteo's free tier is non-commercial.

## Order
1. **8d-0 (now, read-only):** Bluff is added to the section 4 dump. Find the step that shrinks everything.
2. **8d-1 (Tue):**
   - Komar-based breaking with per-swell energy sum.
   - The handoff-cell fix (open water facing the spot).
   - Run each model through the beach step before combining.
   - Open-Meteo tide fallback.
   - Test on Kitty Hawk Mon–Wed, Sandbridge, 1st St and Bluff.
3. **After launch:**
   - Global spot cards (exposure rays plus GEBCO).
   - EOT20 tides.
   - Region tiles (the privacy upgrade).
   - The nightly calibration job.
   - Publish the scores on the Our record page.
