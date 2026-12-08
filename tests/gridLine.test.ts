import { describe, expect, it } from 'vitest'
import { lookupCell, lookupCellOnLine, type FacilityGrid } from '../src/core/faaGrid.ts'
import { airspaceRead } from '../src/core/droneAirRead.ts'
import { markerHeadline } from '../src/core/faaLive.ts'
import { airspaceAtPoint } from '../src/lib/airspaceAtPoint.ts'
import { facilityCellAt, facilityGrid, facilityGridLine, GRID_LINE_M } from '../src/lib/uasfm.ts'
import { AIRSPACE_SIMPLIFY_DEGREES } from '../src/data/airspace.ts'

/*
 * D1.5, ON A GRID LINE (SIMPLE-5 addendum, D1 item 5; done in SIMPLE-7,
 * Section 0.4). 5 Dec, 8:43 PM: the location dot sat on the line between the
 * 200 and the 300 ft cells. The answer is the LOWER ceiling, said so:
 * "on a grid line · using the lower 200 ft".
 *
 * The line is a real one in the baked facility map, east of Norfolk Intl:
 * at 36.8292 N the cell west of -76.175 is KORF 200 ft, the cell east 300 ft.
 */
const N = facilityGrid().cellsPerDegree
const LINE_LON = -76.175
const LAT = 36.829166666666666
const metresLon = (m: number) => m / (111_320 * Math.cos((LAT * Math.PI) / 180))

describe('D1.5: on a grid line, the lower ceiling, said so', () => {
  it('the baked map has the line: 200 ft west of it, 300 ft east', () => {
    expect(N).toBe(120)
    expect(lookupCell(facilityGrid(), LAT, LINE_LON - 0.5 / N)?.ceilingFeet).toBe(200)
    expect(lookupCell(facilityGrid(), LAT, LINE_LON + 0.5 / N)?.ceilingFeet).toBe(300)
  })

  it('a dot on the line, either side of it by a few metres: 200, never 300', () => {
    for (const m of [-20, -5, 0, 5, 20]) {
      const lon = LINE_LON + metresLon(m)
      expect(facilityCellAt(LAT, lon)?.ceilingFeet).toBe(200)
      expect(facilityGridLine(LAT, lon)).toEqual([200, 300])
    }
    /* The floor alone, 5 m east of the line, read the 300 ft cell: the bug this closes. */
    expect(lookupCell(facilityGrid(), LAT, LINE_LON + metresLon(5))?.ceilingFeet).toBe(300)
  })

  it('off the line by more than GRID_LINE_M: each cell its own, nothing said', () => {
    expect(GRID_LINE_M).toBeCloseTo(AIRSPACE_SIMPLIFY_DEGREES * 111_320, 6)
    expect(facilityCellAt(LAT, LINE_LON + metresLon(60))?.ceilingFeet).toBe(300)
    expect(facilityGridLine(LAT, LINE_LON + metresLon(60))).toBeNull()
    expect(facilityCellAt(LAT, LINE_LON - metresLon(60))?.ceilingFeet).toBe(200)
    expect(facilityGridLine(LAT, LINE_LON - metresLon(60))).toBeNull()
  })

  it('the Drone page headline: "Class … · on a grid line · using the lower 200 ft"', async () => {
    const at = { lat: LAT, lon: LINE_LON + metresLon(5) }
    const here = await airspaceAtPoint(at, 400)
    expect(here.gridCeilingFeet).toBe(200)
    const r = airspaceRead(here, facilityCellAt(at.lat, at.lon))
    expect(r.ceilingFt).toBe(200)
    expect(r.headline).toMatch(/ · on a grid line · using the lower 200 ft$/)
    expect(r.headline).not.toMatch(/300|clear|safe/i)
    const off = await airspaceAtPoint({ lat: LAT, lon: LINE_LON + metresLon(60) }, 400)
    expect(airspaceRead(off, facilityCellAt(LAT, LINE_LON + metresLon(60))).headline).toMatch(/ · max 300 ft here$/)
  })

  it('the words, alone', () => {
    expect(markerHeadline(['D'], 200, true)).toBe('Class D · on a grid line · using the lower 200 ft')
    expect(markerHeadline([], 200, true)).toBe('Facility map · on a grid line · using the lower 200 ft')
    expect(markerHeadline(['D'], 200)).toBe('Class D · max 200 ft here')
    expect(markerHeadline(['D'], null, true)).toBe('Class D · no grid square here')
  })

  it('synthetic: a corner of four cells takes the lowest; a neighbour with no cell is not a ceiling', () => {
    /* Two rows of two cells at 1 cell per degree: row 0 = 400 | 100, row 1 = 300 | 200 (in 50 ft units, base 36). */
    const grid: FacilityGrid = {
      cellsPerDegree: 1,
      profiles: ['8', '2', '6', '4'],
      rows: new Map([
        [0, { starts: Int32Array.from([0, 1]), lens: Int32Array.from([1, 1]), profiles: Int32Array.from([0, 1]) }],
        [1, { starts: Int32Array.from([0, 1]), lens: Int32Array.from([1, 1]), profiles: Int32Array.from([2, 3]) }],
      ]),
    }
    expect(lookupCellOnLine(grid, 1, 1, 30)).toEqual({ cell: expect.objectContaining({ ceilingFeet: 100 }), line: [100, 200, 300, 400] })
    expect(lookupCellOnLine(grid, 0.5, 0.5, 30)).toEqual({ cell: expect.objectContaining({ ceilingFeet: 400 }), line: null })
    /* At the grid's east edge (lon 2) the neighbour has no cell: the point's own stands. */
    expect(lookupCellOnLine(grid, 0.5, 1.99999, 30)).toEqual({ cell: expect.objectContaining({ ceilingFeet: 100 }), line: null })
  })
})
