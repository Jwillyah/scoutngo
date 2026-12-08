/*
 * THE SPEED BUDGET (Batch SIMPLE-7, H7): the home's first number, cold and
 * warm, on a slow-4G phone, against the gate's own server and fixtures.
 *
 *   cold  first number on the home <= COLD_BUDGET_MS (median of 3); the target is 2500 ms
 *   warm  first number on the home <= 1000 ms (median of 3)
 *
 * The phone, the network and the marks are scripts/gate/homeSpeedProbe.mjs,
 * the same as scripts/measure-home-speed.mjs (which writes the full report to
 * measurements/). Chromium at 390 x 844, CPU 4x, Lighthouse mobile slow 4G
 * (562.5 ms per request, 1474.56 kbit/s down). The app's code comes gzipped,
 * as Vercel sends it: the page carries the cookie scoutngo_gzip=1, which the
 * gate's server honours (scripts/gate/server.mjs); every other audit is
 * served as before. The fixtures through the proxy stay as the gate sends
 * them (uncompressed): stricter than a phone, never kinder.
 *
 * "First number": the first home tile not loading whose value shows a digit
 * (the Weather tile's temperature, or any tile's value). Cold: a new context,
 * no storage but the seeded spot, no HTTP cache. Warm: the same context
 * opened again (the HTTP cache and the saved home).
 *
 * Usage (the gate runs it): node scripts/audit-speed.mjs
 *   RUNS=3 (default)  how many cold+warm pairs
 */
import { chromium } from './gate/playwright.mjs'
import { median, speedPhone } from './gate/homeSpeedProbe.mjs'
import { ensureApp, findChrome, guardAudit, startWatchdog, APP_ORIGIN } from './preflight.mjs'

/*
 * The batch's target is 2500 ms cold; the home is not there yet (3777 ms on 7 Dec after the station list left the
 * boot code, measurements/2026-12-07-home-speed.md; 3602 ms on 8 Dec after the zone table and the planner's
 * arithmetic left it, 3868 ms on the same machine before, measurements/2026-12-08-home-speed.md, final-speed8).
 * Until it is, the gate holds the line where it stands: a ratchet at the last cold median plus about 10 %,
 * lowered as each cut lands, never raised. The target is printed with every run.
 */
export const COLD_TARGET_MS = 2500
export const COLD_BUDGET_MS = 3960
export const WARM_BUDGET_MS = 1000
const RUNS = Number(process.env.RUNS ?? 3)

guardAudit('speed')
const watchdog = startWatchdog('speed', 600_000)
await ensureApp({ start: false })

/* Pointed at the right thing: the server must send the app's code gzipped to a page with the cookie, or this would time bytes no phone downloads. */
const firstJs = /src="(\/assets\/[^"]+\.js)"/.exec(await (await fetch(`${APP_ORIGIN}/`)).text())?.[1]
const enc = firstJs === undefined ? null : (await fetch(`${APP_ORIGIN}${firstJs}`, { headers: { 'accept-encoding': 'gzip', cookie: 'scoutngo_gzip=1' } })).headers.get('content-encoding')
if (enc !== 'gzip') {
  console.log(`\n=== SPEED AUDIT ABORTED: ${APP_ORIGIN} sends ${firstJs ?? 'its JS'} uncompressed to the budget's cookie (content-encoding ${enc}); scripts/gate/server.mjs honours scoutngo_gzip=1 ===`)
  process.exit(2)
}

let problems = 0
const problem = (line) => {
  problems += 1
  console.log(`PROBLEM: ${line}`)
}

const browser = await chromium.launch({ executablePath: findChrome() })
const cold = []
const warm = []
try {
  for (let run = 0; run < RUNS; run += 1) {
    const { ctx, open } = await speedPhone(browser, { gzipCookie: true })
    const c = await open()
    const w = await open()
    await ctx.close()
    cold.push(c.firstNumber)
    warm.push(w.firstNumber)
    const zipped = c.list.filter((r) => /\/assets\/[^/]+\.js$/.test(r.url))
    const f = (v) => (v === null ? 'NEVER' : `${Math.round(v)} ms`)
    console.log(`run ${run + 1}: cold first paint ${f(c.fcp)}, first number ${f(c.firstNumber)} | warm first number ${f(w.firstNumber)} | cold JS files ${zipped.length}, ${Math.round(c.kb)} KB on the wire`)
  }
} finally {
  await browser.close()
}

const coldMed = median(cold)
const warmMed = median(warm)
if (coldMed === null) problem(`a cold open never showed a number on the home (${cold.map((v) => (v === null ? 'never' : Math.round(v))).join(', ')})`)
else if (coldMed > COLD_BUDGET_MS) problem(`cold first number ${Math.round(coldMed)} ms (median of ${RUNS}: ${cold.map(Math.round).join(', ')}) is over the budget, ${COLD_BUDGET_MS} ms`)
else console.log(`ok: cold first number ${Math.round(coldMed)} ms (median of ${RUNS}: ${cold.map(Math.round).join(', ')}) <= ${COLD_BUDGET_MS} ms; the target is ${COLD_TARGET_MS} ms${coldMed > COLD_TARGET_MS ? ', NOT MET' : ''}`)
if (warmMed === null) problem(`a warm open never showed a number on the home (${warm.map((v) => (v === null ? 'never' : Math.round(v))).join(', ')})`)
else if (warmMed > WARM_BUDGET_MS) problem(`warm first number ${Math.round(warmMed)} ms (median of ${RUNS}: ${warm.map(Math.round).join(', ')}) is over the budget, ${WARM_BUDGET_MS} ms`)
else console.log(`ok: warm first number ${Math.round(warmMed)} ms (median of ${RUNS}: ${warm.map(Math.round).join(', ')}) <= ${WARM_BUDGET_MS} ms`)

watchdog.stop()
console.log(`\n=== SPEED PROBLEMS: ${problems} ===`)
process.exit(problems === 0 ? 0 : 1)
