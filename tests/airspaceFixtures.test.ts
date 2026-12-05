import { describe, expect, it } from 'vitest'
import { airspaceBlocker, airspaceRead } from '../src/core/droneAirRead.ts'
import { AIRSPACE_FIXTURES } from '../src/core/airspaceFixtures.ts'
import { atSurface } from '../src/core/airspaceLookup.ts'
import { airspaceAt, decodeShape } from '../src/core/airspaceLookup.ts'
import { earliestStart, laancPath } from '../src/core/laanc.ts'
import { AIRSPACE_COORD_PRECISION, AIRSPACE_SHAPES } from '../src/data/airspace.ts'
import { facilityCellAt } from '../src/lib/uasfm.ts'

/*
 * BATCH SIMPLE-5, SECTION 3: THE DRONE TILE'S AIRSPACE AT THREE PLACES, FROM
 * THE BAKED DATA. The Coach House in Norfolk said Class C: the shelves of
 * Norfolk Intl's Class C (floors 1,200 and 2,000 ft MSL) were in the extract
 * with no floor and were read as surface airspace. The surface class there is
 * Norfolk NAS's Class D, on a 0 ft grid, and Aloft offers Further
 * Coordination at 72 hours. The expectations are the FAA's own answers on 5
 * Dec 2026 (src/core/airspaceFixtures.ts; scripts/live-airspace.mjs checks
 * them live).
 */
const shapes = AIRSPACE_SHAPES.map((s) => decodeShape(s, AIRSPACE_COORD_PRECISION))
const at = (name: string) => {
  const f = AIRSPACE_FIXTURES.find((x) => x.name.startsWith(name))
  if (f === undefined) throw new Error(`no fixture ${name}`)
  return f
}
const classesAt = (lat: number, lon: number) => [...new Set(airspaceAt(shapes, { lat, lon }).map((s) => s.cls))].sort().join('')
const readAt = (lat: number, lon: number) => {
  const hits = airspaceAt(shapes, { lat, lon })
  return airspaceRead({ classes: hits.map((h) => h.cls), gridCeilingFeet: facilityCellAt(lat, lon)?.ceilingFeet ?? null, specialUse: [], parks: [], refuges: [], droneFeet: 400 }, facilityCellAt(lat, lon))
}

describe('the baked extract carries every shape’s floor', () => {
  it('every shape has a numeric floor and a datum, so a shelf cannot pass for the surface', () => {
    expect(AIRSPACE_SHAPES.length).toBeGreaterThan(2000)
    const missing = AIRSPACE_SHAPES.filter((s) => typeof s.lower !== 'number' || typeof s.lowerCode !== 'string' || s.lowerCode === '')
    expect(missing.map((s) => s.name).slice(0, 5)).toEqual([])
    /* Shelves are in the extract (the map draws them) and are not at the surface. */
    const shelves = shapes.filter((s) => !atSurface(s))
    expect(shelves.length).toBeGreaterThan(500)
    expect(shelves.every((s) => s.lower !== 0 || s.lowerCode !== 'SFC')).toBe(true)
  })
})

describe('each fixture, as the FAA said it', () => {
  it.each(AIRSPACE_FIXTURES.map((f) => [f.name, f] as const))('%s', (_name, f) => {
    expect(classesAt(f.lat, f.lon)).toBe(f.expect.surfaceClasses)
    expect(facilityCellAt(f.lat, f.lon)?.ceilingFeet ?? null).toBe(f.expect.gridFeet)
  })
})

describe('the Coach House, Norfolk', () => {
  const f = at('Coach House')
  it('is Norfolk NAS Class D, not Norfolk Intl Class C', () => {
    const hits = airspaceAt(shapes, f)
    expect(hits.map((h) => h.name)).toEqual(['NORFOLK NAS CLASS D'])
    /* The shelves are still over it, as shelves. */
    const over = shapes.filter((s) => !atSurface(s) && s.name.startsWith('NORFOLK INTERNATIONAL') && s.bbox[0] <= f.lon && s.bbox[2] >= f.lon && s.bbox[1] <= f.lat && s.bbox[3] >= f.lat)
    expect(over.map((s) => s.lower).sort()).toEqual([1200, 2000])
    expect(readAt(f.lat, f.lon).cls).toBe('D')
  })
  it('a 0 ft grid at KNGU, no auto approval, Further Coordination, earliest now + 72 h', () => {
    const read = readAt(f.lat, f.lon)
    expect(read.ceilingFt).toBe(0)
    expect(read.icao).toBe('KNGU')
    expect(read.path.route).toBe('further-coordination')
    const now = new Date('2026-12-05T17:00:00Z')
    expect(earliestStart(read.path.route, now)?.toISOString()).toBe('2026-12-08T17:00:00.000Z')
  })
  it('the tile leads with "Needs FAA approval · 0 ft zone"', () => {
    const b = airspaceBlocker(readAt(f.lat, f.lon))
    expect(b === null ? null : `${b.value} · ${b.why}`).toBe('Needs FAA approval · 0 ft zone')
  })
})

describe('the Virginia Beach oceanfront and Sandbridge', () => {
  it('the oceanfront: Oceana Class D, a 250 ft grid, LAANC auto-approval up to it, no blocker on the tile', () => {
    const f = at('Virginia Beach')
    const read = readAt(f.lat, f.lon)
    expect(read.cls).toBe('D')
    expect(read.ceilingFt).toBe(250)
    expect(laancPath(facilityCellAt(f.lat, f.lon), 200).route).toBe('auto-approval')
    expect(airspaceBlocker(read)).toBeNull()
  })
  it('Sandbridge: no surface class and no grid square; no blocker, and nothing says it is clear', () => {
    const f = at('Sandbridge')
    const read = readAt(f.lat, f.lon)
    expect(read.controlled).toBe(false)
    expect(airspaceBlocker(read)).toBeNull()
    expect(read.headline).not.toMatch(/\b(safe|clear|legal)\b/i)
  })
})
