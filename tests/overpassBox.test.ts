/*
 * OVERPASS GETS A 0.01° BOX, THE SCREEN GETS THE PRECISE ONE (SIMPLE-8d-1e, Section 5).
 *
 * Every box in an Overpass query leaves rounded outward to the 0.01° grid
 * (about 1 km), so it holds the precise box; what comes back outside the
 * precise box is dropped on the phone. Before this, the box round the spot
 * left unrounded (36.836...,-75.987...).
 */
import { describe, expect, it } from 'vitest'
import { askOverpass, keepInside, resetOverpassClient, snapOverpassQuery } from '../src/lib/overpassClient.ts'
import { treesQuery } from '../src/lib/trees.ts'
import { treesQuery as placeTrees } from '../src/lib/place.ts'
import { buildBuildingsQuery } from '../src/lib/buildings.ts'
import { buildQuery } from '../src/lib/overpass.ts'
import { buildOpenGroundQuery } from '../src/lib/openGroundQuery.ts'
import { boxAround } from '../src/lib/tileRange.ts'
import { fineCoordinates } from '../src/core/locationGate.ts'

const PIN = { lat: 36.841234, lon: -75.981234 }
const BOX = /\((-?[\d.]+),(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)\)/g
const onHundredth = (v: string) => /^-?\d+\.\d{2}$/.test(v)

describe('the box Overpass learns', () => {
  const bounds = boxAround(PIN, 600)
  const queries = { trees: treesQuery(PIN), 'place trees': placeTrees(PIN), buildings: buildBuildingsQuery(bounds), site: buildQuery(bounds), 'open ground': buildOpenGroundQuery(PIN) }

  it('every box the app asks, as it leaves, is on the 0.01° grid and holds the precise box', async () => {
    resetOverpassClient()
    for (const [name, q] of Object.entries(queries)) {
      const precise = [...q.matchAll(BOX)].map((m) => m.slice(1, 5).map(Number))
      expect(precise.length, name).toBeGreaterThan(0)
      let body = ''
      await askOverpass(q, { budgetMs: 1000, fetcher: (async (_u: RequestInfo | URL, init?: RequestInit) => {
        body = String(init?.body)
        return Response.json({ elements: [] })
      }) as typeof fetch })
      const sent = [...body.matchAll(BOX)].map((m) => m.slice(1, 5))
      expect(sent.length, name).toBe(precise.length)
      expect(fineCoordinates(body), name).toEqual([])
      sent.forEach((b, i) => {
        expect(b.every(onHundredth), `${name}: ${b.join(',')}`).toBe(true)
        const [s, w, n, e] = b.map(Number)
        const [ps, pw, pn, pe] = precise[i]
        expect(s <= ps && w <= pw && n >= pn && e >= pe, `${name}: ${b.join(',')} holds ${precise[i].join(',')}`).toBe(true)
        /* Outward by less than one step. */
        expect(ps - s < 0.01 && pn - n > -0.01, name).toBe(true)
      })
    }
  })

  it('a box already on the grid leaves as it is, and its answer is not cut', () => {
    const q = 'node["tourism"="viewpoint"](36.80,-76.00,36.90,-75.90);out;'
    expect(snapOverpassQuery(q)).toEqual({ query: q, precise: null })
  })
})

describe('what comes back', () => {
  const precise = { south: 36.835, west: -75.988, north: 36.847, east: -75.974 }
  const answer = {
    elements: [
      { type: 'node', id: 1, lat: 36.84, lon: -75.98 },
      /* In the 0.01° box Overpass was asked (36.83..36.85, -75.99..-75.97), outside the precise one: dropped. */
      { type: 'node', id: 2, lat: 36.849, lon: -75.98 },
      { type: 'way', id: 3, center: { lat: 36.832, lon: -75.98 } },
      { type: 'way', id: 4, geometry: [{ lat: 36.849, lon: -75.989 }, { lat: 36.846, lon: -75.987 }] },
      /* A road crossing the box with no vertex inside it: kept. */
      { type: 'way', id: 5, geometry: [{ lat: 36.84, lon: -75.995 }, { lat: 36.84, lon: -75.965 }] },
      { type: 'way', id: 6, geometry: [{ lat: 36.849, lon: -75.972 }, { lat: 36.848, lon: -75.971 }] },
      { type: 'relation', id: 7, members: [{ geometry: [{ lat: 36.836, lon: -75.975 }] }] },
    ],
  }
  it('drops what is outside the precise box', () => {
    const kept = (keepInside(answer, [precise]) as typeof answer).elements.map((e) => e.id)
    expect(kept).toEqual([1, 4, 5, 7])
  })
  it('through askOverpass: the answer is cut to the box the caller asked', async () => {
    resetOverpassClient()
    const q = `node["natural"="tree"](${precise.south},${precise.west},${precise.north},${precise.east});out;`
    const got = await askOverpass(q, { budgetMs: 1000, fetcher: (async () => Response.json(answer)) as typeof fetch })
    expect(got.ok && (got.payload as typeof answer).elements.map((e) => e.id)).toEqual([1, 4, 5, 7])
  })
})
