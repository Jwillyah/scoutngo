/*
 * THE BAKED FACILITY MAP, BOUND TO THE APP.
 *
 * src/core/faaGrid.ts is the pure decoder and knows no data. This is the one
 * place the generated extract is attached to it, so core stays testable
 * against synthetic grids and the 900KB file is imported exactly once.
 *
 * DECODED ONCE, LAZILY. The decode is a single pass that takes a few
 * milliseconds, but it is pointless on a ground-only shoot, so it happens on
 * the first lookup rather than at module load.
 */
import { decodeGrid, lookupCellOnLine, type FacilityCell, type FacilityGrid } from '../core/faaGrid.ts'
import {
  UASFM_CELLS_PER_DEGREE,
  UASFM_EFFECTIVE,
  UASFM_GRID,
  UASFM_PROFILES,
} from '../data/uasfm.ts'

let grid: FacilityGrid | null = null

export function facilityGrid(): FacilityGrid {
  grid ??= decodeGrid(UASFM_GRID, UASFM_PROFILES, UASFM_CELLS_PER_DEGREE)
  return grid
}

/**
 * How near a grid line counts as on it: the class extract's own stated edge slop (src/lib/airspace.ts
 * boundaryMetres, AIRSPACE_SIMPLIFY_DEGREES 0.00025 x 111,320 m). Written out, not imported: the
 * extract is 1.3 MB and loads lazily; tests/gridLine.test.ts holds the two equal.
 */
export const GRID_LINE_M = 0.00025 * 111_320

/**
 * The cell at a coordinate, or null when the extract has none there. On a
 * line between cells of different ceilings, the LOWER one (D1.5,
 * src/core/faaGrid.ts lookupCellOnLine), so every reader of the point's
 * ceiling (the Drone page, its Airspace sheet, the home tile) uses the same.
 */
export function facilityCellAt(lat: number, lon: number): FacilityCell | null {
  return lookupCellOnLine(facilityGrid(), lat, lon, GRID_LINE_M).cell
}

/** The ceilings a grid line divides at a coordinate, low to high, or null when the point is not on one. */
export function facilityGridLine(lat: number, lon: number): readonly number[] | null {
  return lookupCellOnLine(facilityGrid(), lat, lon, GRID_LINE_M).line
}

/** The chart cycle this extract came from, as the FAA published it. */
export const facilityEffective = UASFM_EFFECTIVE
