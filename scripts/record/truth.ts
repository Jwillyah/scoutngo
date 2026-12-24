/*
 * WHAT REALLY HAPPENED (LEDGER-0, 2). Run each night by
 * .github/workflows/record.yml for yesterday's events; by hand:
 *
 *   node scripts/record/truth.ts public/record [YYYY-MM-DD]
 *
 * Writes truth/YYYY-MM-DD/<spot>-<event>.json beside each call file of that
 * date, once (a truth file already there is kept).
 *
 *   wind, temp, rain   the airport the app picks for the spot (src/lib/stationNear.ts
 *                      nearestStation, STATION_KM; past it, the nearest within
 *                      FAR_KM, marked inland), its routine report nearest the
 *                      event, from Iowa State's ASOS archive (src/core/asos.ts)
 *   tide               NOAA CO-OPS observed water level at the frozen call's own
 *                      station, the highest and lowest reading within 3 h of each
 *                      predicted turn (src/core/record/grade.ts observedTurn).
 *                      Where NOAA measures no water at that station (the
 *                      subordinate, prediction-only ones: Rudee Inlet and
 *                      Lynnhaven Inlet among them, 23 Dec) the tide is left
 *                      ungraded with NOAA's own words, never read off another
 *                      station's water
 *   surf               the nearest buoy on the beach's water (src/lib/buoy.ts
 *                      nearestBuoys), its reading nearest the event, through the
 *                      app's buoy-to-beach transform (src/core/spotSkill.ts
 *                      buoyFaceFt): "buoy-derived", never "observed at the beach"
 *   moon               pending: rise time and direction are exact math, and the
 *                      cloud toward the moon has no observation yet
 *   sky                manual (public/record/grades/manual.json)
 *
 * PUBLIC DATA ONLY, the house User-Agent on every request.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { nearestInTime, parseNdbcWaves } from '../../src/core/accuracy.ts'
import { asosUrl, parseAsos } from '../../src/core/asos.ts'
import { beachFactorAt } from '../../src/core/beachFactor.ts'
import { windTag } from '../../src/core/briefing.ts'
import { LEADS_H, type CallFile } from '../../src/core/record/calls.ts'
import { observedTurn } from '../../src/core/record/grade.ts'
import type { TruthFile } from '../../src/core/record/scores.ts'
import { recordSpot } from '../../src/core/record/spots.ts'
import { buoyFaceFt } from '../../src/core/spotSkill.ts'
import { inlandWaterName } from '../../src/core/tide.ts'
import { nearestBuoys } from '../../src/lib/buoy.ts'
import { APPLICATION, PREDICTIONS_URL } from '../../src/lib/noaa.ts'
import { nearestStation, STATION_KM } from '../../src/lib/stationNear.ts'
import { houseFetch, localDay, r1 } from './common.ts'

globalThis.fetch = houseFetch
const [outDir = 'public/record', dateArg] = process.argv.slice(2)
const date = dateArg ?? localDay(Date.now() - 86_400_000)
const FAR_KM = 50
const KT = 1.943844

async function text(url: string): Promise<string | null> {
  for (let i = 0; i < 3; i += 1) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(60_000) })
      if (r.ok) return await r.text()
    } catch {
      /* asked again */
    }
    await new Promise((res) => setTimeout(res, 2000 * (i + 1)))
  }
  return null
}

