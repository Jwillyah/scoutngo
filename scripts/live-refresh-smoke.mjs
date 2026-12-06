/*
 * THE ONE REFRESH ENGINE AGAINST THE LIVE FEEDS (Batch SIMPLE-5, Section 0.10),
 * at Virginia Beach and Norfolk. Run before a push; NOT in the gate (nothing
 * there reaches a live host, docs/gate.md). Offline it says so, loudly, and
 * exits 0.
 *
 * What it does, with the app's own code (src/lib/freshness.ts and the
 * sources the home registers, src/lib/useBriefing.ts, useSurfSea.ts,
 * useStationObs.ts), in Node, with the real network:
 *   1. open: every source asked; each must answer (status ok) within 60 s;
 *   2. two hours in the background: the clock is moved on 2 h (Date.now
 *      only; the network is real), the app comes back (visibilitychange);
 *   3. reopen: every source must answer again within 60 s with a last-good
 *      time AFTER the return, and must have reached the network for it.
 * The tide table is steady (NOAA predictions, a month at a time): it must
 * hold turns for the next 7 days and be under 12 h old, not be fetched again.
 * The station now needs this app's own /api functions (a relative URL), which
 * Node does not have: it is reported, not judged.
 *
 * Usage:  node scripts/live-refresh-smoke.mjs
 * Sends nothing about the user: the two fixed spots, to the services the app
 * already asks, and only `User-Agent: ScoutNGo (+https://github.com/Jwillyah/scoutngo)`.
 */
const SPOTS = [
  { name: 'Virginia Beach', at: { lat: 36.85, lon: -75.98 } },
  { name: 'Norfolk', at: { lat: 36.85, lon: -76.29 } },
]
const UA = 'ScoutNGo (+https://github.com/Jwillyah/scoutngo)'
const TZ = 'America/New_York'
const H = 3_600_000

/* Offline first: one small request, before anything is judged. */
try {
  await fetch('https://api.open-meteo.com/v1/forecast?latitude=36.85&longitude=-75.98&hourly=temperature_2m&forecast_days=1', { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10_000) })
} catch (e) {
  console.log(`\n!!! LIVE REFRESH SMOKE SKIPPED: offline (${e?.cause?.code ?? e?.message ?? e}). Nothing was checked against the live feeds.\n`)
  process.exit(0)
}

/* A phone's page, enough for the engine: storage, visibility, the events it listens for. */
const store = {}
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => void (store[k] = String(v)), removeItem: (k) => void delete store[k], key: () => null, length: 0 }
const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' })
globalThis.document = doc
globalThis.window = Object.assign(new EventTarget(), { location: { origin: 'http://127.0.0.1' } })
/* The clock, movable: Date.now only. Timers stay real. */
let offset = 0
const realNow = Date.now.bind(Date)
Date.now = () => realNow() + offset

/* Every request: the identity header and nothing else added; counted by host; the app's own /api (relative) refused here. */
const realFetch = globalThis.fetch
const sent = new Map()
globalThis.fetch = async (input, init = {}) => {
  const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  if (href.startsWith('/')) throw new TypeError(`not in Node: this app's own ${href.split('?')[0]}`)
  const host = new URL(href).host
  sent.set(host, (sent.get(host) ?? 0) + 1)
  const headers = new Headers(init.headers ?? {})
  headers.set('User-Agent', UA)
  return realFetch(href, { ...init, headers })
}

const { freshKey, freshTrack, resetFreshness } = await import('../src/lib/freshness.ts')
const { briefKey, briefInputsHeld, watchBriefFire, watchBriefSea, watchBriefTides } = await import('../src/lib/useBriefing.ts')
const { surfSeaKey, watchSurfSea } = await import('../src/lib/useSurfSea.ts')
const { watchStationObs, stationObsFresh } = await import('../src/lib/useStationObs.ts')
const { venueToday } = await import('../src/core/eventDay.ts')
const { zonedTimeToUtc } = await import('../src/core/timezone.ts')
const { fetchStations } = await import('../src/lib/noaa.ts')
const { nearestStations } = await import('../src/core/tide.ts')

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function settled(keys, ms) {
  const t0 = realNow()
  while (realNow() - t0 < ms) {
    const ts = keys.map((k) => freshTrack(k.key))
    if (ts.every((t) => t !== null && (t.status === 'ok' || t.status === 'failed'))) return ts
    await sleep(500)
  }
  return keys.map((k) => freshTrack(k.key))
}
const total = () => [...sent.values()].reduce((a, b) => a + b, 0)

