/*
 * THE WIND LAYER AGAINST THE LIVE FEED, AT VIRGINIA BEACH (Batch SIMPLE-4,
 * Section 2.1). Run before a push; not in the gate (nothing there reaches a
 * live host, docs/gate.md). Offline it says so, loudly, and exits 0.
 *
 * The gate's Open-Meteo stand-in answered every model at every height, so
 * the phone's empty wind field (HRRR at 120 m: null every hour; HRRR at 10 m:
 * null past its run) never reached an audit. This asks Open-Meteo for the
 * block the marker reads at the Virginia Beach pier, through the app's own
 * request and parse (src/lib/useWindViewport.ts blockUrl, parseBlock,
 * fieldAt), for each model and height the bar offers, at now and 60 h on, and
 * fails when a field the map would paint has no point to paint.
 *
 * For HRRR it also prints what HRRR alone says (the request before the fix),
 * read from the same answer, so the before and after are the same data.
 *
 * Usage:  node scripts/smoke-wind-live.mjs
 * Sends nothing about the user: the pier's fixed grid block, and only
 * `User-Agent: ScoutNGo (+https://github.com/Jwillyah/scoutngo)`.
 */
import { blocksFor, sampleField } from '../src/core/windViewport.ts'
import { blockUrl, fieldAt, parseBlock, POINT_STEP } from '../src/lib/useWindViewport.ts'

const PIER = { lat: 36.84, lon: -75.97 }
const UA = { 'User-Agent': 'ScoutNGo (+https://github.com/Jwillyah/scoutngo)' }
const DAYS = 6
const now = new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000)
const later = new Date(now.getTime() + 60 * 3_600_000)
/* The block the pier sits in (the marker's fine grid asks it and its neighbour). */
const block = blocksFor({ south: PIER.lat, west: PIER.lon, north: PIER.lat, east: PIER.lon }, POINT_STEP).find((b) => PIER.lat >= b.south && PIER.lat <= b.south + 4 * POINT_STEP && PIER.lon >= b.west && PIER.lon <= b.west + 4 * POINT_STEP)
if (block === undefined) throw new Error('no grid block holds the pier: the smoke would look at nothing')

async function ask(url) {
  try {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20_000) })
    const body = await r.json().catch(() => null)
    return { ok: r.ok, status: r.status, body, reason: r.ok ? null : (body?.reason ?? `HTTP ${r.status}`) }
  } catch (e) {
    return { ok: false, status: 0, body: null, reason: String(e?.cause?.code ?? e?.message ?? e), network: true }
  }
}

/* What HRRR alone says in a two-model answer: its suffixed names, renamed plain (the request before the fix). */
const hrrrAlone = (payload) => (Array.isArray(payload) ? payload : [payload]).map((p) => ({ hourly: Object.fromEntries(Object.entries(p.hourly ?? {}).filter(([k]) => k === 'time' || k.endsWith('_gfs_hrrr')).map(([k, v]) => [k.replace(/_gfs_hrrr$/, ''), v])) }))

const painted = (series, at) => {
  const f = fieldAt(series, POINT_STEP, at)
  const cells = f === null ? 0 : f.cells.filter((c) => c !== null).length
  const s = f === null ? null : sampleField(f, PIER.lat, PIER.lon)
  return { cells, atPier: s === null ? null : Math.round(Math.hypot(s.u, s.v) * 19.438) / 10 }
}

const problems = []
let looked = 0
for (const [model, level] of [['blend', '10m'], ['blend', '120m'], ['hrrr', '10m'], ['hrrr', '120m'], ['ecmwf', '10m'], ['ecmwf', '120m']]) {
  const url = blockUrl(block.points, model, DAYS, level)
  const r = await ask(url)
  if (r.network) {
    console.log(`\n!!! WIND LIVE SMOKE SKIPPED: offline (${r.reason}). Nothing was checked against the live feed.\n`)
    process.exit(0)
  }
  if (!r.ok) {
    problems.push(`${model} ${level}: Open-Meteo answered ${r.status} (${r.reason})`)
    continue
  }
  const series = parseBlock(r.body, block.points, level)
  const filled = series.reduce((n, p) => n + (p.filled ?? 0), 0)
  for (const [when, at] of [['now', now], ['+60 h', later]]) {
    looked += 1
    const p = painted(series, at)
    let line = `${model.padEnd(5)} ${level.padEnd(4)} ${when.padEnd(5)}: ${p.cells} of ${block.points.length} points painted, ${p.atPier ?? '—'} kt at the pier`
    if (model === 'hrrr') {
      const alone = painted(parseBlock(hrrrAlone(r.body), block.points, level), at)
      line += `   (HRRR alone, before the fix: ${alone.cells} painted)`
    }
    console.log(line + (filled > 0 && when === 'now' ? `   [${filled} point-hours from the blend]` : ''))
    if (p.cells === 0) problems.push(`${model} ${level} at ${when}: the field the map paints is empty`)
  }
}
if (looked === 0) {
  console.log('=== WIND LIVE SMOKE ABORTED: nothing was looked at ===')
  process.exit(2)
}
for (const p of problems) console.log('  PROBLEM: ' + p)
console.log(`\n=== WIND LIVE PROBLEMS: ${problems.length} ===`)
process.exit(problems.length === 0 ? 0 : 1)
