/*
 * THE BROWSER AUDITS, SIDE BY SIDE, AGAINST ONE BUILT SERVER AND NO NETWORK.
 *
 * Usage:  node scripts/gate/run-audits.mjs [name ...]     (the gate runs it with none: all)
 * Env:    SCOUTNGO_APP, SCOUTNGO_CDP, SCOUTNGO_PROXY   set by .githooks/pre-commit
 *         SCOUTNGO_GATE_JOBS                         how many at once (default 4)
 *         SCOUTNGO_OUT                               where the logs go
 *
 * WHY. Run one after another against a dev server and live services, the
 * audits took about half an hour a commit (measurements/2026-11-01-gate-time.md),
 * and the 3D one failed whenever the real imagery was slow. Each audit has
 * its own browser context or its own WebKit, so they do not share storage,
 * and every one of them now gets the same fixed answers from the fixture
 * proxy, so running them together changes nothing they look at.
 *
 * LONGEST FIRST, by last run's times, so the tail is short.
 *
 * THE TIMED LANE: the gesture audit times flicks, the projection audit frames,
 * the reachability audit waits on scrolls settling and the service worker
 * audit on a worker taking over. They run one after another in a lane of
 * their own, on a Chrome of their own at normal priority, beside the rest,
 * which run under nice.
 *
 * EVERY AUDIT RUNS, even after one fails, and every failure is printed with
 * the tail of its log: one gate run says everything that is wrong. Then the
 * network guard reads the proxy's ledger (scripts/audit-network-guard.mjs).
 */
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const RED = '\x1b[31m', GREEN = '\x1b[32m', YELLOW = '\x1b[33m', DIM = '\x1b[2m', OFF = '\x1b[0m'
const OUT = process.env.SCOUTNGO_OUT ?? tmpdir()
const JOBS = Math.max(1, Number(process.env.SCOUTNGO_GATE_JOBS ?? 6))
/* How long each took last time on this machine, so the longest start first. */
const TIMES = join(tmpdir(), 'scoutngo-audit-times.json')

