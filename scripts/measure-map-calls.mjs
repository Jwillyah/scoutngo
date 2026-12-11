/*
 * THE WEATHER MAP'S OPEN-METEO CALLS, COUNTED (Batch SIMPLE-8c, 3: "If the
 * call count gets too heavy for the free tier, cap at 24 h and say so").
 *
 * Usage:  node scripts/measure-map-calls.mjs            (the gate's harness: dry.sh <name> "map calls")
 * Env:    MAP_CALLS_LABEL   a name for the build measured ("before 1471d74", "after")
 *         MAP_CALLS_OUT     the file the run writes (default measurements/2026-12-11-map-calls-<label>.md)
 *
 * From the home as a phone opens it (Virginia Beach pier saved, a bare
 * launch, 2 Nov 2026 3 PM EST on the page's clock), every Open-Meteo request
 * answered here with the stand-in (scripts/openMeteoFake.mjs) and counted,
 * with its weight as Open-Meteo bills it. The home's own requests are let
 * settle and not counted; then, one after another, counted step by step:
 *   1. the Wind tile opens the Weather map (the way in)
 *   2. the Rain chip, 3. the Clouds chip
 *   4. on the new screen only: Rain, then 24 h, then 3 days, then the slider
 *      to the end of 3 days (the forecast rain this batch adds)
 * WebKit, 390 x 844, workers blocked. Nothing leaves the machine.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { devices, webkit } from './gate/playwright.mjs'
import { ensureApp, guardAudit, startWatchdog, APP_ORIGIN } from './preflight.mjs'
import { fakeAnswer, OPEN_METEO, requestShape } from './openMeteoFake.mjs'

guardAudit('map calls')
const watchdog = startWatchdog('map calls', 300_000)
await ensureApp()
const LABEL = process.env.MAP_CALLS_LABEL ?? 'unlabelled'
const FILE = process.env.MAP_CALLS_OUT ?? `measurements/2026-12-11-map-calls-${LABEL.replace(/\W+/g, '-')}.md`
const CLOCK = new Date('2026-11-02T20:00:00Z')
const SPOT = { at: { lat: 36.8435575, lon: -75.9713104 }, name: { key: 'x', name: 'Virginia Beach Fishing Pier' }, shootKind: 'sunset', platform: 'both', reachMeters: 2000 }
let problems = 0
const rows = []

const browser = await webkit.launch()
try {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
  const asked = []
  await ctx.route(OPEN_METEO, (r) => {
    const href = r.request().url()
    const s = requestShape(href)
    const u = new URL(href)
    /* Hosts and the variables' names only: never a coordinate in the log. */
    asked.push({ weight: s.weight, what: `${s.host} ${s.points} pt · ${(u.searchParams.get('hourly') ?? u.searchParams.get('daily') ?? '').split(',').length} vars${u.searchParams.get('start_date') ? ` · day ${u.searchParams.get('start_date')}` : ''}` })
    return r.fulfill({ json: fakeAnswer(href, CLOCK) })
  })
  await ctx.addInitScript((spot) => {
    /* As the weather map audit opens it: a phone, not a test browser (the app holds back for one). */
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })
    try {
      localStorage.setItem('scoutngo.landing.v1', 'true')
      localStorage.setItem('scoutngo.nearMe.v1', 'off')
      localStorage.setItem('scoutngo.persona.v1', 'shoot')
      if (!localStorage.getItem('scoutngo.lastSetup.v1')) localStorage.setItem('scoutngo.lastSetup.v1', JSON.stringify(spot))
    } catch {
      /* about:blank */
    }
  }, SPOT)
  const page = await ctx.newPage()
  await page.clock.install({ time: CLOCK })
  await page.clock.resume()
  const settle = async () => {
    for (let quiet = 0; quiet < 4; ) {
      const n = asked.length
      await page.waitForTimeout(1000)
      quiet = asked.length === n ? quiet + 1 : 0
    }
  }
  let mark = 0
  const step = async (name, act) => {
    watchdog.note(name)
    mark = asked.length
    try {
      await act()
    } catch (e) {
      console.log(`      PROBLEM: ${name}: could not do it: ${e instanceof Error ? e.message.split('\n')[0] : String(e)}`)
      problems += 1
      return
    }
    await settle()
    const got = asked.slice(mark)
    rows.push({ name, n: got.length, weight: got.reduce((a, r) => a + r.weight, 0), what: got.map((r) => r.what) })
    console.log(`  ${name}: ${got.length} requests, weight ${got.reduce((a, r) => a + r.weight, 0).toFixed(1)}`)
    for (const w of got) console.log(`      ${w.what}`)
  }
  await page.goto(`${APP_ORIGIN}/`)
  await page.waitForSelector('.home.homep', { timeout: 20_000 }).catch(async (e) => {
    await page.screenshot({ path: `${process.env.SCOUTNGO_OUT ?? '.'}/map-calls-no-home.png` }).catch(() => undefined)
    throw e
  })
  await settle()
  console.log(`  the home on its own: ${asked.length} requests (not counted below)`)
  await step('1. Wind tile opens the Weather map', async () => {
    await page.click('.htile[data-tile="wind"] .htile__open', { timeout: 10_000 })
    await page.waitForSelector('[data-weather-layer="wind"]', { timeout: 20_000 })
  })
  await step('2. Rain chip', () => page.click('.ltl__chip[data-layer-pick="radar"]', { timeout: 10_000 }))
  await step('3. Clouds chip', () => page.click('.ltl__chip[data-layer-pick="clouds"]', { timeout: 10_000 }))
  const v3 = (await page.locator('.wmap-card').count()) > 0
  if (v3) {
    await step('4a. Rain chip (Live)', () => page.click('.ltl__chip[data-layer-pick="radar"]', { timeout: 10_000 }))
    await step('4b. Rain · 24 h (forecast rain)', () => page.click('[data-range-pick="24h"]', { timeout: 10_000 }))
    await step('4c. Rain · 3 days', () => page.click('[data-range-pick="3d"]', { timeout: 10_000 }))
    await step('4d. Rain · 3 days, the slider to the end', () => page.evaluate(() => {
      const el = document.querySelector('.wmap-slider__range')
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      set.call(el, '1000')
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
    }))
  } else console.log('  (no Live · 24 h · 3 days on this build: steps 4 not taken)')
  const total = rows.reduce((a, r) => a + r.n, 0)
  const weight = rows.reduce((a, r) => a + r.weight, 0)
  const md = [
    `# Weather map: Open-Meteo calls per map open, ${LABEL}`,
    '',
    `Run ${new Date().toISOString()} by scripts/measure-map-calls.mjs. Parameters: WebKit (iPhone 13), 390 x 844, workers blocked; the page's clock ${CLOCK.toISOString()}; the spot Virginia Beach Fishing Pier saved, a bare launch; every Open-Meteo request answered by scripts/openMeteoFake.mjs and counted; weight as Open-Meteo bills it (requestShape). The home's own requests settle first and are not counted.`,
    '',
    '| step | requests | weight |',
    '|---|---|---|',
    ...rows.map((r) => `| ${r.name} | ${r.n} | ${r.weight.toFixed(1)} |`),
    `| total | ${total} | ${weight.toFixed(1)} |`,
    '',
    'Requests, by step (host, points, variables, day):',
    '',
    ...rows.flatMap((r) => [`- ${r.name}`, ...r.what.map((w) => `  - ${w}`)]),
    '',
  ].join('\n')
  mkdirSync(dirname(FILE), { recursive: true })
  writeFileSync(FILE, md)
  console.log(`  wrote ${FILE}`)
} finally {
  await browser.close()
  watchdog.stop?.()
}
console.log(`\nMAP CALLS PROBLEMS: ${problems}`)
process.exit(problems === 0 ? 0 : 1)
