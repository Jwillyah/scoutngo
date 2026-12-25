#!/usr/bin/env node
/*
 * TIDES-1 3 (offline, run by hand): NOAA's own 14-day high/low predictions
 * (metres, MSL, GMT) and its harmonic constants for the validation stations,
 * saved as test fixtures so the EOT20 check and the predictor check never
 * reach a live host in the gate. Asks with the house User-Agent only.
 *
 *   node scripts/tides/fetch-noaa-validation.mjs 20261225 20270107
 */
import { writeFileSync, mkdirSync } from 'node:fs'

export const VALIDATION_STATIONS = [
  { id: '8638610', name: 'Sewells Point', kind: 'bay' },
  { id: '8638863', name: 'CBBT', kind: 'bay mouth' },
  { id: '8651370', name: 'Duck', kind: 'open' },
  { id: '8652587', name: 'Oregon Inlet Marina', kind: 'inlet' },
  { id: '8654467', name: 'Hatteras', kind: 'inlet' },
  { id: '8658163', name: 'Wrightsville Beach', kind: 'open' },
  { id: '8722670', name: 'Lake Worth Pier', kind: 'open' },
  { id: '9755371', name: 'San Juan', kind: 'harbour' },
]
const UA = 'ScoutNGo (+https://github.com/Jwillyah/scoutngo)'
const [begin = '20261225', end = '20270107'] = process.argv.slice(2)
const OUT = 'tests/fixtures/tides'
mkdirSync(OUT, { recursive: true })

async function json(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA } })
  if (!r.ok) throw new Error(`${r.status} ${url}`)
  return r.json()
}
const out = { begin, end, datum: 'MSL', units: 'metric', timeZone: 'GMT', stations: [] }
for (const s of VALIDATION_STATIONS) {
  const p = new URLSearchParams({ product: 'predictions', application: 'ScoutNGo', begin_date: begin, end_date: end, datum: 'MSL', station: s.id, time_zone: 'gmt', units: 'metric', interval: 'hilo', format: 'json' })
  const hilo = await json(`https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?${p}`)
  const meta = await json(`https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations/${s.id}.json`)
  const harcon = await json(`https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations/${s.id}/harcon.json?units=metric`)
  const st = meta.stations?.[0]
  out.stations.push({
    ...s,
    lat: st?.lat ?? null,
    lon: st?.lng ?? null,
    turns: (hilo.predictions ?? []).map((x) => ({ t: x.t.replace(' ', 'T') + 'Z', m: Number(x.v), kind: x.type === 'H' ? 'high' : 'low' })),
    harcon: (harcon.HarmonicConstituents ?? []).filter((c) => c.amplitude > 0).map((c) => ({ name: c.name, amp: c.amplitude, phaseGmt: c.phase_GMT, speed: c.speed })),
  })
  console.log(s.name, out.stations.at(-1).turns.length, 'turns', out.stations.at(-1).harcon.length, 'constituents', st?.lat, st?.lng, hilo.error?.message ?? '')
}
writeFileSync(`${OUT}/noaa-validation-${begin}-${end}.json`, JSON.stringify(out) + '\n')
