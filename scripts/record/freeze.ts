/*
 * FREEZE THE CALLS (LEDGER-0, 1). Run every hour by .github/workflows/record.yml;
 * by hand:
 *
 *   node scripts/record/freeze.ts public/record
 *
 * For each of the six public record spots (src/core/record/spots.ts) and each
 * sunrise, sunset and moonrise in the next 74 hours, freezes the lead that is
 * due (72, 24 or 6 h before the event, src/core/record/calls.ts leadDue) into
 * calls/YYYY-MM-DD/<spot>-<event>.json. A lead already in a file is never
 * rewritten (mergeLead).
 *
 * THE APP'S OWN CODE, never a copy: the sky call is fireVerdict, eventCall,
 * skyStep and recordSteps over the app's own question (src/lib/skyFireData.ts
 * fetchFirePaths); surf is src/lib/surfPageData.ts rangeHourAt at the event's
 * hour; wind, temperature and rain are the brief's own forecast
 * (src/lib/tideSheetData.ts briefWindUrl); the tide is NOAA's predictions for
 * the station the app picks (src/core/tideWater.ts tideStationOrder,
 * src/lib/noaa.ts); the moon is src/core/ephemeris2.ts and suncalc, the cloud
 * toward it src/lib/moonVisible.ts moonSeenFor.
 *
 * FORECAST ONLY: the freeze has no airport report, no satellite frame and no
 * gap read. At 6 h and more ahead the phone has none of them either: they
 * speak inside the last 90 minutes.
 *
 * WHICH WIND (SIMPLE-8d-2i, 3): each lead's wind says what it read, by the
 * app's own selector (src/core/beachWind.ts beachWindFrom, through
 * src/core/record/calls.ts windSource): a coastal station, the model at the
 * beach cell, or the inland airport. The freeze reads only the model, at the
 * spot's own cell; no station reading is fresh 6 h or more ahead, so on the
 * phone too the surf's wind at a lead's hour is the model's. Its source is
 * therefore "model" at that cell, or none when the model did not give a speed.
 * It cannot say "coastal" or "inland" until a freeze reads a station.
 *
 * PUBLIC DATA ONLY: public spots' coordinates, rounded as the app rounds
 * them, to Open-Meteo and NOAA. Every request carries the house User-Agent and
 * nothing else that names anyone.
 */
import { execSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { getMoonIllumination } from 'suncalc'
import { eventCall, windTag } from '../../src/core/briefing.ts'
import { beachFactorAt } from '../../src/core/beachFactor.ts'
import { moonPosition2, moonRiseSet2, sunPosition2 } from '../../src/core/ephemeris2.ts'
import { fireVerdict } from '../../src/core/fireOutlook.ts'
import { callPath, leadDue, mergeLead, modelCellId, windSource, type CallFile, type Lead, type LeadH, type RecordEvent, type SkyCallRec, type TideCallRec } from '../../src/core/record/calls.ts'
import { facesSun, RECORD_SPOTS, type RecordSpot } from '../../src/core/record/spots.ts'
import { confidenceLine, recordSteps, skyStep, stepRecorded } from '../../src/core/skyStep.ts'
import type { ModelPath } from '../../src/core/skyFire.ts'
import { sunEventsIn } from '../../src/core/tideDay.ts'
import { tideStationOrder } from '../../src/core/tideWater.ts'
import { UPPER_PRESENT_PCT } from '../../src/core/colorWindow.ts'
import { moonSeenFor } from '../../src/lib/moonVisible.ts'
import { fetchPredictions, parseStations, STATIONS_URL } from '../../src/lib/noaa.ts'
import { fetchAerosol, fetchFirePaths, nearestHour, pathsAt } from '../../src/lib/skyFireData.ts'
import { rangeHourAt } from '../../src/lib/surfPageData.ts'
import { nearestBuoys } from '../../src/lib/buoy.ts'
import { recordSurfLean } from '../../src/lib/recordSurfLean.ts'
import { parseSpec } from '../../api/buoy.ts'
import { BRIEF_WIND_NAMES, briefWindUrl, MARINE_NAMES, marineUrl, parseHourly, type Hourly } from '../../src/lib/tideSheetData.ts'
import { HOUSE_UA, houseFetch, localDay, minute, r1 } from './common.ts'

const [outDir = 'public/record', nowArg] = process.argv.slice(2)
const now = nowArg === undefined ? new Date() : new Date(nowArg)
const AHEAD_H = 74
const NO_HISTORY = { n: 0, biasFt: null, spreadFt: null, days: 0 }
const FT = 3.28084
const KT = 1.943844
const RUN_MAX_AGE_MS = 2 * 86_400_000

globalThis.fetch = houseFetch

/* The commit whose code froze the call; "-dirty" when that code had changes not yet committed (a by-hand run). */
const sha = (() => {
  try {
    const head = execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim()
    const dirty = execSync('git status --porcelain -- src scripts package.json', { encoding: 'utf8' }).trim() !== ''
    return dirty ? `${head}-dirty` : head
  } catch {
    return null
  }
})()

/* NDBC's text, once; null when it did not answer (the call is frozen without the buoy, as the phone without one). */
async function textOf(url: string): Promise<string | null> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(60_000) })
    return r.ok ? await r.text() : null
  } catch {
    return null
  }
}

