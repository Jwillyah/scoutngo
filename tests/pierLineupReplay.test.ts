import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { bearingBetween, destinationPoint, distanceMeters, type LatLon } from '../src/core/geo.ts'
import { DEFAULT_FILTER, FT, findLineups, standFor, type LineupRow } from '../src/core/pierLineup.ts'
import { groundTests, spotPier, type GroundTests, type Pier } from '../src/core/planGround.ts'
import { zonedTimeToUtc } from '../src/core/timezone.ts'
import { PIER, vbGround } from './planGroundFixture.ts'

/*
 * PLAN A SHOOT v2, 5 (plan2-56): THE LINE-UP REPLAY, VB PIER END.
 *
 * The earlier table (batch-plan-shoot-v2, PROOF) said where to stand for the
 * full moonrise behind the pier end: 23 Dec ~860 ft S, 21 Jan ~760 ft S,
 * 20 Feb ~280 ft S, 21 Mar at the pier base, 19 Apr ~330 ft N. It was worked
 * from a 1,300 ft guess for the pier.
 *
 * WHAT THE TABLE WAS. Fed through this code with its own inputs (the pier
 * end 1,300 ft out, square to a straight beach, the pier pointing due east)
 * the table comes back within 15% on every row: the table is
 * 1,300 ft x tan(90 - moonrise bearing). So the code and the table agree;
 * the difference below is the inputs.
 *
 * WHAT THE MAP SAYS. The pier on the map's own tiles (the gate's
 * recorded OpenFreeMap tiles, OSM man_made=pier, read as the plan reads it:
 * tests/planGroundFixture.ts, src/core/planGround.ts spotPier) is 263.4 m
 * (864 ft) end to end and points 81.7 degrees, not 90
 * (measurements/2026-12-27-vb-pier.md); the beach is reached 534 ft back
 * from its end. Standing on the beach there the line-ups are a third of the
 * table's distances, and the pier's true bearing moves them north: 20 Feb
 * is at the base, not 280 ft south. Checked within 15% against the plain
 * trigonometry of the real pier: (distance from the end to the beach, along
 * the pier) x tan(pier bearing - moonrise bearing).
 */
const TZ = 'America/New_York'
const FROM = zonedTimeToUtc('2026-12-20', '00:00', TZ)!
const TABLE: { date: string; ft: number; side: 'south' | 'north' | 'base' }[] = [
  { date: '2026-12-23', ft: 860, side: 'south' },
  { date: '2027-01-21', ft: 760, side: 'south' },
  { date: '2027-02-20', ft: 280, side: 'south' },
  { date: '2027-03-21', ft: 0, side: 'base' },
  { date: '2027-04-19', ft: 330, side: 'north' },
]
const within = (got: number, want: number, share: number) => Math.abs(got - want) <= share * want
const signed = (r: LineupRow) => (r.stand.side === 'north' ? -r.stand.offsetFt : r.stand.offsetFt)

describe('the table, through this code, with the table’s own inputs', () => {
  it('a pier end 1,300 ft out from a straight north-south beach, due east: every row within 15%', () => {
    const base: LatLon = { lat: 36.8434, lon: -75.9727 }
    const end = destinationPoint(base, 90, 1300 * FT)
    const pier: Pier = { base, end, lengthM: 1300 * FT }
    /* The sea east of the base's meridian, sand everywhere else, nothing built. */
    const ground: GroundTests = { sea: (p) => p.lon > base.lon + 1e-6, sand: (p) => p.lon <= base.lon + 1e-6, building: () => false, hasSand: true }
    const { rows } = findLineups({ target: end, pier, timeZone: TZ, body: 'moon', event: 'rise', from: FROM, filter: DEFAULT_FILTER, ground })
    const out: string[] = []
    for (const t of TABLE) {
      const r = rows.find((x) => x.date === t.date)
      expect(r, t.date).toBeDefined()
      if (r === undefined) continue
      out.push(`${t.date} ${r.azimuth.toFixed(1)}° ${r.stand.words} (table ${t.side === 'base' ? 'pier base' : `${t.ft} ft ${t.side}`})`)
      if (t.side === 'base') expect(r.stand.side, t.date).toBeNull()
      else {
        expect(r.stand.side, t.date).toBe(t.side)
        expect(within(r.stand.offsetFt, t.ft, 0.15), `${t.date}: ${r.stand.offsetFt.toFixed(0)} vs ${t.ft}`).toBe(true)
      }
    }
    console.log(`the table's inputs:\n  ${out.join('\n  ')}`)
  })
})

