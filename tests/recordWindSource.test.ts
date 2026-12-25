import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { mergeLead, modelCellId, windSource, type CallFile, type Lead } from '../src/core/record/calls.ts'
import { rowsOf, type TruthFile } from '../src/core/record/scores.ts'
import { RECORD_SPOTS } from '../src/core/record/spots.ts'

/*
 * WHICH WIND EACH FROZEN CALL READ (SIMPLE-8d-2i, 3, for the record). The
 * lead's wind keeps its source by the app's own selector (src/core/beachWind.ts
 * beachWindFrom): coastal first, the model at the beach cell, the inland
 * airport last. The grade's "inland station" tag reads that source. Leads
 * frozen before it have none and get none.
 */
const jetty = RECORD_SPOTS.find((s) => s.id === '1st-st-jetty')!

describe('the source, by the app selector', () => {
  it('coastal first, then the model at the beach cell, the inland airport last', () => {
    const coastal = { id: '8638999', kt: 12 }
    const model = { id: modelCellId(jetty.at), kt: 11 }
    const inland = { id: 'KNTU', kt: 8 }
    expect(windSource({ coastal, model, inland })).toEqual({ kind: 'coastal', id: '8638999' })
    expect(windSource({ coastal: null, model, inland })).toEqual({ kind: 'model', id: model.id })
    expect(windSource({ coastal: null, model: null, inland })).toEqual({ kind: 'inland', id: 'KNTU' })
    expect(windSource({ coastal: { id: '8638999', kt: null }, model: { id: model.id, kt: null }, inland: null })).toBeNull()
  })

  it("the model's cell is the spot's public coordinate at the app's 2 decimals", () => {
    expect(modelCellId({ lat: 36.8512, lon: -75.9788 })).toBe('open-meteo 36.85,-75.98')
    expect(modelCellId(jetty.at)).toMatch(/^open-meteo -?\d{1,3}\.\d{2},-?\d{1,3}\.\d{2}$/)
  })

  it('the freeze reads only the model: its lead wind goes through windSource with the model at the spot cell', () => {
    const src = readFileSync('scripts/record/freeze.ts', 'utf8')
    expect(src).toMatch(/source: windSource\(\{ coastal: null, model: \{ id: modelCellId\(spot\.at\), kt \}, inland: null \}\)/)
  })
})

describe('the inland station cause reads the call source', () => {
  const file = (source: NonNullable<Lead['wind']>['source'] | undefined): CallFile => {
    const wind = { kt: 8, gustKt: 13, fromDeg: 200, cls: 'Cross-offshore', ...(source === undefined ? {} : { source }) }
    const lead: Lead = { frozenAt: '2026-12-24T11:00Z', hoursAhead: 6, sha: null, runs: {}, wind, surf: { lowFt: 6, highFt: 8, centerFt: 7, rating: 'Good', tag: 'Clean', periodS: 11, fromDeg: 135, rawFt: 7.5 } }
    return mergeLead({ v: 1, spot: '1st-st-jetty', event: 'sunset', date: '2026-12-24', at: '2026-12-24T21:50Z', leads: {} }, 6, lead)
  }
  /* A miss either way: the call 6-8 ft and 8 kt against a 3 ft face and 20 kt at the coast. */
  const truth: TruthFile = {
    v: 1,
    spot: '1st-st-jetty',
    event: 'sunset',
    date: '2026-12-24',
    at: '2026-12-24T21:50Z',
    wind: { kt: 20, gustKt: 23, fromDeg: 180, cls: 'Cross', station: '8638999', km: 10, inland: false },
    tempF: null,
    rained: null,
    tide: null,
    surf: { buoy: '44099', faceFt: 3, label: 'buoy-derived' },
    moon: 'pending',
    sky: 'manual',
  }
  const causes = (f: CallFile) => Object.fromEntries(rowsOf(f, truth, []).map((r) => [r.category, r.cause]))

  it('a call that read the inland airport: its surf and wind misses are "inland station"', () => {
    expect(causes(file({ kind: 'inland', id: 'KNTU' }))).toEqual({ surf: 'inland station', wind: 'inland station' })
  })

  it('a call that read the model or a coastal station: no such tag', () => {
    expect(causes(file({ kind: 'model', id: modelCellId(jetty.at) }))).toEqual({ surf: null, wind: null })
    expect(causes(file({ kind: 'coastal', id: '8638999' }))).toEqual({ surf: null, wind: null })
  })

  it('a lead frozen before the source was kept: not known, never guessed', () => {
    expect(causes(file(undefined))).toEqual({ surf: null, wind: null })
    expect(causes(file(null))).toEqual({ surf: null, wind: null })
  })
})

describe('the frozen leads in the repo', () => {
  it('a source, where a lead has one, is one of the three kinds with an id; none is added to an old lead (tests/recordCalls.test.ts holds every lead to HEAD)', () => {
    const root = 'public/record/calls'
    for (const day of readdirSync(root)) {
      for (const name of readdirSync(join(root, day)).filter((n) => n.endsWith('.json'))) {
        const f = JSON.parse(readFileSync(join(root, day, name), 'utf8')) as CallFile
        for (const lead of Object.values(f.leads)) {
          const s = lead?.wind?.source
          if (s == null) continue
          expect(['coastal', 'model', 'inland'], `${day}/${name}`).toContain(s.kind)
          expect(s.id.length, `${day}/${name}`).toBeGreaterThan(0)
        }
      }
    }
  })
})
