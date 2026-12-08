/*
 * A KEPT SURF MORNING AS THE SURF CALL'S INPUTS (SIMPLE-8). Reads a folder
 * written by scripts/keep-surf-morning.mjs (tests/data/surf-mornings/…), or
 * an older hand-kept one with the same files (tests/data/surf-2026-12-08-vb/:
 * marine.json, wind.json, <buoy>.txt and .spec, no meta), and hands back
 * what useSurfSea would have held:
 *
 *   marine, wind   parsed as the weather store parses them (parseHourly)
 *   models         the other wave models, as fetchWaveModels splits them
 *   buoyAt(id, t)  the reading /api/buoy would have answered at `t`: NDBC's
 *                  two files cut to the rows posted by then, read by
 *                  api/buoy.ts's own parsers and src/lib/buoy.ts readBuoyBody
 *   seaAt(spot)    the SurfSea for a spot, as useSurfSea puts it together
 *
 * Fixtures only; nothing here reaches a network.
 */
import { existsSync, readFileSync } from 'node:fs'
import { parseRealtime, parseRealtimeWater, parseSpec } from '../api/buoy.ts'
import { NDBC_BUOYS } from '../src/data/ndbc.ts'
import type { SurfSpot } from '../src/data/surfSpots.ts'
import { factorHere, jettyHere } from '../src/lib/beachFactorHere.ts'
import { BUOYS_SHOWN, nearestBuoys, readBuoyBody, type BuoyPick, type OkBuoyReading } from '../src/lib/buoy.ts'
import { BRIEF_WIND_NAMES, MARINE_NAMES, parseHourly, type Hourly } from '../src/lib/tideSheetData.ts'
import type { SurfSea } from '../src/lib/useSurfSea.ts'
import { splitModels, type ModelSea } from '../src/lib/waveModels.ts'

/** meta.json as the keeper writes it; the parts read here. */
export interface SurfMorningMeta {
  spot: { id: string; name: string; at: { lat: number; lon: number }; facing: number }
  square: { lat: string; lon: string }
  hr: string
  asked: string
  morning: boolean
  forecast: Record<string, { url: string; request: string; status: number | string; cache: string | null; age: number | null; file: string | null }>
  home: { url: string; status: number | string; cache: string | null; age: number | null; file: string | null } | null
  buoys: { id: string }[]
}

/** `at`: the buoys as posted by then (default: when the keeper asked). `buoys`: which, or false for none (default: the nearest kept on this water). `models`: the other wave models too, as the Surf page asks them (default no: the home does not). */
export interface SeaOpts {
  at?: Date
  buoys?: string[] | false
  models?: boolean
}

export interface SurfMorning {
  dir: string
  /** Null for a folder kept by hand before the keeper. */
  meta: SurfMorningMeta | null
  marine: Hourly
  wind: Hourly
  /** Null where the folder has no models.json. */
  models: ModelSea[] | null
  /** The buoys whose files are kept, in the folder's order (the meta's, nearest first), else by name. */
  buoyIds: string[]
  /** When the keeper asked; null without a meta. */
  asked: Date | null
  /** True when the CDN answered the sea's request from its copy (HIT or STALE): what phones in the square got that hour. */
  phonesCopy: boolean | null
  buoyAt: (id: string, t?: Date) => OkBuoyReading
  seaAt: (spot: SurfSpot, opts?: SeaOpts) => SurfSea
}

const read = (p: string) => readFileSync(p, 'utf8')
const stampOf = (line: string): number => {
  const f = line.trim().split(/\s+/)
  return Date.parse(`${f[0]}-${f[1]}-${f[2]}T${f[3]}:${f[4]}:00Z`)
}

/** NDBC's file as it stood at `t`: its header lines and the rows posted by then (the row's own time; rows are newest first). */
export function ndbcAt(text: string, t: Date): string {
  return text
    .split('\n')
    .filter((l) => l.startsWith('#') || (l.trim() !== '' && stampOf(l) <= t.getTime()))
    .join('\n')
}

