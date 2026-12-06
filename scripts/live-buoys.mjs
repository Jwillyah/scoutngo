/*
 * LIVE SMOKE CHECK: THE DEPLOYED /api/buoy, AS THE PHONE ASKS IT
 * (SIMPLE-5 addendum 5, F2: "Buoys never load", Sandbridge, 6 Dec 8:58 AM).
 * NOT IN THE GATE: it reaches a live host. The orchestrator runs it before a
 * push.
 *
 * Usage:  node scripts/live-buoys.mjs [base]       (base: https://scoutngo.com)
 * Exits:  0 every spot's panel shows readings (or offline: a loud warning, nothing checked);
 *         1 a spot's panel would say anything else.
 *
 * For Virginia Beach, Sandbridge and Norfolk it picks the buoys the Buoys
 * panel asks (src/lib/useBuoyPage.ts: the BUOY_CANDIDATES nearest, by
 * src/core/buoyBoard.ts), POSTs each number to /api/buoy with the phone's 8 s
 * limit, and prints each station's wave height, period, direction, water
 * temperature and the age of the reading, a dash for what the buoy did not
 * send. Then the panel's one state (boardFrom), with the beach's facing.
 *
 * WHAT LEAVES THE MACHINE: buoy numbers, to this app's /api/buoy, and the
 * project's identification and nothing else (CLAUDE.md, Privacy). No spot.
 */
import { boardFrom, buoyAge, nearestSites, onSameWater } from '../src/core/buoyBoard.ts'
import { NDBC_BUOYS } from '../src/data/ndbc.ts'

const UA = 'ScoutNGo (+https://github.com/Jwillyah/scoutngo)'
const BASE = (process.argv[2] ?? 'https://scoutngo.com').replace(/\/$/, '')
const YELLOW = '\x1b[33m', RED = '\x1b[31m', GREEN = '\x1b[32m', OFF = '\x1b[0m'
/* The app's own numbers: src/lib/buoy.ts and src/lib/useBuoyPage.ts (kept equal by tests/buoyBoard.test.ts). */
const WITHIN_KM = 150, SAME_WATER_DEG = 90, CANDIDATES = 6, SHOWN = 3, PHONE_TIMEOUT_MS = 8_000

const SPOTS = [
  { name: 'Virginia Beach', at: { lat: 36.85, lon: -75.98 }, facing: 100 },
  { name: 'Sandbridge', at: { lat: 36.722, lon: -75.927 }, facing: 73 },
  { name: 'Norfolk', at: { lat: 36.85, lon: -76.29 }, facing: null },
]

async function ask(id) {
  const t0 = Date.now()
  try {
    const r = await fetch(`${BASE}/api/buoy`, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': UA }, body: JSON.stringify({ station: id }), signal: AbortSignal.timeout(PHONE_TIMEOUT_MS) })
    const ms = Date.now() - t0
    if (!r.ok) return { answer: 'unreachable', ms, why: `HTTP ${r.status}` }
    const body = await r.json()
    if (body.status === 'ok' && typeof body.waveM === 'number') return { answer: { ok: { id, at: new Date(body.at), waveM: body.waveM, periodS: body.periodS ?? null, fromDeg: body.fromDeg ?? null, water: body.water ?? null } }, ms }
    return { answer: { none: body.message ?? body.status }, ms }
  } catch (e) {
    return { answer: 'unreachable', ms: Date.now() - t0, why: e instanceof Error ? e.message : String(e) }
  }
}

/* Offline, or the site down: say so loudly and check nothing. */
try {
  await fetch(`${BASE}/`, { method: 'HEAD', headers: { 'user-agent': UA }, signal: AbortSignal.timeout(10_000) })
} catch (e) {
  console.log(`${YELLOW}⚠ LIVE BUOY CHECK SKIPPED: ${BASE} did not answer (${e instanceof Error ? e.message : String(e)}). Offline? Nothing was checked.${OFF}`)
  process.exit(0)
}

const now = new Date()
const dash = (v, f) => (v === null || v === undefined ? '—' : f(v))
const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']
const compass = (d) => COMPASS[Math.round((((d % 360) + 360) % 360) / 22.5) % 16]
let bad = 0
console.log(`Live buoys through ${BASE}/api/buoy, ${now.toISOString()}`)
for (const spot of SPOTS) {
  const sites = nearestSites(NDBC_BUOYS, spot.at, CANDIDATES, null, WITHIN_KM, SAME_WATER_DEG)
  const got = await Promise.all(sites.map((s) => ask(s.id)))
  console.log(`\n${spot.name} (facing ${spot.facing ?? 'unknown'})`)
  got.forEach((g, i) => {
    const s = sites[i]
    const water = onSameWater(spot.at, s.at, spot.facing, SAME_WATER_DEG) ? '' : '  [other water: not shown]'
    if (g.answer === 'unreachable') console.log(`  ${s.id} ${s.km.toFixed(0)} km  no answer in ${g.ms} ms (${g.why})${water}`)
    else if ('none' in g.answer) console.log(`  ${s.id} ${s.km.toFixed(0)} km  answered (${g.ms} ms): ${g.answer.none}${water}`)
    else {
      const r = g.answer.ok
      const w = r.water
      console.log(
        `  ${s.id} ${s.km.toFixed(0)} km  waves ${r.waveM.toFixed(1)} m · period ${dash(r.periodS, (p) => `${Math.round(p)} s`)} · from ${dash(r.fromDeg, compass)} · water ${dash(w, (x) => `${x.c.toFixed(1)} °C (${buoyAge(new Date(x.at), now)})`)} · read ${r.at.toISOString()}, ${buoyAge(r.at, now)}  (${g.ms} ms)${water}`,
      )
    }
  })
  const board = boardFrom(
    got.map((g) => g.answer),
    false,
    (ok) => ok.filter((r) => onSameWater(spot.at, sites.find((s) => s.id === r.id).at, spot.facing, SAME_WATER_DEG)).slice(0, SHOWN),
  )
  const shown = board.kind === 'data' ? board.readings.map((r) => r.id).join(', ') : board.kind === 'none' ? board.reason : ''
  const okay = board.kind === 'data'
  if (!okay) bad += 1
  console.log(`  ${okay ? GREEN : RED}panel: ${board.kind}${shown === '' ? '' : ` (${shown})`}${OFF}`)
}
console.log(bad === 0 ? `\n${GREEN}✓ every spot's buoy panel shows readings${OFF}` : `\n${RED}✗ ${bad} spot(s) would not show buoy readings${OFF}`)
process.exit(bad === 0 ? 0 : 1)
