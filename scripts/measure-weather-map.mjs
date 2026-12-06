/*
 * HOW FAST THE WEATHER MAP OPENS AND SWITCHES (Batch SIMPLE-5, B3.7).
 *
 * Usage:  bash scripts/gate/browser-gate.sh is not needed: run behind the
 *         gate's server and proxy (SCOUTNGO_APP, SCOUTNGO_PROXY set), e.g.
 *         SCOUTNGO_APP=http://127.0.0.1:5180 SCOUTNGO_PROXY=http://127.0.0.1:5181 node scripts/measure-weather-map.mjs
 * Writes: measurements/<date>-weather-map-speed.md
 *
 * Chromium at 390 × 844 with the CPU throttled 4× (Chrome DevTools'
 * "mid-tier mobile", the stand-in for a mid Android phone), every request
 * answered by the gate's fixtures on this machine: so this times the phone's
 * work, not a network.
 *
 *   first paint   the Wind tile's tap to the first frame the map draws with
 *                 the Weather map's dark ground (layer ofm-bg) in it. Until
 *                 6 Dec this waited for isStyleLoaded() as well, which is
 *                 every source's tiles in (the GOES imagery among them): it
 *                 timed the settled map under the first paint's name.
 *   basemap       the same tap to the vector basemap's tiles (ofm-base: the
 *                 water, the coast, the roads) loaded
 *   settled       the same tap to the map's 'idle' (every tile in)
 *   layer switch  a chip's tap (Wind → Radar → Clouds → Wind) to the map
 *                 saying the new layer and a frame drawn after it
 * Budgets (addendum B3.7): first paint < 1 s, layer switch < 300 ms.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { loadavg } from 'node:os'
import { chromium, devices } from './gate/playwright.mjs'
import { ensureApp, findChrome, APP_ORIGIN } from './preflight.mjs'

const RUNS = Number(process.env.RUNS ?? 5)
const RATE = 4
await ensureApp()
const SPOT = { at: { lat: 36.8435575, lon: -75.9713104 }, name: { key: 'x', name: 'Virginia Beach Fishing Pier' }, shootKind: 'sunset', platform: 'both', reachMeters: 2000 }
const browser = await chromium.launch({ executablePath: findChrome() })
const first = []
const basemap = []
const settled = []
const switches = { radar: [], clouds: [], wind: [] }
try {
  for (let run = 0; run < RUNS; run += 1) {
    const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
    await ctx.addInitScript((spot) => {
      Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })
      localStorage.setItem('scoutngo.landing.v1', 'true')
      localStorage.setItem('scoutngo.nearMe.v1', 'off')
      localStorage.setItem('scoutngo.persona.v1', 'shoot')
      if (!localStorage.getItem('scoutngo.lastSetup.v1')) localStorage.setItem('scoutngo.lastSetup.v1', JSON.stringify(spot))
    }, SPOT)
    const page = await ctx.newPage()
    await page.clock.install({ time: new Date('2026-11-02T20:00:00Z') })
    await page.clock.resume()
    await page.goto(`${APP_ORIGIN}/`)
    await page.waitForSelector('.htile[data-tile="wind"] .htile__open', { timeout: 30_000 })
    await page.waitForTimeout(3000)
    await page.evaluate(() => history.replaceState(null, '', '/?probe=1'))
    const cdp = await ctx.newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE })
    /* Timed in the page, from the tap's own event to the frames the map draws. */
    await page.evaluate(() => {
      const w = window
      w.__wm = { tap: 0, paint: 0, base: 0, idle: 0 }
      document.addEventListener('pointerup', () => (w.__wm.tap = performance.now()), { capture: true, once: true })
      const watch = () => {
        const m = w.__probe?.map
        if (m === undefined) return requestAnimationFrame(watch)
        m.once('idle', () => (w.__wm.idle = performance.now()))
        const painted = () => {
          if (m.getLayer('ofm-bg') !== undefined) w.__wm.paint = performance.now()
          else m.once('render', painted)
        }
        m.once('render', painted)
        const based = (e) => {
          if (e.sourceId === 'ofm-base' && e.isSourceLoaded) w.__wm.base = performance.now()
          else m.once('sourcedata', based)
        }
        m.once('sourcedata', based)
      }
      requestAnimationFrame(watch)
    })
    await page.click('.htile[data-tile="wind"] .htile__open')
    await page.waitForFunction(() => window.__wm.paint > 0 && window.__wm.base > 0 && window.__wm.idle > 0, null, { timeout: 60_000 })
    const t = await page.evaluate(() => window.__wm)
    first.push(t.paint - t.tap)
    basemap.push(t.base - t.tap)
    settled.push(t.idle - t.tap)
    await page.waitForTimeout(1500)
    for (const next of ['radar', 'clouds', 'wind']) {
      await page.evaluate((next) => {
        const w = window
        w.__sw = { tap: 0, done: 0 }
        document.addEventListener('pointerup', () => (w.__sw.tap = performance.now()), { capture: true, once: true })
        const look = () => {
          if (document.querySelector('[data-weather-layer]')?.dataset.weatherLayer === next && document.querySelector(`.ltl__chip[data-layer-pick="${next}"]`)?.getAttribute('aria-checked') === 'true') requestAnimationFrame(() => (w.__sw.done = performance.now()))
          else requestAnimationFrame(look)
        }
        requestAnimationFrame(look)
      }, next)
      await page.click(`.ltl__chip[data-layer-pick="${next}"]`)
      await page.waitForFunction(() => window.__sw.done > 0, null, { timeout: 30_000 })
      const s = await page.evaluate(() => window.__sw)
      switches[next].push(s.done - s.tap)
      await page.waitForTimeout(1500)
    }
    await ctx.close()
    console.log(`run ${run + 1}: first paint ${Math.round(first.at(-1))} ms, basemap ${Math.round(basemap.at(-1))} ms, settled ${Math.round(settled.at(-1))} ms, switches ${['radar', 'clouds', 'wind'].map((k) => Math.round(switches[k].at(-1))).join(' / ')} ms`)
  }
} finally {
  await browser.close()
}
const med = (a) => {
  const s = [...a].sort((x, y) => x - y)
  return Math.round(s[Math.floor(s.length / 2)])
}
const max = (a) => Math.round(Math.max(...a))
const allSwitch = [...switches.radar, ...switches.clouds, ...switches.wind]
const date = new Date().toISOString().slice(0, 10)
const file = `measurements/${date}-weather-map-speed.md`
mkdirSync('measurements', { recursive: true })
writeFileSync(
  file,
  `# The Weather map's speed (Batch SIMPLE-5, B3.7)

Run: ${new Date().toISOString()} by scripts/measure-weather-map.mjs. Chromium ${browser.version?.() ?? ''}, 390 x 844 (Pixel 7 profile), CPU throttled ${RATE}x (Emulation.setCPUThrottlingRate), ${RUNS} runs, every request answered by the gate's fixtures on this machine (no network in the times). App: ${APP_ORIGIN}. Spot: Virginia Beach Fishing Pier. Clock: 2026-11-02T20:00Z. Machine load (1 min) at the end: ${loadavg()[0].toFixed(1)}.

| what | median ms | worst ms | budget ms |
|---|---|---|---|
| first paint (Wind tile tap to the first frame with the dark ground) | ${med(first)} | ${max(first)} | 1000 |
| basemap (tap to the vector tiles: water, coast, roads) | ${med(basemap)} | ${max(basemap)} | none |
| first idle (tap to the map's first 'idle' event) | ${med(settled)} | ${max(settled)} | none |
| layer switch, Wind to Radar | ${med(switches.radar)} | ${max(switches.radar)} | 300 |
| layer switch, Radar to Clouds | ${med(switches.clouds)} | ${max(switches.clouds)} | 300 |
| layer switch, Clouds to Wind | ${med(switches.wind)} | ${max(switches.wind)} | 300 |
| layer switch, all | ${med(allSwitch)} | ${max(allSwitch)} | 300 |

Raw (ms): first paint ${first.map(Math.round).join(', ')}; basemap ${basemap.map(Math.round).join(', ')}; settled ${settled.map(Math.round).join(', ')}; Radar ${switches.radar.map(Math.round).join(', ')}; Clouds ${switches.clouds.map(Math.round).join(', ')}; Wind ${switches.wind.map(Math.round).join(', ')}.
`,
)
console.log(`wrote ${file}`)
