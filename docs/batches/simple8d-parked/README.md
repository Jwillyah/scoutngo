# SIMPLE-8d · parked for after launch

## Sky: radius ranking (8d-1 section 3, bullet 6)

Decided 20 Dec: parked until after launch.

**What it means (Jwilly, 19 Dec):** every radius chip ranks the same way, and
a pink patch shows only where a named spot scores higher.

**What the code does (found in 8d-1c, at 4655f4c):**
- `gridSpacing` in `src/core/bestSky.ts` is 0.05° for the 5 and 15 mi chips,
  0.1° for 30 mi and 0.2° for 60 mi.
- `rankSpots` scores each spot from its nearest grid point (`scoreAt`). So
  the same spot is read from a different cloud point on each chip, up to
  about 14 km away on the 60 mi chip, and the order can flip between chips.
- The pink-patch half is already in the code: `colorMapWash` (8d-1 3.1),
  tested in `src/components/colorTonightAgree.test.tsx`.

**The fix, when it is picked up:** score every named spot from the 0.05°
point next to it on every chip. That is a new query shape: it needs a
fixture in `scripts/gate/fixtures.mjs` and changes the request budget, so
count the requests per chip before and after. Test: the same spots in the
same order on every chip that holds them.
