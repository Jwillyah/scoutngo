/*
 * HOW FAST THE HOME OPENS, COLD AND WARM (Batch SIMPLE-6, H7 step 1).
 *
 * Usage, under the browser lock, behind the gate's server and proxy:
 *   SCOUTNGO_GATE_GZIP=1 node scripts/gate/server.mjs &
 *       (the built dist/ on :5180, gzipped as Vercel sends it; fixtures on :5181)
 *   SCOUTNGO_APP=http://127.0.0.1:5180 SCOUTNGO_PROXY=http://127.0.0.1:5181 \
 *     node scripts/measure-home-speed.mjs [label]
 * Writes: measurements/<date>-home-speed.md (a run with a label adds a section
 * under that label, so a before and an after sit in one file).
 *
 * The phone: Chromium at 390 x 844 (Pixel 7 profile), CPU throttled 4x
 * (Emulation.setCPUThrottlingRate; DevTools' "mid-tier mobile", the stand-in
 * for a mid Android). The network: Lighthouse's mobile "slow 4G" as DevTools
 * applies it (Network.emulateNetworkConditions): 562.5 ms added to each
 * request, 1474.56 kbit/s down, 675 kbit/s up. Every request is answered by
 * the gate's fixtures on this machine, so the network in these numbers is
 * the emulated one and nothing else. No service worker (the gate's server
 * answers /sw.js 404): the warm open is the HTTP cache and saved data, not
 * the worker's shell.
 *
 *   cold          a new browser context: no storage, no HTTP cache, no saved
 *                 home (the audit kit and the spot are seeded, as the gate does)
 *   warm          the same context opened again: the HTTP cache and what the
 *                 first open saved on the phone (scoutngo.homeSnapshot.v1)
 *
 *   first paint   the browser's first-contentful-paint (PerformanceObserver)
 *   first number  the first moment a home tile that is not loading shows a
 *                 digit (the Weather tile's temperature, or any tile's value),
 *                 seen by a MutationObserver in the page
 *   all tiles     the first moment every home tile is drawn: at least one
 *                 Weather tile and three others, none data-loading, no
 *                 skeleton bar (.hskel) left in any
 *   requests, KB  every request the page made from the navigation until the
 *                 network had been quiet for 2 s (cap 30 s), from the
 *                 DevTools protocol (encodedDataLength: bytes on the wire)
 *
 * Times are from the navigation's start (the page's time origin, native
 * performance.now). The fixtures' week is set by moving Date alone (an init
 * script, `shiftDate`), NOT Playwright's page.clock: that clock replaces
 * performance.now and Event.timeStamp too and keeps counting across
 * navigations, so on 6 Dec the first version read the warm open's first
 * number as 30.7 s when the tiles were on screen inside 1 s (a probe's
 * screenshots). The script fails loudly when a number was never seen.
 *
 * Batch SIMPLE-7, H7: /api/home's answer is stamped on the page's clock too
 * (scripts/gate/homeSpeedProbe.mjs shiftHomeAnswer). Before that, the moved
 * Date made the app drop every boot answer as stamped in the future, and the
 * cold runs of 6-7 Dec timed a home that asked Open-Meteo again after its
 * code came down (measurements/2026-12-07-home-speed.md, the SIMPLE-7 sections).
 */
import { mkdirSync, readFileSync, readdirSync, existsSync, appendFileSync, writeFileSync } from 'node:fs'
import { loadavg } from 'node:os'
import { gzipSync } from 'node:zlib'
import { chromium } from './gate/playwright.mjs'
import { CLOCK, CPU, NET, speedPhone } from './gate/homeSpeedProbe.mjs'
import { ensureApp, findChrome, APP_ORIGIN } from './preflight.mjs'

const RUNS = Number(process.env.RUNS ?? 3)
const LABEL = process.argv[2] ?? 'run'
/* The repo, whatever the working directory; dist/ as the gate's server serves it (SCOUTNGO_GATE_DIST, else dist/). */
const ROOT = new URL('..', import.meta.url).pathname
const DIST = process.env.SCOUTNGO_GATE_DIST ?? `${ROOT}dist`

