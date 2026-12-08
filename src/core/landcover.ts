/*
 * WHAT THE PLACE AROUND THE VENUE IS: water, roads, buildings, the coastline
 * (OpenStreetMap, src/lib/place.ts). The shapes alone, and the empty one; the
 * checks against them are src/core/siting.ts, which re-exports all of this.
 * Its own file so the app's shell can hold an empty Landcover without the
 * checks' geometry code in the home's download (Batch SIMPLE-8, H7).
 */
import type { Position } from './geo.ts'

/** A closed way from OSM: the outer ring, then any holes. */
export type Ring = Position[]

export interface RoadLine {
  positions: Position[]
  /** Half the carriageway, in metres. Standing inside this is standing in traffic. */
  halfWidthMeters: number
}

export interface Landcover {
  water: Ring[][]
  roads: RoadLine[]
  /** Buildings and other places people gather, used for the drone path check. */
  structures: Ring[][]
  /**
   * OSM COASTLINE WAYS, which is how the SEA is mapped. Optional, because
   * everything built before this has none.
   *
   * WHY. The ocean is not a water polygon in OpenStreetMap: it is the space to
   * the right of the coastline ways. isInWater looks only at polygons, so the
   * sea was invisible to every water check, and a position placed in the surf
   * read as dry land. See isInSea.
   *
   * THE LINE IS ONLY AS GOOD AS OSM'S. At Atlantic Park the mapped coastline is
   * 41 points over 9 km and sits about 70 m seaward of the surf in the Esri
   * imagery, so the last stretch of beach reads as land either way.
   */
  coastline?: Position[][]
}

export const EMPTY_LANDCOVER: Landcover = { water: [], roads: [], structures: [] }
