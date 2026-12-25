/*
 * TIDES-1 3: EOT20 against NOAA, one road for the measuring script
 * (scripts/tides/validate-eot20.ts) and its test (tests/eot20Validation.test.ts).
 * Each station gets the node the phone would pick for it and the phone's own
 * sum; the window is NOAA's, a day wider each side so no turn is cut at an edge.
 */
import { Eot20Grid, eot20NodeFor, eot20TilesFor, parseEot20Tile } from './eot20Tile.ts'
import { tideTurns } from './tidePredict.ts'
import { checkStation, type StationCheck, type Turn } from './tideValidate.ts'

export interface NoaaFixture {
  begin: string
  end: string
  stations: { id: string; name: string; kind: string; lat: number; lon: number; turns: { t: string; m: number; kind: 'high' | 'low' }[] }[]
}

export interface StationRow {
  id: string
  name: string
  kind: string
  lat: number
  lon: number
  turns: number
  nodeKm: number | null
  check: StationCheck | null
}

const DAY = 86_400_000
const ymd = (s: string) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(4, 6)) - 1, Number(s.slice(6, 8)))

export function validateAgainstNoaa(fixture: NoaaFixture, readTile: (name: string) => ArrayBuffer): StationRow[] {
  const start = new Date(ymd(fixture.begin) - DAY)
  const end = new Date(ymd(fixture.end) + 2 * DAY)
  return fixture.stations.map((s) => {
    const at = { lat: s.lat, lon: s.lon }
    const noaa: Turn[] = s.turns.map((x) => ({ at: Date.parse(x.t), metres: x.m, kind: x.kind }))
    const base = { id: s.id, name: s.name, kind: s.kind, lat: s.lat, lon: s.lon, turns: noaa.length }
    const names = eot20TilesFor(at)
    const node = names.length === 0 ? null : eot20NodeFor(new Eot20Grid(names.map((n) => parseEot20Tile(readTile(n)))), at, null)
    if (node === null) return { ...base, nodeKm: null, check: null }
    const model: Turn[] = tideTurns(node.constituents, start, end).map((x) => ({ at: x.at.getTime(), metres: x.metres, kind: x.kind }))
    return { ...base, nodeKm: node.km, check: checkStation(noaa, model) }
  })
}