export function loadSurfMorning(dir: string): SurfMorning {
  const meta = existsSync(`${dir}/meta.json`) ? (JSON.parse(read(`${dir}/meta.json`)) as SurfMorningMeta) : null
  const marine = parseHourly(JSON.parse(read(`${dir}/marine.json`)), MARINE_NAMES)
  const wind = parseHourly(JSON.parse(read(`${dir}/wind.json`)), BRIEF_WIND_NAMES)
  if (marine === null || wind === null) throw new Error(`${dir}: the sea or the wind does not parse`)
  const models = existsSync(`${dir}/models.json`) ? splitModels(JSON.parse(read(`${dir}/models.json`))) : null
  const kept = (id: string) => existsSync(`${dir}/${id}.txt`)
  const buoyIds = meta !== null ? meta.buoys.map((b) => b.id).filter(kept) : NDBC_BUOYS.map(([id]) => id).filter(kept)
  const asked = meta === null ? null : new Date(meta.asked)
  const sea = meta?.forecast.marine?.cache ?? null
  const phonesCopy = meta === null ? null : sea === 'HIT' || sea === 'STALE'

  /** api/buoy.ts's answer at `t`, then the phone's reading of it (readBuoyBody). */
  function readingAt(pick: BuoyPick, t: Date): OkBuoyReading {
    const id = pick.id
    if (!kept(id)) throw new Error(`${dir}: no buoy ${id}`)
    const txt = ndbcAt(read(`${dir}/${id}.txt`), t)
    const spec = existsSync(`${dir}/${id}.spec`) ? parseSpec(ndbcAt(read(`${dir}/${id}.spec`), t)) : null
    const latest = parseRealtime(txt)
    const body = latest === null ? { status: 'no-waves' } : { status: 'ok', ...latest, water: parseRealtimeWater(txt), spec }
    const r = readBuoyBody(pick, body)
    if (r.status !== 'ok') throw new Error(`${dir}: buoy ${id} has no waves by ${t.toISOString()}`)
    return r
  }
  const whenAsked = asked ?? new Date(8.64e15)

  /** The buoy's reading as posted by `t` (default: when the keeper asked; a hand-kept folder, its newest). Its distance is not known here: km 0. */
  function buoyAt(id: string, t: Date = whenAsked): OkBuoyReading {
    const row = NDBC_BUOYS.find(([b]) => b === id)
    if (row === undefined) throw new Error(`${id}: not an NDBC buoy the app knows`)
    const [, lat, lon, name] = row
    return readingAt({ id, name, at: { lat, lon }, km: 0 }, t)
  }

  /** The spot's sea as useSurfSea hands it over: the region's factor and the jetty's own, the nearest buoys on this water that are kept. */
  function seaAt(spot: SurfSpot, opts: SeaOpts = {}): SurfSea {
    /* The picks latestBuoys makes (nearest first, on this water), those kept; or the ones named. */
    const near = nearestBuoys(spot.at, BUOYS_SHOWN, spot.facing).filter((b) => kept(b.id))
    const picks = opts.buoys === false ? [] : opts.buoys === undefined ? near : opts.buoys.map((id) => near.find((b) => b.id === id) ?? buoyAt(id, opts.at).buoy)
    const buoys = picks.map((b) => readingAt(b, opts.at ?? whenAsked))
    return {
      status: 'ready',
      marine: marine!,
      wind: wind!,
      facing: spot.facing,
      facingState: 'ok',
      buoy: buoys[0] ?? null,
      buoys,
      factor: factorHere(spot.at, []),
      shelter: jettyHere(spot.at)?.shelter ?? null,
      buoyAsked: true,
      ...(opts.models === true && models !== null ? { models } : {}),
    }
  }

  return { dir, meta, marine, wind, models, buoyIds, asked, phonesCopy, buoyAt, seaAt }
}