/** In the gate's order. `summary` picks the line printed on a pass; `pattern` the lines shown first on a failure. */
export const AUDITS = [
  { name: 'reachability', script: 'audit-reachability.mjs', summary: /TOTAL PROBLEMS/, pattern: /PROBLEM|TOTAL|ABORTED/, alone: true, timing: true },
  { name: 'label collision', script: 'audit-labels.mjs', summary: /LABEL PROBLEMS/, pattern: /FAIL|LABEL PROBLEMS|over |ABORTED/ },
  { name: 'gesture', script: 'audit-gestures.mjs', summary: /GESTURE PROBLEMS/, alone: true, quiet: true, timing: true },
  { name: 'standalone', script: 'audit-standalone.mjs', summary: /STANDALONE PROBLEMS/ },
  { name: 'viewfinder', script: 'audit-viewfinder.mjs', summary: /VIEWFINDER PROBLEMS/ },
  { name: 'fly', script: 'audit-fly.mjs', summary: /FLY PROBLEMS/ },
  { name: 'buildings', script: 'audit-buildings.mjs', summary: /BUILDINGS PROBLEMS/, timing: true },
  { name: 'ground seams', script: 'audit-ground-seams.mjs', summary: /GROUND SEAMS PROBLEMS/ },
  { name: 'water coast', script: 'audit-water-coast.mjs', summary: /WATER COAST PROBLEMS/ },
  { name: '3d buildings', script: 'audit-buildings-3d.mjs', summary: /3D BUILDINGS PROBLEMS/ },
  { name: 'sky fire', script: 'audit-skyfire.mjs', summary: /SKY FIRE PROBLEMS/ },
  { name: 'terrain decode', script: 'audit-terrain-decode.mjs', summary: /TERRAIN DECODE PROBLEMS/ },
  { name: 'special light', script: 'audit-special.mjs', summary: /SPECIAL LIGHT PROBLEMS/ },
  { name: 'briefing', script: 'audit-briefing.mjs', summary: /BRIEFING PROBLEMS/ },
  { name: 'pages', script: 'audit-pages.mjs', summary: /PAGES PROBLEMS/ },
  /* Batch SIMPLE-2, Section 1: the tap-in page skeleton, on the Tide page, at every size and standalone. */
  { name: 'tap in', script: 'audit-tapin.mjs', summary: /TAP IN PROBLEMS/ },
  /* Batch SIMPLE-2, Section 4: the Sky page on the skeleton, Now · Tonight · Sunrise · Night and the Viewfinder, at every size and standalone. */
  { name: 'sky page', script: 'audit-sky.mjs', summary: /SKY PAGE PROBLEMS/ },
  { name: 'best sky', script: 'audit-bestsky.mjs', summary: /BEST SKY PROBLEMS/ },
  /* Batch Polish, Section 3: the home never scrolls, in five looks and three numbers of activities. */
  { name: 'home fit', script: 'audit-home-fit.mjs', summary: /HOME FIT PROBLEMS/ },
  { name: 'menu', script: 'audit-menu.mjs', summary: /MENU PROBLEMS/ },
  /* Batch SIMPLE-2, Section 2: taps from a fresh install for seven tasks (surf now, tonight's color, can I fly, the tide, plan a shoot, a spot by name, by address), each held to its budget. */
  /* Batch SIMPLE-5, C1: every home tile pressed < 100 ms and its page shell < 150 ms from the finger, Chromium at 4x CPU and WebKit; a double tap opens one page. Timed: its own lane. */
  { name: 'tap paint', script: 'audit-tap-paint.mjs', summary: /TAP PAINT PROBLEMS/, pattern: /PROBLEM|ABORTED|\| /, alone: true, timing: true },
  { name: 'taps', script: 'audit-taps.mjs', summary: /TAPS PROBLEMS/, pattern: /PROBLEM|ABORTED|\| / },
  { name: 'clean map', script: 'audit-clean-map.mjs', summary: /CLEAN MAP PROBLEMS/, pattern: /PROBLEM|ABORTED/ },
  /* Batch SIMPLE-3, Section 6.2: the map's Near-you banner covers no control, at every size and standalone. */
  { name: 'near banner', script: 'audit-near-banner.mjs', summary: /NEAR BANNER PROBLEMS/, pattern: /PROBLEM|ABORTED/ },
  /* Batch SIMPLE-2, Section 0: the map opened eighteen ways, never the planner; Menu › Plan a shoot always it. */
  { name: 'planner', script: 'audit-planner.mjs', summary: /PLANNER PROBLEMS/, pattern: /PROBLEM|ABORTED/ },
  /* Batch SIMPLE-3, Section 4: Menu › Plan a shoot opens the Day sheet in one tap; its rows, strip and buttons fit at every size. */
  { name: 'day sheet', script: 'audit-day-sheet.mjs', summary: /DAY SHEET PROBLEMS/, pattern: /PROBLEM|ABORTED/ },
  { name: 'one number', script: 'audit-one-number.mjs', summary: /ONE NUMBER PROBLEMS/ },
  { name: 'style', script: 'audit-style.mjs', summary: /STYLE PROBLEMS/ },
  { name: 'map labels', script: 'audit-map-labels.mjs', summary: /MAP LABELS PROBLEMS/ },
  { name: 'line up', script: 'audit-lineup.mjs', summary: /LINE UP PROBLEMS/ },
  { name: 'privacy', script: 'audit-privacy.mjs', summary: /PRIVACY PROBLEMS/ },
  { name: 'what leaves', script: 'audit-leaves.mjs', summary: /LEAVES PROBLEMS/ },
  { name: 'a11y', script: 'audit-a11y.mjs', summary: /A11Y PROBLEMS/ },
  { name: 'wind', script: 'audit-wind.mjs', summary: /WIND PROBLEMS/ },
  { name: 'map layers', script: 'audit-map-layers.mjs', summary: /MAP LAYERS PROBLEMS/ },
  { name: 'weather', script: 'audit-weather.mjs', summary: /WEATHER PROBLEMS/ },
  /* Batch SIMPLE-5, B3: every way into the Weather map opens its layer, regional, on the dark map, labels clear of the controls, one map across layer switches, Back home. */
  { name: 'weather map', script: 'audit-weather-map.mjs', summary: /WEATHER MAP PROBLEMS/, pattern: /PROBLEM|ABORTED/ },
  /* SIMPLE-8c, 3: a measurement, not a check: named only by hand (dry run), never in the gate's list (.githooks/pre-commit). */
  { name: 'map calls', script: 'measure-map-calls.mjs', summary: /MAP CALLS PROBLEMS/, pattern: /PROBLEM|ABORTED|requests/, byNameOnly: true },
  { name: 'locate', script: 'audit-locate.mjs', summary: /LOCATE PROBLEMS/ },
  { name: 'safari tab', script: 'audit-safari-tab.mjs', summary: /SAFARI TAB PROBLEMS/ },
  { name: 'landscape', script: 'audit-landscape.mjs', summary: /LANDSCAPE PROBLEMS/ },
  { name: 'venue pack', script: 'audit-venue-pack.mjs', summary: /VENUE PACK PROBLEMS/ },
  { name: 'one surface', script: 'audit-surface.mjs', summary: /SURFACE PROBLEMS/, pattern: /PROBLEM|FAIL|ABORTED/, timing: true },
  { name: 'overflow', script: 'audit-overflow.mjs', summary: /OVERFLOW PROBLEMS/, timing: true },
  { name: 'projection', script: 'audit-projection.mjs', summary: /PROJECTION FAILURES/, pattern: /FAIL|ABORTED/, alone: true, timing: true },
  { name: 'offline', script: 'audit-offline.mjs', summary: /OFFLINE PROBLEMS/ },
  { name: 'api url', script: 'audit-api-urls.mjs', summary: /API URL PROBLEMS/ },
  { name: '3d network', script: 'audit-3d-network.mjs', summary: /3D NETWORK PROBLEMS/ },
  { name: '3d context', script: 'audit-3d-context.mjs', summary: /3D CONTEXT PROBLEMS/ },
  /* Batch DRONE, Section 2.6, and Batch FIX, Section 0.5: 3D and Fly open ten times each, alternating, as an iPhone; lite, one renderer, under 150 MB by our own count. */
  { name: '3d five', script: 'audit-3d-five.mjs', summary: /3D FIVE PROBLEMS/ },
  /* Batch SIMPLE-4, Section 0: a failure in 3D or Fly (a kill in Fly, a lost context) stays failed, across reloads, until the user taps Try again. */
  { name: '3d guard', script: 'audit-3d-guard.mjs', summary: /3D GUARD PROBLEMS/ },
  /* SIMPLE-5 addendum 3, D2: Drone › Preflight › Test flight and back, 20 rounds each on Chromium (Android) and WebKit (iPhone): zero reloads; off an iPhone every round flies. */
  { name: 'test flight', script: 'audit-test-flight.mjs', summary: /TEST FLIGHT PROBLEMS/ },
  { name: 'airspace', script: 'audit-airspace.mjs', summary: /AIRSPACE PROBLEMS/ },
  /* Batch SIMPLE-5, addendum B1: Lisbon, Bali and Sydney, home and every tile's page: a value or a plain fallback, zero errors, no US-only source asked. */
  { name: 'abroad', script: 'audit-abroad.mjs', summary: /ABROAD PROBLEMS/, pattern: /PROBLEM|ABORTED/ },
  { name: 'call sheet', script: 'audit-callsheet.mjs', summary: /CALL SHEET PROBLEMS/ },
  { name: 'clock screen', script: 'audit-clock-screen.mjs', summary: /CLOCK SCREEN PROBLEMS/ },
  /* Batch SIMPLE-5, Section 0.10: the one refresh engine in WebKit: a 2 h return fresh in 10 s, a 429, a drop mid-fetch, offline and back, slow 3G, a persisted pageshow, Sky on pull, one failure line. */
  /* SIMPLE-8d-1c: it times things (a line held back 400 ms, a fetch's length, a saved time before going offline), and it failed two gates on 19 Dec at load 8-13 (21:14 "the line showed before 400 ms", 23:23 "forecast from --:--") on builds whose refresh passed at load 2 (the sky3 probes: 1802-1848 ms, opacity 0 in the first 350 ms, patched and clean). So it is a timing audit: one second run, alone, at the end. */
  { name: 'refresh', script: 'audit-refresh.mjs', summary: /REFRESH PROBLEMS/, timing: true },
  /* Batch SIMPLE-7, H7: the speed budget, the home's first number on slow 4G at 4x CPU, cold <= 2.5 s and warm <= 1 s (median of 3). Timed: its own lane. */
  { name: 'speed', script: 'audit-speed.mjs', summary: /SPEED PROBLEMS/, pattern: /PROBLEM|ABORTED|ok: /, alone: true, timing: true },
  { name: 'service worker', script: 'audit-sw-update.mjs', summary: /SERVICE WORKER PROBLEMS/, alone: true, timing: true },
  /* Batch SIMPLE-5, B2: Android Chrome (a Pixel 7): the manifest installs with no errors, each tile opens and the system Back closes it, the pull does not reload. */
  { name: 'android', script: 'audit-android.mjs', summary: /ANDROID PROBLEMS/, pattern: /PROBLEM|ABORTED/ },
  /* SIMPLE-8, 4.7: the installed iPhone app's swipe back from the left edge on every page (and never from 60 px in, never in a Safari tab or on Android), and the ‹ the same size and place on every page. */
  { name: 'swipe back', script: 'audit-swipe-back.mjs', summary: /SWIPE BACK PROBLEMS/, pattern: /PROBLEM|ABORTED/ },
]

