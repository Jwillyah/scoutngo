/*
 * FIFTY PHONES BEHIND ONE ADDRESS, LIVE (Batch SIMPLE-7, S2.1). NOT in the
 * gate (nothing there reaches a live host, docs/gate.md); run by hand after a
 * deploy. Offline, it says so loudly and exits 0.
 *
 * A carrier puts thousands of phones behind one shared address (CGNAT), and
 * Open-Meteo's free limit is per address. This machine is that one address:
 * it opens the app fifty times at once in one 0.05° square, each "phone"
 * sending what the app's first draw sends (src/lib/homeBoot.ts: /api/home;
 * the briefing's wind through the forecast cache, built by the app's own
 * builders, src/lib/tideSheetData.ts briefWindUrl and src/lib/weatherStore.ts
 * edgeUrl), then fifty more a few seconds later. It counts what the CDN
 * answered from its cache (x-vercel-cache HIT or STALE) and what went on to
 * Open-Meteo (MISS), and fails on any refusal or any answer that is not 200.
 *
 * Usage:  node scripts/live-cellular-50.mjs [base, default https://scoutngo.com] [label]
 * Writes: measurements/<today>-cellular-50[-label].md
 *
 * Judged on the second fifty: the CDN does not collapse requests that arrive
 * together before its first answer is kept (7 Dec: all fifty of a cold burst
 * went on to Open-Meteo), so the first burst is reported, not judged.
 * Sends nothing about the user: a fixed square (Norfolk), and only
 * `User-Agent: ScoutNGo (+https://github.com/Jwillyah/scoutngo)`.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { briefWindUrl } from '../src/lib/tideSheetData.ts'
import { edgeUrl, snapEdge } from '../src/lib/weatherStore.ts'

const BASE = (process.argv[2] ?? 'https://scoutngo.com').replace(/\/$/, '')
const LABEL = process.argv[3] ?? ''
const UA = 'ScoutNGo (+https://github.com/Jwillyah/scoutngo)'
const PHONES = 50
const SPOT = { name: 'Norfolk', at: { lat: 36.85, lon: -76.29 } }

const now = new Date()
const hr = now.toISOString().slice(0, 13)
const cell = { lat: snapEdge(SPOT.at.lat), lon: snapEdge(SPOT.at.lon) }
const asks = {
  home: `${BASE}/api/home?lat=${cell.lat}&lon=${cell.lon}&hr=${hr}`,
  wind: `${BASE}${edgeUrl(briefWindUrl(SPOT.at), now, '/api/forecast')}`,
}

try {
  await fetch(`${BASE}/`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10_000) })
} catch (e) {
  console.log(`\n!!! LIVE CELLULAR TEST SKIPPED: offline (${e?.cause?.code ?? e?.message ?? e}). Nothing was checked.\n`)
  process.exit(0)
}

async function one(name, url) {
  const t0 = performance.now()
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20_000) })
    const body = await r.text()
    return { name, status: r.status, cache: r.headers.get('x-vercel-cache') ?? '-', ms: Math.round(performance.now() - t0), bytes: body.length }
  } catch (e) {
    return { name, status: 'failed', cache: '-', ms: Math.round(performance.now() - t0), bytes: 0, error: String(e?.cause?.code ?? e?.message ?? e) }
  }
}
const burst = () => Promise.all(Array.from({ length: PHONES }, () => Promise.all(Object.entries(asks).map(([n, u]) => one(n, u))))).then((x) => x.flat())

const first = await burst()
await new Promise((r) => setTimeout(r, 3000))
const second = await burst()

const problems = []
const rows = []
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
for (const [label, run] of [['first fifty', first], ['fifty more, 3 s later', second]]) {
  for (const name of Object.keys(asks)) {
    const got = run.filter((g) => g.name === name)
    const by = (k) => got.filter((g) => g.cache === k).length
    const bad = got.filter((g) => g.status !== 200)
    const refused = got.filter((g) => g.status === 429).length
    rows.push(`| ${label} | ${name} | ${got.length} | ${got.length - bad.length} | ${refused} | ${by('HIT')} | ${by('STALE')} | ${by('MISS')} | ${median(got.map((g) => g.ms))} |`)
    if (got.length !== PHONES) problems.push(`${label} ${name}: ${got.length} answers counted, expected ${PHONES}`)
    if (bad.length > 0) problems.push(`${label} ${name}: ${bad.length} not 200 (${[...new Set(bad.map((b) => b.status + (b.error ? ` ${b.error}` : '')))].join(', ')})`)
  }
}
const misses = [...first, ...second].filter((g) => g.cache === 'MISS').length
const laterMisses = second.filter((g) => g.cache === 'MISS').length
if (laterMisses > 0) problems.push(`${laterMisses} of the second fifty's requests reached Open-Meteo (MISS) after the first answers were kept: the cache is not being shared`)

const out = [
  '# Fifty phones behind one address, live',
  '',
  `Run ${now.toISOString()} · node scripts/live-cellular-50.mjs ${BASE}${LABEL ? ` ${LABEL}` : ''} · ${PHONES} phones at once, then ${PHONES} more 3 s later, all from this one address · square ${cell.lat}, ${cell.lon} (${SPOT.name}) · hour ${hr} · each phone: /api/home and the briefing's wind through /api/forecast (the app's own builders).`,
  '',
  '| burst | request | sent | 200 | 429 | HIT | STALE | MISS | median ms |',
  '|---|---|---|---|---|---|---|---|---|',
  ...rows,
  '',
  `Reached Open-Meteo (MISS): ${misses} of ${PHONES * 2 * Object.keys(asks).length}.`,
  '',
  problems.length === 0 ? 'PROBLEMS: 0' : `PROBLEMS: ${problems.length}\n\n${problems.map((p) => `- ${p}`).join('\n')}`,
  '',
].join('\n')
mkdirSync('measurements', { recursive: true })
const file = `measurements/${now.toISOString().slice(0, 10)}-cellular-50${LABEL ? `-${LABEL}` : ''}.md`
writeFileSync(file, out)
console.log(out)
console.log(`written to ${file}`)
process.exit(problems.length === 0 ? 0 : 1)