async function json(url: string): Promise<unknown> {
  for (let i = 0; i < 3; i += 1) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(60_000) })
      if (r.ok) return await r.json()
    } catch {
      /* asked again */
    }
    await new Promise((res) => setTimeout(res, 2000 * (i + 1)))
  }
  return null
}

/*
 * The model runs, as Open-Meteo reports them (its per-model meta file: the
 * last run's start). Asked once per run; null when a model's file does not say.
 */
const META: Record<string, string> = {
  gfs_hrrr: 'https://api.open-meteo.com/data/ncep_hrrr_conus/static/meta.json',
  gfs_seamless: 'https://api.open-meteo.com/data/ncep_gfs013/static/meta.json',
  ecmwf_ifs025: 'https://api.open-meteo.com/data/ecmwf_ifs025/static/meta.json',
  icon_seamless: 'https://api.open-meteo.com/data/dwd_icon/static/meta.json',
  gem_seamless: 'https://api.open-meteo.com/data/cmc_gem_gdps/static/meta.json',
}
const runs: Record<string, string | null> = {}
for (const [name, url] of Object.entries(META)) {
  const m = (await json(url)) as { last_run_initialisation_time?: number } | null
  const t = typeof m?.last_run_initialisation_time === 'number' ? m.last_run_initialisation_time * 1000 : null
  /* A run older than two days is not the one answering today's forecast: the file did not say which one did. */
  runs[name] = t === null || now.getTime() - t > RUN_MAX_AGE_MS ? null : minute(new Date(t))
}

const stationsPayload = await json(STATIONS_URL)
const tideStations = stationsPayload === null ? [] : parseStations(stationsPayload)

const valueAt = (h: Hourly | null, name: string, at: Date): number | null => {
  if (h === null) return null
  let best = -1
  let gap = Infinity
  h.times.forEach((t, i) => {
    const d = Math.abs(t - at.getTime())
    if (d < gap) {
      gap = d
      best = i
    }
  })
  return best < 0 || gap > 3_600_000 ? null : (h.values[name]?.[best] ?? null)
}

const anyCloud = (paths: readonly ModelPath[]): boolean =>
  paths.some((p) => [...p.samples, ...(p.opposite ?? [])].some((l) => Math.max(l.low ?? 0, l.mid ?? 0, l.high ?? 0) >= UPPER_PRESENT_PCT))

