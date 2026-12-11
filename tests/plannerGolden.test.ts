import { appendFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { classificationOf, classifyLighting, evaluateWindow } from '../src/core/lighting.ts'
import type { Aim } from '../src/core/shotType.ts'
import { getSunArc, getSunPosition } from '../src/core/sun.ts'
import { sunBand } from '../src/core/sunBand.ts'
import { subjectShadow } from '../src/core/shadowMap.ts'
import { computeFOV, frameWidthMeters, SENSORS } from '../src/core/fov.ts'
import { limitLine, limitRole } from '../src/core/droneNow.ts'
import { heightGrid } from '../src/core/droneHeight.ts'
import { CATALOG_DRONES } from '../src/core/kitCatalog.ts'
import { AIR3S } from '../src/core/flight.ts'
import { timeBarModel } from '../src/core/timeBar.ts'
import { goldenNext } from '../src/core/goldenNext.ts'
import { band } from '../src/core/sunPath.ts'
import { getPosition } from 'suncalc'

/*
 * THE PLANNER'S GOLDEN NUMBERS (Batch SIMPLE-8b, 1.2: PROTECT THE ENGINE).
 *
 * 1.2 reskins the planner map to look like the Weather map: basemap, marker,
 * top bar, sheet and timeline, the chip row's data source. None of that may
 * move a number the engine computes. This file pins those numbers as they were
 * at 3836e06, before the reskin: the Brew River calibration (south bank strong
 * at midday), the sun and shadow bearings at three spots and three times, the
 * golden/blue bands the timeline paints, a lens's field of view and the drone
 * wind limits. Any change here after a UI-only change means the change reached
 * the engine: revert it, do not re-pin.
 *
 * Every value is rounded to a tenth (bearings, lengths) so the file reads as a
 * record; the rounding is far finer than anything the planner draws.
 */
const r1 = (n: number) => Math.round(n * 10) / 10
/* GOLDEN_DUMP=<file> appends every pinned value there, so a before and an after run can be saved and compared as text. */
const dump = <T,>(name: string, v: T): T => {
  if (process.env.GOLDEN_DUMP) appendFileSync(process.env.GOLDEN_DUMP, `GOLDEN ${name} ${JSON.stringify(v)}\n`)
  return v
}

const SPOTS = {
  brewRiver: { lat: 38.364236, lon: -75.605912 },
  vbPier: { lat: 36.8435575, lon: -75.9713104 },
  /* Far west and far north of the others, so a hemisphere or longitude slip shows. */
  seattle: { lat: 47.6062, lon: -122.3321 },
} as const
/* 8 AM, 1 PM and 6 PM on 12 Sept 2026, EDT, written as UTC instants. */
const TIMES = ['2026-09-12T12:00:00Z', '2026-09-12T17:00:00Z', '2026-09-12T22:00:00Z'] as const

const aimAt = (positionBearing: number): Aim => ({ shotType: 'framed', positionBearing, cameraBearing: (positionBearing + 180) % 360 })

describe('planner golden numbers (SIMPLE-8b 1.2: the reskin never moves these)', () => {
  it('Brew River: the south bank is the strong position at midday, the north bank backlit', () => {
    const { lat, lon } = SPOTS.brewRiver
    const at = new Date('2026-09-12T13:00:00-04:00')
    const sun = getSunPosition(at, lat, lon)
    const read = (bearing: number) => {
      const x = classifyLighting(aimAt(bearing), sun)
      return x.shotType === 'framed' ? x.lighting.classification : x.shotType
    }
    const win = (bearing: number) => {
      const w = evaluateWindow(aimAt(bearing), lat, lon, new Date('2026-09-12T11:00:00-04:00'), new Date('2026-09-12T15:00:00-04:00'))
      return { start: classificationOf(w.start.read), middle: classificationOf(w.middle.read), end: classificationOf(w.end.read), flips: w.flips }
    }
    expect(dump('brew', { sun: { az: r1(sun.azimuth), alt: r1(sun.altitude), band: sunBand(sun.altitude) }, south: read(180), north: read(0), southWindow: win(180), northWindow: win(0) })).toEqual({
      sun: { az: 180.6, alt: 55.6, band: 'open' },
      south: 'front-lit',
      north: 'backlit',
      southWindow: { start: 'side-lit', middle: 'front-lit', end: 'side-lit', flips: true },
      northWindow: { start: 'side-lit', middle: 'backlit', end: 'side-lit', flips: true },
    })
  })

  it('sun and shadow bearings, and a 1.8 m subject shadow, at three spots and three times', () => {
    const got: Record<string, unknown> = {}
    for (const [name, { lat, lon }] of Object.entries(SPOTS)) {
      for (const t of TIMES) {
        const sun = getSunPosition(new Date(t), lat, lon)
        const sh = subjectShadow(1.8, 0.5, sun)
        got[`${name} ${t}`] = { az: r1(sun.azimuth), alt: r1(sun.altitude), shadow: r1(sun.shadowBearing), len: sh === null ? null : r1(sh.lengthMeters), capped: sh?.capped ?? null }
      }
      const arc = getSunArc(new Date('2026-09-12T16:00:00Z'), lat, lon)
      got[`${name} arc`] = { rise: arc.sunrise?.at.toISOString().slice(0, 16), riseAz: arc.sunrise && r1(arc.sunrise.azimuth), set: arc.sunset?.at.toISOString().slice(0, 16), setAz: arc.sunset && r1(arc.sunset.azimuth) }
    }
    expect(dump('sun', got)).toEqual(GOLDEN_SUN)
  })

  it('the golden and blue bands the timeline paints, and the next golden light', () => {
    /*
     * The bands as times, not strip pixels: the reskin may lay the strip out
     * differently, it may not move a band's edge. Sampled every minute from
     * 5 AM to 11 PM EDT by the timeline's own band rule (src/core/sunPath.ts).
     */
    const { lat, lon } = SPOTS.vbPier
    const runs: string[] = []
    let last: string | null = null
    for (let t = Date.parse('2026-09-12T09:00:00Z'); t <= Date.parse('2026-09-13T03:00:00Z'); t += 60_000) {
      const b = band(getPosition(new Date(t), lat, lon).altitude)
      if (b !== last) runs.push(`${new Date(t).toISOString().slice(11, 16)} ${b}`)
      last = b
    }
    /* The timeline's ticks and rise/set marks for 6 PM EDT, as clock words: what the strip labels, wherever it puts them. */
    const m = timeBarModel({ at: new Date('2026-09-12T22:00:00Z'), lat, lon, width: 390, height: 40, timeZone: 'America/New_York', moon: true })
    const marks = m.marks.map((k) => `${k.body} ${k.kind}`)
    const next = goldenNext((d) => getSunPosition(d, lat, lon).altitude, new Date('2026-09-12T19:00:00Z'))
    expect(dump('bands', { runs, marks, next: JSON.parse(JSON.stringify(next)) as unknown })).toEqual(GOLDEN_BANDS)
  })

  it('a lens field of view and its frame width', () => {
    const fov = computeFOV(85, SENSORS.fullFrame)
    expect(dump('fov', { h: r1(fov.hFOV), v: r1(fov.vFOV), d: r1(fov.dFOV), frame100: r1(frameWidthMeters(100, fov.hFOV)) })).toEqual({ h: 23.8, v: 16.1, d: 28.5, frame100: 42.2 })
  })

  it('drone wind limits: the catalogue, the roles, the line and the height grid', () => {
    const limits = Object.fromEntries(CATALOG_DRONES.map((d) => [d.name, d.maxWindMps]))
    const roles = [0, 5, 5.99, 6, 11.9, 12, 15, null].map((mps) => limitRole(mps, 12))
    const kt = (mps: number) => `${Math.round(mps * 1.943844)} kt`
    const line = limitLine(9, 11.5, 12, kt)
    const hour = (h: number, mps10: number, mps120: number) => ({ at: new Date(`2026-09-12T${String(h).padStart(2, '0')}:00:00Z`), mps10, mps120 })
    const grid = heightGrid([hour(18, 3, 7), hour(19, 5, 11), hour(20, 7, 14)], 12, 400, new Date('2026-09-12T23:10:00Z'))
    expect(dump('drone', { limits, air3s: AIR3S.maxWindMps, roles, line, grid: { ...grid, hours: grid.hours.map((h) => h.toISOString()), rows: grid.rows.map((r) => ({ ft: r.ft, cells: r.cells.map((c) => ({ mps: c.mps === null ? null : r1(c.mps), role: c.role })) })) } })).toEqual(GOLDEN_DRONE)
  })
})

/* Pinned from 3836e06 (the untouched tree) by the first run of this file. */
const GOLDEN_SUN: Record<string, unknown> = {
  "brewRiver 2026-09-12T12:00:00Z": {
    "az": 96.4,
    "alt": 14.6,
    "shadow": 276.4,
    "len": 6.9,
    "capped": false
  },
  "brewRiver 2026-09-12T17:00:00Z": {
    "az": 180.6,
    "alt": 55.6,
    "shadow": 0.6,
    "len": 1.2,
    "capped": false
  },
  "brewRiver 2026-09-12T22:00:00Z": {
    "az": 263.9,
    "alt": 13.9,
    "shadow": 83.9,
    "len": 7.2,
    "capped": false
  },
  "brewRiver arc": {
    "rise": "2026-09-12T10:41",
    "riseAz": 84.1,
    "set": "2026-09-12T23:15",
    "setAz": 275.6
  },
  "vbPier 2026-09-12T12:00:00Z": {
    "az": 95.8,
    "alt": 14.5,
    "shadow": 275.8,
    "len": 7,
    "capped": false
  },
  "vbPier 2026-09-12T17:00:00Z": {
    "az": 180,
    "alt": 57.1,
    "shadow": 360,
    "len": 1.2,
    "capped": false
  },
  "vbPier 2026-09-12T22:00:00Z": {
    "az": 264,
    "alt": 14.4,
    "shadow": 84,
    "len": 7,
    "capped": false
  },
  "vbPier arc": {
    "rise": "2026-09-12T10:43",
    "riseAz": 84.3,
    "set": "2026-09-12T23:15",
    "setAz": 275.5
  },
  "seattle 2026-09-12T12:00:00Z": {
    "az": 63.1,
    "alt": -16.9,
    "shadow": 243.1,
    "len": null,
    "capped": null
  },
  "seattle 2026-09-12T17:00:00Z": {
    "az": 122.6,
    "alt": 31,
    "shadow": 302.6,
    "len": 3,
    "capped": false
  },
  "seattle 2026-09-12T22:00:00Z": {
    "az": 218.5,
    "alt": 39.9,
    "shadow": 38.5,
    "len": 2.2,
    "capped": false
  },
  "seattle arc": {
    "rise": "2026-09-12T13:42",
    "riseAz": 83.1,
    "set": "2026-09-13T02:27",
    "setAz": 276.6
  }
}
const GOLDEN_BANDS: unknown = {
  "runs": [
    "09:00 night",
    "09:16 astronomical",
    "09:47 nautical",
    "10:18 blue",
    "10:44 golden",
    "11:20 day",
    "22:40 golden",
    "23:16 blue",
    "23:42 nautical",
    "00:13 astronomical",
    "00:44 night"
  ],
  "marks": [
    "sun set",
    "moon set"
  ],
  "next": {
    "kind": "next",
    "minutesUntil": 220
  }
}
const GOLDEN_DRONE: unknown = {
  "limits": {
    "DJI Mini 4 Pro": 10.7,
    "DJI Air 3S": 12,
    "DJI Mavic 3 Pro": 12
  },
  "air3s": 12,
  "roles": [
    "calm",
    "calm",
    "calm",
    "near",
    "near",
    "over",
    "over",
    "unknown"
  ],
  "line": "Under your 23 kt limit \u00b7 gusts at 96%",
  "grid": {
    "hours": [
      "2026-09-12T18:00:00.000Z",
      "2026-09-12T19:00:00.000Z",
      "2026-09-12T20:00:00.000Z"
    ],
    "rows": [
      {
        "ft": 400,
        "cells": [
          {
            "mps": 7.0,
            "role": "near"
          },
          {
            "mps": 11.0,
            "role": "near"
          },
          {
            "mps": 14.0,
            "role": "over"
          }
        ]
      },
      {
        "ft": 300,
        "cells": [
          {
            "mps": 6.6,
            "role": "near"
          },
          {
            "mps": 10.3,
            "role": "near"
          },
          {
            "mps": 13.2,
            "role": "over"
          }
        ]
      },
      {
        "ft": 200,
        "cells": [
          {
            "mps": 5.9,
            "role": "calm"
          },
          {
            "mps": 9.4,
            "role": "near"
          },
          {
            "mps": 12.1,
            "role": "over"
          }
        ]
      },
      {
        "ft": 100,
        "cells": [
          {
            "mps": 4.8,
            "role": "calm"
          },
          {
            "mps": 7.7,
            "role": "near"
          },
          {
            "mps": 10.1,
            "role": "near"
          }
        ]
      },
      {
        "ft": 0,
        "cells": [
          {
            "mps": 3.0,
            "role": "calm"
          },
          {
            "mps": 5.0,
            "role": "calm"
          },
          {
            "mps": 7.0,
            "role": "near"
          }
        ]
      }
    ],
    "ceilingRow": null,
    "sunsetCol": null
  }
}
