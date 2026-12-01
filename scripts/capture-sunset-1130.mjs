/*
 * THE 30 NOV INLAND SUNSET, KEPT FOR REPLAY (Batch SIMPLE-4, 3.2), and the
 * wind by height for 14 and 15 Nov beside the files scripts/capture-sunset-1114-1115.mjs kept.
 *
 * Usage:  node scripts/capture-sunset-1130.mjs
 * Writes: tests/data/sunset-2026-11-30-vb-inland/{paths.json,goes-<stage>.json,metars.txt,profile.json}
 *         tests/data/sunset-2026-11-1{4,5}-vb-inland/profile.json
 *
 * 30 Nov: called Likely from KNTU's 2:56 PM report (BKN049), 1.5 h old; a
 * windy day, the deck blew through and the sky at the sunset was scattered.
 * The same rebuild as the 14 and 15 Nov captures, with two differences:
 *   goes       each stage's frame read the way the app reads it before an
 *              event (src/lib/goesNowcast.ts fetchSatRead): carried to the
 *              event by the 500 hPa wind at the event hour. The drift is in
 *              the file. (The 14/15 Nov files were read without drift.)
 *   profile    Open-Meteo's pressure levels for the app's own question
 *              (src/lib/skyObsData.ts profileUrl): the wind by height a
 *              reported deck moves with (src/core/deckMotion.ts).
 * Every archive is a public one; the place is a city-level point (36.80,
 * -76.10). The only identification sent is the app's User-Agent.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { getPosition, getTimes } from 'suncalc'
import { firePathsUrl } from '../src/lib/skyFireData.ts'
import { satSamples } from '../src/lib/goesNowcast.ts'
import { advectKm } from '../src/core/goesNowcast.ts'
import { profileUrl } from '../src/lib/skyObsData.ts'

const VB = { lat: 36.8, lon: -76.1 }
const UA = 'ScoutNGo (+https://github.com/Jwillyah/scoutngo)'
const HEAD = { headers: { 'user-agent': UA } }
const STAGES = { 'T-90': 90, 'T-60': 60, 'T-30': 30 }
const archive = (u) => {
  const url = new URL(u)
  url.host = 'historical-forecast-api.open-meteo.com'
  return url
}
/* satSamples asks its tiles with the fetch it is given: the app's User-Agent, nothing else. */
const uaFetch = (input, init = {}) => fetch(input, { ...init, headers: { ...(init.headers ?? {}), 'user-agent': UA } })

async function profile(date, dir) {
  const url = archive(profileUrl(VB, date))
  const r = await fetch(url, HEAD)
  const payload = await r.json()
  if (!r.ok) throw new Error(`${date}: profile ${r.status} ${JSON.stringify(payload).slice(0, 200)}`)
  writeFileSync(`${dir}/profile.json`, JSON.stringify({ date, venue: VB, source: url.toString(), fetched: new Date().toISOString(), payload }, null, 1))
  return payload
}

for (const d of ['2026-11-14', '2026-11-15']) await profile(d, `tests/data/sunset-${d}-vb-inland`)

const date = '2026-11-30'
const dir = `tests/data/sunset-${date}-vb-inland`
mkdirSync(dir, { recursive: true })
const event = getTimes(new Date(`${date}T17:00:00Z`), VB.lat, VB.lon).sunset
const az = getPosition(event, VB.lat, VB.lon).azimuth
const url = archive(firePathsUrl(VB, az, date))
const r = await fetch(url, HEAD)
const payload = await r.json()
if (!r.ok) throw new Error(`${date}: Open-Meteo archive ${r.status} ${JSON.stringify(payload).slice(0, 200)}`)
writeFileSync(`${dir}/paths.json`, JSON.stringify({ date, venue: VB, event: event.toISOString(), azimuthDeg: az, source: url.toString(), fetched: new Date().toISOString(), payload }, null, 1))
const prof = await profile(date, dir)
const air = await (await fetch(`https://historical-forecast-api.open-meteo.com/v1/forecast?latitude=${VB.lat}&longitude=${VB.lon}&hourly=temperature_2m,wind_speed_500hPa,wind_direction_500hPa&wind_speed_unit=ms&start_date=${date}&end_date=${date}&timezone=GMT`, HEAD)).json()
const hourOf = (t) => air.hourly.time.indexOf(new Date(Math.round(t.getTime() / 3_600_000) * 3_600_000).toISOString().slice(0, 13) + ':00')
const he = hourOf(event)
const wind = { mps: air.hourly.wind_speed_500hPa[he], fromDeg: air.hourly.wind_direction_500hPa[he] }
for (const [stage, min] of Object.entries(STAGES)) {
  const at = new Date(event.getTime() - min * 60_000)
  const frame = new Date(Math.floor(at.getTime() / 600_000) * 600_000)
  const hour = air.hourly.time.indexOf(frame.toISOString().slice(0, 13) + ':00')
  const airC = hour < 0 ? null : air.hourly.temperature_2m[hour]
  const drift = advectKm(wind.mps, wind.fromDeg, event.getTime() - frame.getTime())
  const samples = await satSamples(VB, az, frame, drift, uaFetch)
  writeFileSync(`${dir}/goes-${stage}.json`, JSON.stringify({ stage, frame: frame.toISOString(), airC, wind500: wind, drift, samples }, null, 1))
  console.log(date, stage, frame.toISOString(), samples === null ? 'no satellite read' : `${samples.filter((s) => s.c !== null).length} samples`, `air ${airC}`, `drift ${drift.eastKm.toFixed(0)} km E ${drift.northKm.toFixed(0)} km N`)
}
const obs = await (await fetch(`https://api.weather.gov/stations/KNTU/observations?start=${date}T17:00:00Z&end=${date}T23:59:00Z`, { headers: { 'user-agent': UA, accept: 'application/geo+json' } })).json()
const lines = (obs.features ?? []).map((f) => `${f.properties.timestamp} ${f.properties.rawMessage ?? ''}`.trim()).sort()
writeFileSync(`${dir}/metars.txt`, lines.join('\n') + '\n')
console.log(date, `sunset ${event.toISOString()}`, `az ${az.toFixed(1)}`, `${lines.length} KNTU reports`, `profile hours ${prof.hourly?.time?.length ?? 0}`)
process.exit(0)