/** The sky call; null where the spot does not face the sun or the forecast made no call; 'failed' when the forecast did not answer. */
async function skyAt(spot: RecordSpot, kind: 'sunrise' | 'sunset', event: Date): Promise<SkyCallRec | null | 'failed'> {
  const sunAz = sunPosition2(event, spot.at.lat, spot.at.lon).azimuth
  if (!facesSun(spot.facing, sunAz)) return null
  const hour = nearestHour(event)
  const data = await fetchFirePaths(spot.at, sunAz, hour.slice(0, 10))
  if (data === null) return 'failed'
  const paths = pathsAt(data, hour)
  const aod = await fetchAerosol(spot.at, event).catch(() => null)
  const verdict = fireVerdict(paths, { event, kind, venue: spot.at, aod, station: null, facing: spot.facing })
  const read = eventCall(verdict, kind, event, now, null, { venue: spot.at, sky: null })
  const step = skyStep(read)
  const steps = recordSteps(read)
  if (step === null || steps === null || read.call === null) return null
  return {
    step,
    lo: steps.lo,
    hi: steps.hi,
    words: stepRecorded(read),
    confidence: confidenceLine(read),
    call: read.call,
    agree: read.agree,
    of: read.of,
    why: read.why,
    colorFrom: read.colorFrom === null ? null : minute(read.colorFrom),
    colorTo: read.colorTo === null ? null : minute(read.colorTo),
    facing: spot.facing,
    sunAzimuth: r1(sunAz),
    floor: read.floor != null,
    capped: read.capped != null,
    anyModelCloud: anyCloud(paths),
  }
}

