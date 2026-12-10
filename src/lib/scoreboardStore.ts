/*
 * THE SCOREBOARD, KEPT ON THIS PHONE (SIMPLE-8, 4.2; docs/our-record.md A).
 * The arithmetic is src/core/scoreboard.ts; this reads what the screens
 * already hold and keeps it. NOTHING IS ASKED AND NOTHING LEAVES: no request
 * of its own, the forecast and the station report are the ones the home and
 * the Weather page already have. localStorage, under the spot rounded to
 * 2 decimals (src/lib/useStationObs.ts spotKeyOf), a rolling 14 days, at most
 * PLACES spots and MAX_CHARS in all; cleared by Privacy › Clear this phone.
 */
import { useEffect } from 'react'
import { addCalls, addTruth, pruneBoard, skyStepFromCover, skyStepFromMetar, hourStart, localFactors, type Board, type LocalFactors, type Source, type Triple } from '../core/scoreboard.ts'
import { BLEND_MODELS, hourAt, type BlendedHour } from '../core/modelSkill.ts'
import { obsFresh, type StationObs } from '../core/nowcast.ts'
import { NOW_STATION_MS } from '../core/skyFace.ts'
import { tempNow } from '../core/tempNow.ts'
import type { MetarSky } from '../core/metar.ts'
import { tempStations } from './tempNowHere.ts'
import { hourlyAt, type Hourly } from './tideSheetData.ts'
import { spotKeyOf, type StationReport } from './useStationObs.ts'
import { windAt } from './windNow.ts'

export const RECORD_KEY = 'scoutngo.record.v1'
/** Spots kept, the most recently scored first. */
export const PLACES = 3
/** The whole record's most, in characters: the oldest hours go first past it. */
export const MAX_CHARS = 300_000

type Kept = Record<string, Board & { touched: number }>

function readAll(): Kept {
  try {
    const all = JSON.parse(localStorage.getItem(RECORD_KEY) ?? '{}') as unknown
    return all !== null && typeof all === 'object' && !Array.isArray(all) ? (all as Kept) : {}
  } catch {
    return {}
  }
}

/** This spot's record; empty when none is kept. */
export function readBoard(spot: { lat: number; lon: number }): Board {
  const b = readAll()[spotKeyOf(spot)]
  return b !== undefined && Array.isArray(b.hours) ? { hours: b.hours } : { hours: [] }
}

function writeBoard(spot: { lat: number; lon: number }, b: Board, now: Date): void {
  try {
    const all = readAll()
    all[spotKeyOf(spot)] = { ...pruneBoard(b, now), touched: now.getTime() }
    let keep: [string, Kept[string]][] = Object.entries(all)
      .sort((a, c) => c[1].touched - a[1].touched)
      .slice(0, PLACES)
    let text = JSON.stringify(Object.fromEntries(keep))
    /* Past the cap: the oldest hour of every spot goes, until it fits. */
    while (text.length > MAX_CHARS && keep.some(([, x]) => x.hours.length > 0)) {
      keep = keep.map(([k, x]): [string, Kept[string]] => [k, { ...x, hours: x.hours.slice(1) }])
      text = JSON.stringify(Object.fromEntries(keep))
    }
    localStorage.setItem(RECORD_KEY, text)
  } catch {
    /* Full or off: this hour is not kept. */
  }
}

/** What the station store has now, as far as the record reads it. */
export type RecordObs = (StationObs & { sky?: MetarSky | null; skyAt?: Date | null; reports?: readonly StationReport[] }) | null

/**
 * One hour of the home: our calls for 1, 6 and 24 h on, from the forecast on
 * screen, and the station's readings now. Pure of React, for the tests.
 */
export function recordHome(spot: { lat: number; lon: number }, wx: Hourly | null, obs: RecordObs, now: Date): void {
  let b = readBoard(spot)
  if (wx !== null) {
    b = addCalls(b, now, 'ours', (t): Triple => [hourlyAt(wx, 'temperature_2m', t), windAt(wx, t, obs, now)?.mps ?? null, skyStepFromCover(hourlyAt(wx, 'cloud_cover', t))])
  }
  /* The truth: the same station readings "now" says (SIMPLE-8, 4.1). */
  const t = tempNow(tempStations(obs?.reports, now), null, now)
  if (t.from === 'station' && t.station !== null) b = addTruth(b, 'temp', t.station.at, t.tempC)
  if (obsFresh(obs, now)) b = addTruth(b, 'wind', obs.at, obs.mps)
  if (obs?.sky != null && obs.skyAt != null && now.getTime() - obs.skyAt.getTime() <= NOW_STATION_MS && obs.skyAt.getTime() <= now.getTime() + 10 * 60_000) b = addTruth(b, 'sky', obs.skyAt, skyStepFromMetar(obs.sky))
  writeBoard(spot, b, now)
}

/** The blend's calls, and each model's as the blend uses it, for 1, 6 and 24 h on. */
export function recordBlend(spot: { lat: number; lon: number }, hours: readonly BlendedHour[], now: Date): void {
  let b = readBoard(spot)
  const pick = (src: Source) => (t: Date): Triple | null => {
    const h = hourAt(hours, t)
    if (h === null) return null
    if (src === 'blend') return [h.temp.value, h.wind.value, skyStepFromCover(h.cloud.value)]
    const one = (x: { models: { model: string; value: number }[] }) => x.models.find((m) => m.model === src)?.value ?? null
    return [one(h.temp), one(h.wind), skyStepFromCover(one(h.cloud))]
  }
  for (const src of ['blend', ...BLEND_MODELS] as const) b = addCalls(b, now, src, pick(src))
  writeBoard(spot, b, now)
}

/** The phone's own weights for the blend at this spot, or null: the shared ones stand. */
export function localWeightsHere(spot: { lat: number; lon: number }, now: Date): LocalFactors | null {
  return localFactors(readBoard(spot), now)
}

/** At most once an hour per spot and per kind, this session. */
const done = new Map<string, number>()
export function onceAnHour(kind: string, spot: { lat: number; lon: number }, now: Date): boolean {
  const k = `${kind}|${spotKeyOf(spot)}`
  const h = hourStart(now.getTime())
  if (done.get(k) === h) return false
  done.set(k, h)
  return true
}
/** For the tests. */
export const resetRecordHour = (): void => done.clear()

/**
 * The home keeps its hour: once the forecast is in, once an hour, and again
 * when a station reading arrives in an hour that had none.
 */
export function useScoreboard(spot: { lat: number; lon: number } | null, wx: Hourly | null, obs: RecordObs, now: Date): void {
  const hour = hourStart(now.getTime())
  const obsAt = obs?.at.getTime() ?? null
  const skyAt = obs?.skyAt?.getTime() ?? null
  const lat = spot?.lat
  const lon = spot?.lon
  useEffect(() => {
    if (lat === undefined || lon === undefined || wx === null) return
    const at = { lat, lon }
    const kind = `home|${obsAt === null ? '' : hourStart(obsAt)}|${skyAt === null ? '' : hourStart(skyAt)}`
    if (!onceAnHour(kind, at, now)) return
    recordHome(at, wx, obs, now)
  }, [lat, lon, wx, hour, obsAt, skyAt]) // eslint-disable-line react-hooks/exhaustive-deps
}
