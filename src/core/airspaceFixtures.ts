/*
 * THE AIRSPACE FIXTURE POINTS (Batch SIMPLE-5, Section 3), one list for the
 * unit tests (tests/airspaceFixtures.test.ts) and the live smoke check
 * (scripts/live-airspace.mjs), so the two cannot be about different places.
 *
 * `expect` is what the FAA's own services said at the point on 5 Dec 2026
 * (Class_Airspace with floor 0 SFC, and FAA_UAS_FacilityMap_Data), printed by
 * scripts/live-airspace.mjs. The live check fails when the FAA stops saying
 * it, so a new chart cycle that moves a boundary is seen, not assumed.
 */
export interface AirspaceFixture {
  name: string
  lat: number
  lon: number
  /** Where the coordinate came from. */
  source: string
  expect: {
    /** Surface classes, sorted and joined: 'D', 'DE', '' for none. */
    surfaceClasses: string
    /** The facility map's ceiling, feet; null where the grid has no square. */
    gridFeet: number | null
  }
}

export const AIRSPACE_FIXTURES: readonly AirspaceFixture[] = [
  {
    name: 'Coach House, Norfolk',
    lat: 36.8894003,
    lon: -76.2952385,
    source: 'Coach House Bar & Grill, 5103 Colley Ave, Norfolk VA 23508 (visitnorfolk.com), geocoded by the US Census geocoder on 5 Dec 2026',
    expect: { surfaceClasses: 'D', gridFeet: 0 },
  },
  {
    name: 'Virginia Beach oceanfront',
    lat: 36.8529,
    lon: -75.9773,
    source: 'the boardwalk at 24th Street, read off the map. Not the brief’s 36.85, -75.98: that sits exactly on a facility-map cell edge (36.85 × 120 = 4422), where the app takes the cell north (250 ft) and the FAA’s service the cell south (400 ft)',
    expect: { surfaceClasses: 'DE', gridFeet: 250 },
  },
  {
    name: 'Sandbridge',
    lat: 36.726,
    lon: -75.94,
    source: 'Sandbridge Beach, the point src/core/airspaceLookup.test.ts already holds',
    expect: { surfaceClasses: '', gridFeet: null },
  },
]