describe('the real pier, on the recorded map tiles', () => {
  const ground = vbGround()
  const t = groundTests(ground)
  const pier = spotPier(PIER, ground, t.sea, 100) as Pier
  const axis = bearingBetween(pier.base, pier.end)

  it('the pier is the map’s: 263.4 m (864 ft) end to end, pointing 81.7°, the end out to sea, the base ashore', () => {
    const doc = readFileSync('measurements/2026-12-27-vb-pier.md', 'utf8')
    expect(doc).toContain('263.4 m, 864 ft')
    expect(doc).toContain('bearing 81.7 degrees')
    expect(pier).not.toBeNull()
    expect(pier.lengthM.toFixed(1)).toBe('263.4')
    expect(Math.round(pier.lengthM / FT)).toBe(864)
    expect(axis.toFixed(1)).toBe('81.7')
    expect(t.sea(pier.end)).toBe(true)
    expect(t.sea(pier.base)).toBe(false)
  })

  it('each table date, against the real pier’s trigonometry within 15%; on the sand, never in the water or a building', () => {
    const { rows, noStand } = findLineups({ target: pier.end, pier, timeZone: TZ, body: 'moon', event: 'rise', from: FROM, filter: DEFAULT_FILTER, ground: t })
    expect(noStand).toBe(0)
    /* How far back from the end the beach is, along the pier: one walk back down the pier itself. */
    const down = standFor(pier.end, axis, t, pier)
    expect(down.kind).toBe('beach')
    const toBeachFt = down.kind === 'beach' ? down.fromTargetM / FT : NaN
    const lines = [`real pier: ${pier.lengthM.toFixed(1)} m = ${Math.round(pier.lengthM / FT)} ft, bearing ${axis.toFixed(1)}°, beach ${toBeachFt.toFixed(0)} ft back from the end`]
    for (const d of TABLE) {
      const r = rows.find((x) => x.date === d.date)
      expect(r, d.date).toBeDefined()
      if (r === undefined) continue
      expect(t.sea(r.stand.at), d.date).toBe(false)
      expect(t.building(r.stand.at), d.date).toBe(false)
      expect(t.sand(r.stand.at), d.date).toBe(true)
      const trig = toBeachFt * Math.tan(((axis - r.azimuth) * Math.PI) / 180)
      const got = signed(r)
      lines.push(`${d.date} ${r.at.toISOString().slice(11, 16)}Z ${r.azimuth.toFixed(1)}° ${((r.lit ?? 0) * 100).toFixed(1)}% ${r.fromSunMin} min: ${r.stand.words} (offset ${got.toFixed(0)} ft, trig ${trig.toFixed(0)} ft, ${(distanceMeters(pier.end, r.stand.at) / FT).toFixed(0)} ft from the end); table ${d.side === 'base' ? 'pier base' : `${d.ft} ft ${d.side}`}`)
      if (r.stand.side === null) expect(Math.abs(trig), d.date).toBeLessThan(100 * 1.15)
      else expect(within(Math.abs(got), Math.abs(trig), 0.15), `${d.date}: ${got.toFixed(0)} vs ${trig.toFixed(0)}`).toBe(true)
    }
    console.log(lines.join('\n  '))
    /* What the real pier says, which is not the table: south in winter, the base in Feb and Mar, north by Apr. */
    const side = (d: string) => rows.find((x) => x.date === d)?.stand.side
    expect(side('2026-12-23')).toBe('south')
    expect(side('2027-01-21')).toBe('south')
    expect(side('2027-02-20')).toBeNull()
    expect(side('2027-03-21')).toBeNull()
    expect(side('2027-04-19')).toBe('north')
  })
})