if (process.env.SCOUTNGO_PROXY === undefined) {
  console.error('HOME SPEED ABORTED: SCOUTNGO_PROXY is not set; run behind the gate server (see the head of this file), never a live host')
  process.exit(1)
}
await ensureApp({ start: false })
/* Vercel sends JS and CSS compressed; the gate's server does so only with SCOUTNGO_GATE_GZIP=1. Refuse to time uncompressed code as if it were the site. */
const probeJs = /src="(\/assets\/[^"]+\.js)"/.exec(await (await fetch(`${APP_ORIGIN}/`)).text())?.[1]
const enc = probeJs === undefined ? null : (await fetch(`${APP_ORIGIN}${probeJs}`, { headers: { 'accept-encoding': 'gzip' } })).headers.get('content-encoding')
if (enc !== 'gzip') {
  console.error(`HOME SPEED ABORTED: ${APP_ORIGIN} sends ${probeJs ?? 'its JS'} uncompressed (content-encoding ${enc}); start the gate server with SCOUTNGO_GATE_GZIP=1`)
  process.exit(1)
}

/* The phone, the network, the marks and one open: scripts/gate/homeSpeedProbe.mjs (shared with the gate's budget, scripts/audit-speed.mjs). */

const browser = await chromium.launch({ executablePath: findChrome() })
const cold = []
const warm = []
try {
  for (let run = 0; run < RUNS; run += 1) {
    const { ctx, open } = await speedPhone(browser)
    const c = await open()
    cold.push(c)
    const w = await open()
    warm.push(w)
    await ctx.close()
    const f = (v) => (v === null ? 'NEVER' : `${Math.round(v)} ms`)
    console.log(`run ${run + 1}: cold paint ${f(c.fcp)}, number ${f(c.firstNumber)}, tiles ${f(c.allTiles)}, ${c.requests} req ${Math.round(c.kb)} KB | warm paint ${f(w.fcp)}, number ${f(w.firstNumber)}, tiles ${f(w.allTiles)}, ${w.requests} req (${w.cached} cache) ${Math.round(w.kb)} KB`)
  }
} finally {
  await browser.close()
}

const never = [...cold, ...warm].filter((r) => r.fcp === null || r.firstNumber === null)
if (never.length > 0) {
  console.error(`HOME SPEED PROBLEMS: ${never.length} open(s) never showed a first paint or a first number; nothing written`)
  process.exit(1)
}

/* JS on disk, gzip (node zlib, level 9), and which of it the cold home asked for. */
const assets = existsSync(`${DIST}/assets`) ? readdirSync(`${DIST}/assets`).filter((f) => f.endsWith('.js')) : []
const gz = new Map(assets.map((f) => [f, gzipSync(readFileSync(`${DIST}/assets/${f}`), { level: 9 }).length / 1024]))
if (assets.length === 0) {
  console.error(`HOME SPEED PROBLEMS: no JS in ${DIST}/assets to size`)
  process.exit(1)
}
const homeJs = [...new Set(cold[0].list.filter((r) => /\/assets\/[^/]+\.js$/.test(r.url)).map((r) => r.url.split('/').pop()))]
const homeJsKb = homeJs.reduce((a, f) => a + (gz.get(f) ?? 0), 0)
/* The JS the home could not draw its first number without: every script asked before that moment, cold run 1. */
const c0 = cold[0].list[0]?.t ?? 0
const bootJs = [...new Set(cold[0].list.filter((r) => /\/assets\/[^/]+\.js$/.test(r.url) && (r.t - c0) * 1000 <= cold[0].firstNumber).map((r) => r.url.split('/').pop()))]
const bootJsKb = bootJs.reduce((a, f) => a + (gz.get(f) ?? 0), 0)
const bootCss = cold[0].list.filter((r) => /\/assets\/[^/]+\.css$/.test(r.url) && (r.t - c0) * 1000 <= cold[0].firstNumber).reduce((a, r) => a + (r.bytes ?? 0) / 1024, 0)
const allJsKb = [...gz.values()].reduce((a, b) => a + b, 0)

const med = (a) => {
  const s = a.filter((v) => v !== null).sort((x, y) => x - y)
  return s.length === 0 ? 'never' : Math.round(s[Math.floor(s.length / 2)])
}
const worst = (a) => (a.some((v) => v === null) ? 'never' : Math.round(Math.max(...a)))
const COUNTS = ['kb', 'requests', 'network', 'cached', 'beforeTiles', 'kbBeforeTiles']
const row = (name, list, key, digits = 0) => `| ${name} | ${list.map((r) => (r[key] === null ? 'never' : (+r[key]).toFixed(digits))).join(', ')} | ${COUNTS.includes(key) ? Math.round(list.reduce((a, r) => a + r[key], 0) / list.length) : med(list.map((r) => r[key]))} | ${COUNTS.includes(key) ? '' : worst(list.map((r) => r[key]))} |`