const problems = []
let looked = 0
for (const spot of SPOTS) {
  resetFreshness()
  console.log(`\n### ${spot.name} (${spot.at.lat}, ${spot.at.lon})`)
  const today = venueToday(new Date(Date.now()), TZ)
  const bkey = briefKey(spot.at, today)
  /* The nearest NOAA station, as the home picks it (src/lib/useTide.ts, nearest first). */
  const list = await fetchStations().catch(() => null)
  const stationId = list?.status === 'ok' ? (nearestStations(spot.at, list.stations, 1)[0]?.station.id ?? null) : null
  if (stationId === null) {
    problems.push(`${spot.name}: no NOAA station list (${list?.status ?? 'no answer'})`)
    continue
  }
  const sources = [
    { name: 'forecast + sea (Open-Meteo; NWS when it fails)', key: freshKey('brief-sea', bkey), open: () => watchBriefSea(bkey, spot.at) },
    { name: 'sky lines (Open-Meteo, 20 points)', key: freshKey('brief-fire', bkey), open: () => watchBriefFire(bkey, spot.at, today, TZ) },
    { name: 'surf sea and buoys (Open-Meteo, NDBC)', key: freshKey('surf-sea', surfSeaKey(spot.at)), open: () => watchSurfSea(surfSeaKey(spot.at), spot.at) },
    { name: `tide table (NOAA ${stationId})`, key: freshKey('brief-tides', `${bkey}@${stationId}`), steady: true, open: () => watchBriefTides(bkey, stationId, zonedTimeToUtc(today, '00:00', TZ) ?? new Date()) },
    { name: 'station now (needs the app /api: reported only)', key: stationObsFresh(spot.at), report: true, open: () => watchStationObs(spot.at) },
  ]
  const stops = sources.map((s) => s.open())
  const first = await settled(sources, 60_000)
  for (const [i, s] of sources.entries()) {
    const t = first[i]
    console.log(`  open    ${s.name}: ${t?.status ?? 'never asked'}${t?.dataAt ? ` · last good ${new Date(t.dataAt).toISOString()}` : ''}${t?.failed ? ` · ${t.failed}` : ''}`)
    if (!s.report && t?.status !== 'ok') problems.push(`${spot.name}: ${s.name} did not answer on open (${t?.status}: ${t?.failed})`)
  }
  /* Two hours in the background, then back. */
  doc.visibilityState = 'hidden'
  doc.dispatchEvent(new Event('visibilitychange'))
  offset += 2 * H
  const back = Date.now()
  const before = total()
  doc.visibilityState = 'visible'
  doc.dispatchEvent(new Event('visibilitychange'))
  const again = await settled(sources, 60_000)
  for (const [i, s] of sources.entries()) {
    const t = again[i]
    looked += 1
    const fresh = t?.dataAt != null && t.dataAt >= back
    console.log(`  reopen  ${s.name}: ${t?.status ?? 'never asked'}${t?.dataAt ? ` · last good ${new Date(t.dataAt).toISOString()} (${fresh ? 'after the return' : 'from before'})` : ''}${t?.failed ? ` · ${t.failed}` : ''}`)
    if (s.report) continue
    if (s.steady) {
      const turns = briefInputsHeld(bkey)?.tides ?? []
      const last = turns.length === 0 ? null : turns[turns.length - 1].at.getTime()
      if (last === null || last - Date.now() < 7 * 86_400_000) problems.push(`${spot.name}: the tide table holds no turns 7 days ahead (last ${last === null ? 'none' : new Date(last).toISOString()})`)
      if (t?.dataAt == null || Date.now() - t.dataAt > 12 * H) problems.push(`${spot.name}: the tide table is older than 12 h`)
      continue
    }
    if (t?.status !== 'ok' || !fresh) problems.push(`${spot.name}: ${s.name} has no fresh timestamp after the reopen (${t?.status}${t?.failed ? `: ${t.failed}` : ''})`)
  }
  console.log(`  ${total() - before} live requests on the reopen: ${[...sent].map(([h, n]) => `${h} ${n}`).join(', ')}`)
  if (total() === before) problems.push(`${spot.name}: the reopen reached no network at all`)
  for (const s of stops) s()
}

resetFreshness()
if (looked === 0) {
  console.log('\n=== LIVE REFRESH SMOKE ABORTED: nothing was looked at ===')
  process.exit(2)
}
for (const p of problems) console.log(`      PROBLEM: ${p}`)
console.log(`\n=== LIVE REFRESH PROBLEMS: ${problems.length} (${looked} looks) ===`)
process.exit(problems.length === 0 ? 0 : 1)