let written = 0
let frozen = 0
for (const spot of RECORD_SPOTS) {
  const until = new Date(now.getTime() + AHEAD_H * 3_600_000)
  const events: { kind: RecordEvent; at: Date }[] = [
    ...sunEventsIn(now, until, spot.at.lat, spot.at.lon, 'America/New_York'),
    ...moonRiseSet2(now, until, spot.at.lat, spot.at.lon)
      .filter((c) => c.rising)
      .map((c) => ({ kind: 'moonrise' as const, at: c.at })),
  ]
  const due: { kind: RecordEvent; at: Date; lead: LeadH; path: string; file: CallFile }[] = []
  for (const e of events) {
    const date = localDay(e.at)
    const path = join(outDir, callPath(date, spot.id, e.kind))
    const file: CallFile = existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as CallFile) : { v: 1, spot: spot.id, event: e.kind, date, at: minute(e.at), leads: {} }
    const lead = leadDue(e.at, now, Object.keys(file.leads))
    if (lead !== null) due.push({ ...e, lead, path, file })
  }
  if (due.length === 0) continue

  /* The spot's forecasts, asked once for all its due events. */
  const wind = parseHourly(await json(briefWindUrl(spot.at)), BRIEF_WIND_NAMES)
  const marine = spot.surf ? parseHourly(await json(marineUrl(spot.at)), MARINE_NAMES) : null
  const pick = tideStationOrder(spot.at, tideStations, 1)[0] ?? null
  /* SIMPLE-8d-2i, 4: the phone's lean to the nearest buoy (anchored for 12 h when it holds, src/core/surfAnchor.ts); no buoy, the forecast alone, as before. */
  const buoyPick = spot.surf ? (nearestBuoys(spot.at, 1, spot.facing)[0] ?? null) : null
  const buoyTxt = buoyPick === null ? null : await textOf(`https://www.ndbc.noaa.gov/data/realtime2/${buoyPick.id}.txt`)
  const specTxt = buoyPick === null ? null : await textOf(`https://www.ndbc.noaa.gov/data/realtime2/${buoyPick.id}.spec`)
  const lean = marine === null ? null : recordSurfLean(marine, wind, buoyPick, buoyTxt, specTxt === null ? null : parseSpec(specTxt), spot.facing, NO_HISTORY, beachFactorAt(spot.at), now)

  for (const d of due) {
    const lead: Lead = { frozenAt: minute(now), hoursAhead: r1((d.at.getTime() - now.getTime()) / 3_600_000), sha, runs }
    if (d.kind === 'moonrise') {
      const pos = moonPosition2(d.at, spot.at.lat, spot.at.lon)
      const seen = await moonSeenFor(spot.at, d.at, pos.azimuth).catch(() => null)
      /* moonSeenFor says null both for "did not answer" and "did not say": past the forecast's reach it is never asked, so here null is a failure. */
      if (seen === null && d.at.getTime() - now.getTime() < 7 * 86_400_000) {
        console.log(`not frozen ${d.path} lead ${d.lead} h: the cloud toward the moon did not answer; the next run asks again`)
        continue
      }
      lead.moon = { at: minute(d.at), azimuth: r1(pos.azimuth), litPct: Math.round(getMoonIllumination(d.at).fraction * 100), cloud: seen }
    } else {
      const sky = await skyAt(spot, d.kind, d.at)
      /* NOAA's table around the event itself (src/lib/noaa.ts asks a day either side of the instant it is handed). */
      const preds = pick === null ? null : await fetchPredictions(pick.station.id, d.at)
      /*
       * A source that did not answer freezes nothing: a frozen lead is never
       * rewritten, so a lead frozen with a hole would keep it. The next hourly
       * run, still inside the lead's bucket, asks again.
       */
      const failed = [sky === 'failed' ? 'the sky forecast' : null, wind === null ? 'the wind forecast' : null, spot.surf && marine === null ? 'the sea forecast' : null, tideStations.length === 0 ? "NOAA's tide stations" : null, preds !== null && preds.status !== 'ok' ? "NOAA's tide table" : null].filter((x) => x !== null)
      if (failed.length > 0) {
        console.log(`not frozen ${d.path} lead ${d.lead} h: ${failed.join(', ')} did not answer; the next run asks again`)
        continue
      }
      lead.sky = sky === 'failed' ? null : sky
      const ms = valueAt(wind, 'wind_speed_10m', d.at)
      const gust = valueAt(wind, 'wind_gusts_10m', d.at)
      const from = valueAt(wind, 'wind_direction_10m', d.at)
      const kt = ms === null ? null : r1(ms * KT)
      lead.wind = wind === null ? null : { kt, gustKt: gust === null ? null : r1(gust * KT), fromDeg: from === null ? null : Math.round(from), cls: windTag(from, spot.facing), source: windSource({ coastal: null, model: { id: modelCellId(spot.at), kt }, inland: null }) }
      const c = valueAt(wind, 'temperature_2m', d.at)
      lead.tempF = c === null ? null : r1((c * 9) / 5 + 32)
      lead.rainPct = valueAt(wind, 'precipitation_probability', d.at)
      if (spot.surf && marine !== null) {
        const h = rangeHourAt(marine, wind, d.at, spot.facing, NO_HISTORY, beachFactorAt(spot.at), lean)
        const raw = valueAt(marine, 'wave_height', d.at)
        lead.surf = h === null ? null : { lowFt: r1(h.range.lowFt), highFt: r1(h.range.highFt), centerFt: r1(h.range.centerFt), rating: h.quality, tag: h.tag, periodS: r1(h.periodS), fromDeg: Math.round(h.fromDeg), rawFt: raw === null ? null : r1(raw * FT) }
      }
      if (pick !== null && preds !== null) {
        const extremes = preds.status === 'ok' ? preds.predictions.extremes : []
        const next = (k: 'high' | 'low') => extremes.find((x) => x.kind === k && x.at.getTime() > d.at.getTime()) ?? null
        const turn = (x: { at: Date; feet: number } | null) => (x === null ? null : { at: minute(x.at), ft: Math.round(x.feet * 100) / 100 })
        const tide: TideCallRec = { station: { id: pick.station.id, name: pick.station.name }, high: turn(next('high')), low: turn(next('low')) }
        lead.tide = tide
      }
    }
    const merged = mergeLead(d.file, d.lead, lead)
    mkdirSync(dirname(d.path), { recursive: true })
    writeFileSync(d.path, `${JSON.stringify(merged, null, 1)}\n`)
    written += 1
    frozen += 1
    console.log(`froze ${d.path} lead ${d.lead} h (${lead.hoursAhead} h ahead)`)
  }
}
console.log(`${frozen} leads frozen into ${written} files; User-Agent ${HOUSE_UA}`)