const hosts = (list) => {
  const by = new Map()
  for (const r of list) {
    const h = r.url.split('/')[0]
    by.set(h, (by.get(h) ?? 0) + 1)
  }
  return [...by.entries()].sort((a, b) => b[1] - a[1]).map(([h, n]) => `${h} ${n}`).join(', ')
}
const relTimes = (list) => {
  const t0 = list[0]?.t ?? 0
  return list.map((r) => `- ${Math.round((r.t - t0) * 1000)} ms · ${r.type} · ${r.url}${r.cached ? ' (cache)' : ''}${r.failed ? ` (failed: ${r.failed})` : ''}${r.status === undefined ? " · unfinished" : ` · ${r.status}`}${r.bytes === undefined ? "" : ` · ${(r.bytes / 1024).toFixed(1)} KB`}`).join('\n')
}

const date = new Date().toISOString().slice(0, 10)
const file = `${ROOT}measurements/${date}-home-speed.md`
mkdirSync(`${ROOT}measurements`, { recursive: true })
if (!existsSync(file)) {
  writeFileSync(
    file,
    `# How fast the home opens (Batch SIMPLE-6, H7)

Written by scripts/measure-home-speed.mjs. Each section is one labelled run.
The phone: Chromium, 390 x 844 (Pixel 7 profile), CPU throttled ${CPU}x. The network: Lighthouse mobile slow 4G as DevTools applies it, ${NET.latencyMs} ms per request, ${NET.downKbps} kbit/s down, ${NET.upKbps} kbit/s up (Network.emulateNetworkConditions). JS, CSS and HTML gzipped as Vercel sends them (the gate server with SCOUTNGO_GATE_GZIP=1). Every request answered by the gate's fixtures on this machine; no service worker (the gate's server has none). Spot: Virginia Beach Fishing Pier. Page clock (Date only, shifted): ${CLOCK.toISOString()} at the first open.
Times in ms from the navigation's start. Cold: a new context (no storage, no HTTP cache). Warm: the same context opened again (HTTP cache, saved home).
`,
  )
}
appendFileSync(
  file,
  `
## ${LABEL}

Run: ${new Date().toISOString()}, ${RUNS} runs, app ${APP_ORIGIN} serving ${DIST.replace(ROOT, '')} (build ${/scoutngo-build" content="([^"]*)"/.exec(readFileSync(`${DIST}/index.html`, 'utf8'))?.[1] ?? '?'}), machine load (1 min) at the end ${loadavg()[0].toFixed(1)}.

| what | each run | median (mean for counts) | worst |
|---|---|---|---|
${row('cold · first paint (ms)', cold, 'fcp')}
${row('cold · first number on home (ms)', cold, 'firstNumber')}
${row('cold · all tiles drawn (ms)', cold, 'allTiles')}
${row('cold · requests', cold, 'requests')}
${row('cold · KB on the wire', cold, 'kb', 1)}
${row('cold · requests asked before all tiles drawn', cold, 'beforeTiles')}
${row('cold · KB of those', cold, 'kbBeforeTiles', 1)}
${row('warm · first paint (ms)', warm, 'fcp')}
${row('warm · first number on home (ms)', warm, 'firstNumber')}
${row('warm · all tiles drawn (ms)', warm, 'allTiles')}
${row('warm · requests', warm, 'requests')}
${row('warm · of them from the HTTP cache (0 bytes on the wire)', warm, 'cached')}
${row('warm · KB on the wire', warm, 'kb', 1)}

JS asked before the first number (cold run 1), the home's boot JS: ${bootJs.length} files, ${bootJsKb.toFixed(1)} KB gzip; the largest ${bootJs.map((f) => [f, gz.get(f) ?? 0]).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([f, k]) => `${f} ${k.toFixed(1)}`).join(', ')}. CSS before it: ${bootCss.toFixed(1)} KB on the wire.
JS the cold home asked for until the network was quiet (pages' code and idle work included): ${homeJs.length} files, ${homeJsKb.toFixed(1)} KB gzip (${homeJs.map((f) => `${f} ${(gz.get(f) ?? 0).toFixed(1)}`).join(', ')}).
All JS in dist/assets: ${assets.length} files, ${allJsKb.toFixed(1)} KB gzip. The ten largest: ${[...gz.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([f, k]) => `${f} ${k.toFixed(1)}`).join(', ')}.

Cold run 1, requests by host: ${hosts(cold[0].list)}.
Warm run 1, requests by host: ${hosts(warm[0].list)}.

<details><summary>Cold run 1, every request (ms after the first)</summary>

${relTimes(cold[0].list)}

</details>

<details><summary>Warm run 1, every request (ms after the first)</summary>

${relTimes(warm[0].list)}

</details>
`,
)
console.log(`wrote ${file} (${LABEL})`)