const only = process.argv.slice(2)
const todo = only.length === 0 ? AUDITS.filter((a) => a.byNameOnly !== true) : AUDITS.filter((a) => only.includes(a.name) || only.includes(a.script))
if (todo.length === 0) {
  console.log(`${RED}no audit called ${only.join(', ')}${OFF}`)
  process.exit(2)
}

const ROOT = new URL('../..', import.meta.url).pathname
const results = new Map()

/*
 * ONE RE-RUN FOR A TIMING AUDIT, SAID OUT LOUD (Batch E). The audits that
 * time flicks, scrolls, sheets and a worker's takeover can fail on a busy
 * machine with nothing wrong in the code. Each waits on a settled state now;
 * if one still fails, it runs once more, in the same slot, and the gate prints that
 * it did and keeps the first run's log beside the second. A second failure
 * fails the gate. Only these: an audit that does not time anything gets no
 * second chance, because a re-run there could only hide something.
 */
/*
 * SIMPLE-8: THE SECOND RUN IS ALONE, AT THE END. It used to start at once, in
 * the same slot, while up to five other audits were still running beside it
 * (quiet mode only stops new ones starting): a second look taken under the
 * same load as the first. On 7-8 Dec the gesture audit failed its first run
 * in most gates and, twice, its second, then passed alone on the same build
 * every time. Now a timing audit that fails is run again only after every
 * other audit has finished, with nothing beside it. A second failure there is
 * the code, and fails the gate.
 */
