# Batch TIDES-1 · worldwide tides from EOT20, computed on the phone (21 Dec)

Pilot: US East Coast plus the Caribbean first, then global if it passes. **Max 2 agents, hard stop at 3 h.**

## Rules
- Same as 8d-1. The model proposes, code computes.
- **Nothing about the user leaves the phone.** The phone downloads a region tile, and the tide is computed on the phone.
- **License:** EOT20 (DGFI-TUM) is CC BY 4.0. Credit it on the Sources page and in How we got this.
- **NOAA stays first** wherever a NOAA station is within 50 km (better in bays and inlets). EOT20 is the fallback, labeled "model tide".

## 1 · Build the tide tiles (offline script, run once)
- Download EOT20 from SEANOE: the ocean-tide atlas, 17 constituents, 1/8°.
- Keep only ocean cells within ~50 km of a coast. Write 5° × 5° tiles: per cell, the amplitude and phase of each constituent, in a compact JSON or binary format. Aim for ≤ 200 KB per tile.
- Script: `scripts/tides/build-eot20-tiles.mjs` (or Python). Output to `public/tides/`.
- **Pilot area:** 25–45°N, 85–65°W, plus the Caribbean (5–25°N, 90–60°W).

## 2 · Predict on the phone
- A harmonic sum with nodal corrections (f, u) and astronomical arguments (V0+u), using a standard method (Schureman). Port the arguments and nodal code from pyTMD (open source, check its license and credit it).
- Pick the nearest ocean cell to the spot (not on land, not inside a lagoon), the same rule as the surf handoff cell.
- Output: highs and lows, plus a curve, cached on the phone.
- **Label:** "Model tide · EOT20 · ±15 min". Never show it as a station.

## 3 · Validate (the gate)
- Compare against NOAA's predictions for 14 days at these stations, at least:
  - Sewells Point
  - CBBT
  - Duck
  - Hatteras / Oregon Inlet
  - Wrightsville Beach
  - Lake Worth / Palm Beach
  - San Juan
- **Pass, open coast:** high/low times within 20 min and heights within 0.15 m on 90% of turns.
- **Report each station.** Bays and inlets (Sewells Point) are allowed to fail. When a station fails, its area keeps NOAA only.
- Write the results to `measurements/2026-12-tides-eot20.md`.

## 4 · Wire it in
- Order: NOAA station within 50 km → EOT20 model tide → "No tide station nearby".
- The Tide tile, Tide page, plan chip, surf and fishing screens all use one tide selector.
- Bluff Beach (Panama) shows a model tide.
- If global tiles are cheap once the pilot passes, build them in the same run. Otherwise list them as next.

## Phone checklist
- Bluff Beach: the Tide tile shows "Model tide · EOT20" with a curve.
- Sandbridge: still NOAA, with the station named.
- Airplane mode after a first visit: the tide still shows.
