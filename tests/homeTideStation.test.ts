import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { TideStation } from '../src/core/tide.ts'
import { HOME_TIDE_STATION_MAX, homeTideStation, tideStationOrder } from '../src/core/tideWater.ts'

/*
 * THE HOME TIDE TILE NAMES ITS STATION (SIMPLE-8d-2c, 3; truth log 21 Dec). Near Norfolk the tile said
 * "High 7:40p", 2 h 36 min after Surfline's ocean high at North End, and did not say from where. NOAA's
 * predictions for Buchanan Creek entrance (8638854) that day are the tile's three times to the minute
 * (measurements/2026-12-22-tide-norfolk.md): a creek off Lynnhaven Bay, not the ocean. The tile now says the
 * station, short in its head row, whole in its spoken words.
 */
const st = (id: string, name: string, lat: number, lon: number, referenceId?: string): TideStation => ({ id, name, at: { lat, lon }, state: 'VA', ...(referenceId === undefined ? {} : { referenceId }) })
/* NOAA's list near Lynnhaven, as stations.json gave it on 22 Dec (ids, names, places, references). */
const NEAR = [
  st('8638863', 'CHESAPEAKE BAY BRIDGE TUNNEL', 36.9667, -76.1133),
  st('8638854', 'Buchanan Creek entrance', 36.8617, -76.115, '8638863'),
  st('8638867', 'Bayville', 36.89, -76.11, '8638863'),
  st('8638888', 'Lynnhaven Inlet, Virginia Pilots Dock', 36.9067, -76.09, '8638863'),
  st('8638610', 'HAMPTON ROADS (Sewells Point)', 36.9467, -76.33),
  st('8639168', 'Virginia Beach', 36.8433, -75.9717, '8651370'),
]

describe('the Home Tide tile names its station', () => {
  it('short in the head row, whole in its words', () => {
    expect(homeTideStation(NEAR[1])).toEqual({ short: 'Buchanan Creek', full: 'Buchanan Creek entrance' })
    expect(homeTideStation(NEAR[0])).toEqual({ short: 'Bay Bridge', full: 'Chesapeake Bay Bridge Tunnel' })
    expect(homeTideStation(NEAR[4])).toEqual({ short: 'Sewells Point', full: 'Sewells Point' })
    expect(homeTideStation(NEAR[5])).toEqual({ short: 'Virginia Beach', full: 'Virginia Beach' })
    expect(homeTideStation(NEAR[3])).toEqual({ short: 'Lynnhaven', full: 'Lynnhaven Inlet, Virginia Pilots Dock' })
    for (const s of NEAR) expect(homeTideStation(s).short.length, s.name).toBeLessThanOrEqual(HOME_TIDE_STATION_MAX)
  })

  it('a pin by Buchanan Creek reads Buchanan Creek: the station the 21 Dec tile was from', () => {
    expect(tideStationOrder({ lat: 36.8617, lon: -76.115 }, NEAR, 3)[0].station.id).toBe('8638854')
  })

  it('the tile draws it: the station row in the head, its whole name in the spoken words', () => {
    const src = readFileSync('src/components/TileHome.tsx', 'utf8')
    expect(src).toMatch(/station: tideHere\.status === 'ok' && !modelTide \? homeTideStation\(tideHere\.station\) : null/)
    expect(src).toMatch(/className="htile__station" data-tide-station=\{station\.full\}/)
    expect(src).toMatch(/\[label, station === null \? null : station\.full,/)
  })
})