async function run(audit) {
  const first = await runOnce(audit)
  if (first.code === 0 || audit.timing !== true) return first
  const firstLog = first.log.replace(/\.log$/, '.first.log')
  writeFileSync(firstLog, first.text)
  const reasons = first.text.split('\n').filter((l) => /PROBLEM|ABORTED/.test(l)).slice(0, 3).map((l) => l.trim()).join(' | ')
  console.log(`${YELLOW}↻ ${audit.name} failed its first run; it runs once more, alone, when the rest have finished. First run: ${reasons || 'see ' + firstLog}${OFF}`)
  retried.push({ name: audit.name, reasons, firstLog, audit })
  return first
}
const retried = []

function runOnce(audit) {
  const log = join(OUT, `${audit.script.replace(/^audit-|\.mjs$/g, '')}.log`)
  const began = Date.now()
  return new Promise((resolve) => {
    /*
     * PRIORITY, NOT LUCK. The timed lane gets the machine first: its own
     * Chrome (SCOUTNGO_CDP_TIMED, started at normal priority) and a normal
     * process, while the rest run under nice and so take what is left. A
     * flick timed on a starved CPU is not a flick (1 Nov: six at once
     * failed the gesture audit; one at a time passed every run).
     */
    const node = [process.execPath, '--import', join(ROOT, 'scripts/gate/nodeGuard.mjs'), join(ROOT, 'scripts', audit.script)]
    const high = audit.alone === true
    const [cmd, ...args] = high ? node : ['nice', '-n', '15', ...node]
    const cdp = high && process.env.SCOUTNGO_CDP_TIMED ? { SCOUTNGO_CDP: process.env.SCOUTNGO_CDP_TIMED } : {}
    const child = spawn(cmd, args, {
      cwd: ROOT,
      env: { ...process.env, ...cdp, SCOUTNGO_OUT: OUT },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const chunks = []
    child.stdout.on('data', (d) => chunks.push(d))
    child.stderr.on('data', (d) => chunks.push(d))
    child.on('close', (code) => {
      const text = Buffer.concat(chunks).toString()
      writeFileSync(log, text)
      const seconds = Math.round((Date.now() - began) / 1000)
      const line = text.split('\n').filter((l) => audit.summary.test(l)).pop()?.replace(/=+/g, '').trim() ?? '(no summary line)'
      const r = { audit, code, seconds, text, log, line, retried: audit.retried === true }
      results.set(audit.name, r)
      if (code === 0) console.log(`${GREEN}✓ ${line}${OFF} ${DIM}${audit.name}, ${seconds}s${r.retried ? ', on its second run' : ''}${OFF}`)
      else console.log(`${RED}✗ ${audit.name} (exit ${code}, ${seconds}s)${OFF} ${DIM}${log}${OFF}`)
      resolve(r)
    })
  })
}

const began = Date.now()
let last = {}
try {
  if (existsSync(TIMES)) last = Object.fromEntries(JSON.parse(readFileSync(TIMES, 'utf8')).audits.map((a) => [a.name, a.seconds]))
} catch {
  /* No history: the gate's order. */
}
const shared = todo.filter((a) => !a.alone).sort((a, b) => (last[b.name] ?? 60) - (last[a.name] ?? 60))
const alone = todo.filter((a) => a.alone)
console.log(`${DIM}· ${todo.length} audits, ${JOBS} at a time; one at a time in their own lane: ${alone.map((a) => a.name).join(', ') || 'none'}${OFF}`)

/*
 * Two lanes at once: the timed audits one after another in a lane of their
 * own, never two of them together, and the rest JOBS - 1 at a time beside it.
 */
/*
 * QUIET WHILE THE FLICKS ARE TIMED: while a `quiet` audit runs (the gesture
 * audit), only QUIET_JOBS of the rest run beside it. With five beside it, a
 * pinch "held still" read undefined once in three runs (1 Nov); with one or
 * two it has not failed.
 */
const QUIET_JOBS = 2
let next = 0
let quiet = false
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
await Promise.all([
  (async () => {
    for (const a of alone) {
      quiet = a.quiet === true
      await run(a)
      quiet = false
    }
  })(),
  ...Array.from({ length: Math.max(1, Math.min(JOBS - (alone.length > 0 ? 1 : 0), shared.length)) }, async (_, worker) => {
    while (next < shared.length) {
      if (quiet && worker >= QUIET_JOBS) {
        await sleep(500)
        continue
      }
      const a = shared[next]
      next += 1
      await run(a)
    }
  }),
])

/* The second runs, one at a time, with nothing else running. */
for (const r of retried) await runOnce({ ...r.audit, retried: true })

/* Last, when the whole set ran: what reached the proxy, and proof the browsers were behind it. */
if (only.length === 0) await run({ name: 'network guard', script: 'audit-network-guard.mjs', summary: /NETWORK GUARD PROBLEMS/ })

if (retried.length > 0) {
  console.log(`${YELLOW}↻ re-run once: ${retried.map((r) => `${r.name} (${results.get(r.name)?.code === 0 ? 'passed the second time' : 'failed again'})`).join(', ')}${OFF}`)
}
const failed = [...results.values()].filter((r) => r.code !== 0)
for (const r of failed) {
  console.log(`${YELLOW}  --- what ${r.audit.name} actually printed (last 25 lines) ---${OFF}`)
  console.log(r.text.trimEnd().split('\n').slice(-25).join('\n'))
  const pattern = r.audit.pattern ?? /PROBLEM|ABORTED/
  const hits = r.text.split('\n').filter((l) => pattern.test(l)).slice(-20)
  console.log(`${YELLOW}  --- lines matching ${pattern.source} ---${OFF}`)
  console.log(hits.length ? hits.join('\n') : '  (none: see the tail above)')
}

const total = Math.round((Date.now() - began) / 1000)
const slowest = [...results.values()].sort((a, b) => b.seconds - a.seconds).slice(0, 5).map((r) => `${r.audit.name} ${r.seconds}s`).join(', ')
console.log(`${DIM}· browser audits took ${Math.floor(total / 60)}m${String(total % 60).padStart(2, '0')}s; slowest: ${slowest}${OFF}`)
const timesJson = JSON.stringify({ total, jobs: JOBS, audits: [...results.values()].map((r) => ({ name: r.audit.name, seconds: r.seconds, code: r.code })) }, null, 2)
writeFileSync(join(OUT, 'audit-times.json'), timesJson)
writeFileSync(join(OUT, 'audit-retries.json'), JSON.stringify(retried, null, 2))
if (only.length === 0) writeFileSync(TIMES, timesJson)
if (failed.length > 0) {
  console.log(`${RED}✗ ${failed.length} of ${results.size} audits failed: ${failed.map((r) => r.audit.name).join(', ')}${OFF}`)
  process.exit(1)
}