const callsDir = join(outDir, 'calls', date)
if (!existsSync(callsDir)) {
  console.log(`no calls for ${date}`)
  process.exit(0)
}
const ymd = (t: number) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '')
const buoyText = new Map<string, string | null>()
let n = 0
for (const f of readdirSync(callsDir).filter((x) => x.endsWith('.json')).sort()) {
  const out = join(outDir, 'truth', date, f)
  if (existsSync(out)) continue
  const call = JSON.parse(readFileSync(join(callsDir, f), 'utf8')) as CallFile
  const spot = recordSpot(call.spot)
  if (spot === null) continue
  const at = new Date(call.at)
  const truth: TruthFile = { v: 1, spot: call.spot, event: call.event, date, at: call.at, wind: null, tempF: null, rained: null, tide: null, surf: null, moon: 'pending', sky: 'manual' }
  if (call.event !== 'moonrise') {
    const near = await nearestStation(spot.at)
    const st = near ?? (await nearestStation(spot.at, FAR_KM))
    if (st !== null) {
      const csv = await text(asosUrl([st.id], new Date(at.getTime() - 3_600_000), new Date(at.getTime() + 3_600_000)))
      const ob = csv === null ? null : nearestInTime(parseAsos(csv, [st.id]), at, 60)
      if (ob !== null) {
        const from = ob.dirDeg ?? null
        truth.wind = { station: st.id, km: r1(st.km), inland: near === null || st.km > STATION_KM, kt: ob.windMps === null ? null : r1(ob.windMps * KT), gustKt: ob.gustMps === null ? null : r1(ob.gustMps * KT), fromDeg: from, cls: windTag(from, spot.facing) }
        truth.tempF = ob.tempC === null ? null : r1((ob.tempC * 9) / 5 + 32)
        truth.rained = ob.wet
      }
    }
    const lead = LEADS_H.map((l) => call.leads[`${l}`]).find((l) => l?.tide != null)
    const tide = lead?.tide ?? null
    if (tide !== null) {
      const turns = [tide.high, tide.low].filter((t): t is NonNullable<typeof t> => t !== null).map((t) => Date.parse(t.at))
      if (turns.length > 0) {
        const p = new URLSearchParams({ product: 'water_level', application: APPLICATION, begin_date: ymd(Math.min(...turns) - 4 * 3_600_000), end_date: ymd(Math.max(...turns) + 4 * 3_600_000), datum: 'MLLW', station: tide.station.id, time_zone: 'gmt', units: 'english', format: 'json' })
        const t = await text(`${PREDICTIONS_URL}?${p}`)
        const body = t === null ? null : (JSON.parse(t) as { data?: { t: string; v: string }[]; error?: { message?: string } })
        const data = body?.data ?? null
        const series = (data ?? []).map((d) => ({ at: Date.parse(`${d.t.replace(' ', 'T')}:00Z`), ft: Number(d.v) })).filter((s) => Number.isFinite(s.at) && Number.isFinite(s.ft))
        truth.tide = {
          station: tide.station.id,
          inland: inlandWaterName(tide.station.name),
          high: tide.high === null ? null : observedTurn(series, tide.high, 'high'),
          low: tide.low === null ? null : observedTurn(series, tide.low, 'low'),
        }
        /* Most of the record spots' stations are prediction-only (subordinate): NOAA measures no water there, and says so. Ungraded, never read off another station. */
        if (data === null) truth.tide.unobserved = body?.error?.message ?? 'NOAA did not answer'
      }
    }
    if (spot.surf) {
      const pick = nearestBuoys(spot.at, 1, spot.facing)[0] ?? null
      if (pick !== null) {
        if (!buoyText.has(pick.id)) buoyText.set(pick.id, await text(`https://www.ndbc.noaa.gov/data/realtime2/${pick.id}.txt`))
        const raw = buoyText.get(pick.id) ?? null
        const ob = raw === null ? null : nearestInTime(parseNdbcWaves(raw), at, 60)
        const face = ob === null ? null : buoyFaceFt(ob, spot.facing, beachFactorAt(spot.at))
        if (face !== null) truth.surf = { buoy: pick.id, faceFt: r1(face), label: 'buoy-derived' }
      }
    }
  }
  mkdirSync(join(outDir, 'truth', date), { recursive: true })
  writeFileSync(out, `${JSON.stringify(truth, null, 1)}\n`)
  n += 1
}
console.log(`${n} truth files for ${date}`)
