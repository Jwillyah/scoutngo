/*
 * THE ONE REFRESH ENGINE, IN WEBKIT AS AN IPHONE (Batch SIMPLE-5, Section 0.10).
 *
 * Usage:  node scripts/audit-refresh.mjs [outDir]
 * Exits:  0 clean; 1 a problem found; 2 it could not look.
 *
 * 4 Dec near Norfolk, on Wi-Fi: every tile "3 h ago · couldn't refresh" at
 * 4:09 PM, Sky held at "3 h ago" through a pull at 4:24, "1 min ago ·
 * couldn't refresh" at 5:01 and the Wind tile without its numbers
 * (docs/batches/simple5-causes.md, S0). Each case opens the home at 4:02 PM
 * that day (the 3 h before sunset, when every sky source is asked), behind the
 * gate's fixtures; Open-Meteo is answered for the page's own clock
 * (scripts/openMeteoFake.mjs) so the forecast covers the day. Nothing live.
 *
 * Read from the page: the engine's own state on the progress line
 * (data-engine: ok | refreshing | failed; data-oldest-at: the oldest
 * last-good time of every source that goes stale), the one line
 * (data-refresh-line), every tile's words, and the Wind tile's numbers.
 *
 *   return    2 h in the background, back: every source fresh within 10 s
 *   persisted a persisted pageshow alone (iOS back-forward cache) is a return
 *   429       the first Open-Meteo answers 429 Retry-After 2: fresh within 20 s,
 *             and never "couldn't refresh" on a tile
 *   drop      the network drops mid-fetch on return (every request held 1 s,
 *             then reset, for 6 s): fresh within 30 s, tides included
 *   offline   offline: ONE line "Offline · forecast from … · may have changed" (A4); back online: fresh
 *             again by itself, no tap
 *   slow3g    every answer 3 s late: fresh, never failed on the way
 *   pull      a pull down on the home asks Sky's sources too (its 20-point
 *             sky request and the observations) and the home is fresh after
 *   failed    Open-Meteo refusing throughout: ONE line "Couldn't refresh ·
 *             showing 4:02 PM · Retry", no tile says it, the values and the
 *             Wind numbers stay
 */
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { devices, webkit } from './gate/playwright.mjs'
import { APP_ORIGIN, ensureApp, guardAudit, startWatchdog } from './preflight.mjs'
import { OPEN_METEO, fakeAnswer } from './openMeteoFake.mjs'
import { nwsHourlyFixture } from './gate/fixtures.mjs'

guardAudit('refresh')
const watchdog = startWatchdog('refresh', 900_000)
const OUT = process.argv[2] ?? join(process.env.SCOUTNGO_OUT ?? tmpdir(), 'refresh')
mkdirSync(OUT, { recursive: true })
await ensureApp()

const START = new Date('2026-12-04T21:02:00Z')
const SPOT = { at: { lat: 36.85, lon: -76.29 }, name: { key: 'x', name: 'Norfolk' }, shootKind: 'sunset', platform: 'both', reachMeters: 2000 }
const H = 3_600_000

let problems = 0
let looked = 0
const fail = (why) => {
  console.log('      PROBLEM: ' + why)
  problems += 1
}

const browser = await webkit.launch()

/** One case: a fresh phone with the spot saved, the home open at 4:02 PM, settled. */
async function open(name) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
  const net = { offline: false, pageNow: START.getTime(), om: [], refuseOm: 0, refuseAll: false, retryAfter: null, delayMs: 0, resetUntil: 0, sky: 0, obs: 0, other: 0 }
  await ctx.addInitScript(([spot]) => {
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })
    let hidden = false
    Object.defineProperty(Document.prototype, 'visibilityState', { get: () => (hidden ? 'hidden' : 'visible') })
    Object.defineProperty(Document.prototype, 'hidden', { get: () => hidden })
    window.__setHidden = (h) => {
      hidden = h
      document.dispatchEvent(new Event('visibilitychange'))
    }
    /* The back-forward cache: the page frozen, no event on the way in; visible again before its pageshow. */
    window.__setHiddenQuiet = (h) => {
      hidden = h
    }
    try {
      localStorage.setItem('scoutngo.landing.v1', 'true')
      localStorage.setItem('scoutngo.nearMe.v1', 'off')
      localStorage.setItem('scoutngo.persona.v1', 'shoot')
      if (!localStorage.getItem('scoutngo.lastSetup.v1')) localStorage.setItem('scoutngo.lastSetup.v1', JSON.stringify(spot))
    } catch {
      /* about:blank */
    }
  }, [SPOT])
  /* Everything not this app: held, reset or refused as the case says; else on to the fixtures. */
  await ctx.route((u) => !u.href.startsWith(APP_ORIGIN) || u.pathname.startsWith('/api/'), async (r) => {
    if (net.delayMs > 0) await new Promise((d) => setTimeout(d, net.delayMs))
    /* Playwright's offline does not stop a request a route answers: the routes below would answer Open-Meteo with the phone offline. */
    if (net.offline) return r.abort('internetdisconnected')
    if (net.resetUntil > Date.now()) return r.abort('connectionreset')
    return r.fallback()
  })
  await ctx.route(OPEN_METEO, async (r) => {
    const href = r.request().url()
    if (net.offline) return r.abort('internetdisconnected')
    net.om.push({ at: Date.now(), href })
    if (/latitude=[^&]*%2C|latitude=[^&]*,/.test(href)) net.sky += 1
    if (/pressure_level|_hPa|geopotential/.test(href)) net.obs += 1
    if (net.refuseAll || net.refuseOm > 0) {
      net.refuseOm = Math.max(0, net.refuseOm - 1)
      return r.fulfill({ status: 429, headers: net.retryAfter === null ? {} : { 'retry-after': String(net.retryAfter) }, json: { reason: 'Too many concurrent requests', error: true } })
    }
    return r.fulfill({ json: fakeAnswer(href, new Date(net.pageNow)) })
  })
  /* The NWS points lookup, so the US fallback can be asked (scripts/gate/fixtures.mjs answers the grid's hourly forecast; here, for the page's clock). */
  await ctx.route(/^https:\/\/api\.weather\.gov\/(points|gridpoints\/[A-Z]{3}\/\d+,\d+\/forecast\/hourly)/, (r) =>
    net.offline
      ? r.abort('internetdisconnected')
      : /\/points\//.test(r.request().url())
      ? r.fulfill({ json: { properties: { forecastHourly: 'https://api.weather.gov/gridpoints/AKQ/97,64/forecast/hourly' } } })
      : r.fulfill({ json: nwsHourlyFixture(new Date(net.pageNow)) }),
  )
  const page = await ctx.newPage()
  await page.clock.install({ time: START })
  await page.clock.resume()
  await page.goto(`${APP_ORIGIN}/`)
  const ok = await waitFor(page, `document.querySelector('.home.homep [data-tile="wind"] .htile__value') !== null`, 20_000)
  if (!ok) {
    fail(`${name}: no home with a Wind tile 20 s after opening`)
    await ctx.close()
    return null
  }
  const settled = await waitFor(page, ENGINE_OK, 30_000)
  if (!settled) fail(`${name}: the first open never settled (${JSON.stringify(await read(page))})`)
  const forward = async (ms) => {
    await page.clock.fastForward(ms)
    net.pageNow += ms
  }
  return { ctx, page, net, forward }
}

const ENGINE_OK = `document.querySelector('.homep__progress')?.dataset.engine === 'ok'`

async function waitFor(page, expr, ms) {
  const t0 = Date.now()
  while (Date.now() - t0 < ms) {
    if (await page.evaluate(expr).catch(() => false)) return true
    await page.waitForTimeout(200)
  }
  return false
}

const read = (page) =>
  page.evaluate(() => {
    const p = document.querySelector('.homep__progress')
    const tiles = {}
    for (const t of document.querySelectorAll('.home [data-tile]')) tiles[t.dataset.tile] = { says: t.dataset.says ?? null, value: (t.querySelector('.htile__value')?.textContent ?? '').trim(), text: t.textContent ?? '' }
    const kts = [...document.querySelectorAll('[data-tile="wind"] .hpic__arrowkt')]
    const arrows = document.querySelectorAll('[data-tile="wind"] .hpic__arrowcell').length
    return {
      engine: p?.dataset.engine ?? null,
      oldestAt: p?.dataset.oldestAt === undefined ? null : Number(p.dataset.oldestAt),
      line: document.querySelector('[data-refresh-line]')?.textContent ?? null,
      lineKind: document.querySelector('[data-refresh-line]')?.getAttribute('data-refresh-line') ?? null,
      lines: document.querySelectorAll('[data-refresh-line]').length,
      tiles,
      now: Date.now(),
      windNumbers: kts.filter((k) => getComputedStyle(k).display !== 'none' && k.getBoundingClientRect().height > 0 && /\d/.test(k.textContent ?? '')).length,
      windArrows: arrows,
      sky: document.querySelector('[data-tile="sky"]')?.textContent ?? '',
    }
  })

/** No tile says anything about refreshing: no age, no "couldn't", no Retry; the values stay; the Wind numbers are drawn. */
function tilesClean(name, r) {
  for (const [k, t] of Object.entries(r.tiles)) {
    if (/couldn|retry|\bago\b/i.test(t.text)) fail(`${name}: the ${k} tile says "${t.text.slice(0, 80)}" (no per-tile refresh words, Section 0.8)`)
  }
  if (r.windArrows === 0) fail(`${name}: no wind arrows on the Wind tile, so its numbers could not be checked`)
  else if (r.windNumbers !== r.windArrows) fail(`${name}: ${r.windNumbers} of ${r.windArrows} wind arrows have their number on screen (A3)`)
}

/** Every source that goes stale answered after `since`, and the engine is ok, within `ms`. */
async function freshWithin(name, c, since, ms) {
  const t0 = Date.now()
  const ok = await waitFor(c.page, `(() => { const p = document.querySelector('.homep__progress'); return p?.dataset.engine === 'ok' && Number(p.dataset.oldestAt) >= ${since} })()`, ms)
  const r = await read(c.page)
  looked += 1
  const took = ((Date.now() - t0) / 1000).toFixed(1)
  console.log(`  ${name}: engine ${r.engine}, oldest source ${r.oldestAt === null ? 'none' : new Date(r.oldestAt).toISOString()}, line ${JSON.stringify(r.line)}, ${took} s`)
  if (!ok) fail(`${name}: not every source fresh within ${ms / 1000} s (engine ${r.engine}, oldest ${r.oldestAt === null ? 'none' : new Date(r.oldestAt).toISOString()} vs ${new Date(since).toISOString()}, line ${JSON.stringify(r.line)})`)
  if (r.lines > 0) fail(`${name}: a refresh line still shows when fresh: "${r.line}"`)
  tilesClean(name, r)
  return r
}

async function background(c, ms) {
  await c.page.evaluate(() => window.__setHidden(true))
  await c.forward(ms)
}
async function foreground(c) {
  await c.page.evaluate(() => window.__setHidden(false))
}

const CASES = {
  async return() {
    const c = await open('return')
    if (c === null) return
    await background(c, 2 * H)
    const back = await c.page.evaluate(() => Date.now())
    await foreground(c)
    await freshWithin('return after 2 h', c, back, 10_000)
    await c.page.screenshot({ path: join(OUT, 'refresh-return.png') })
    await c.ctx.close()
  },
  async persisted() {
    const c = await open('persisted')
    if (c === null) return
    /* The page frozen in the back-forward cache: no visibilitychange, only pageshow (persisted) on the way back. */
    await c.page.evaluate(() => window.__setHiddenQuiet(true))
    await c.forward(2 * H)
    const back = await c.page.evaluate(() => Date.now())
    await c.page.evaluate(() => {
      window.__setHiddenQuiet(false)
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    })
    await freshWithin('persisted pageshow', c, back, 10_000)
    await c.ctx.close()
  },
  async 429() {
    const c = await open('429')
    if (c === null) return
    await background(c, 2 * H)
    c.net.refuseOm = 1
    c.net.retryAfter = 2
    const back = await c.page.evaluate(() => Date.now())
    await foreground(c)
    /* While it retries: refreshing, never a failure on a tile. */
    await c.page.waitForTimeout(1500)
    tilesClean('429, retrying', await read(c.page))
    await freshWithin('429 on the first call (Retry-After 2)', c, back, 20_000)
    await c.ctx.close()
  },
  async drop() {
    const c = await open('drop')
    if (c === null) return
    await background(c, 2 * H)
    c.net.delayMs = 1000
    c.net.resetUntil = Date.now() + 6000
    const back = await c.page.evaluate(() => Date.now())
    await foreground(c)
    await c.page.waitForTimeout(7000)
    c.net.delayMs = 0
    await freshWithin('network dropped mid-fetch for 6 s', c, back, 30_000)
    await c.ctx.close()
  },
  async offline() {
    const c = await open('offline')
    if (c === null) return
    const saved = (await read(c.page)).oldestAt
    c.net.offline = true
    await c.ctx.setOffline(true)
    /* The app's own check calls it offline after 3 failures over 30 s (src/lib/connectivity.ts). */
    for (let i = 0; i < 8; i += 1) {
      await c.forward(10_000)
      await c.page.waitForTimeout(400)
      if ((await read(c.page)).lineKind === 'offline') break
    }
    const off = await read(c.page)
    looked += 1
    console.log(`  offline: line ${JSON.stringify(off.line)}`)
    if (off.lineKind !== 'offline') fail(`offline: no "Offline · forecast from" line (line ${JSON.stringify(off.line)})`)
    else if (!/^Offline · forecast from (\w{3} )?\d{1,2}:\d{2} [AP]M · may have changed$/.test(off.line ?? '')) fail(`offline: the line says "${off.line}", not "Offline · forecast from <time> · may have changed"`)
    if (off.lines !== 1 && off.lineKind === 'offline') fail(`offline: ${off.lines} lines, not one`)
    tilesClean('offline', off)
    await c.page.screenshot({ path: join(OUT, 'refresh-offline.png') })
    if (saved === null) fail('offline: no saved time to compare')
    /* Long enough offline that what is kept is past 30 min: back online, it must be asked for. */
    await c.forward(40 * 60_000)
    /* The return is the moment the network comes back: the app may refresh on its own before the browser's online event. */
    const back = await c.page.evaluate(() => Date.now())
    await c.ctx.setOffline(false)
    c.net.offline = false
    await c.page.evaluate(() => window.dispatchEvent(new Event('online')))
    await freshWithin('back online, no tap', c, back, 15_000)
    await c.ctx.close()
  },
  /*
   * Addendum A4: airplane mode at +1 h, +30 h and +4 days after the last answer. The line says
   * what the saved forecast is from; from 24 h the forecast is dimmed; from 72 h only the sun, the
   * moon and the tide are up front and the forecast is behind one tap. A saved nowcast is never said
   * past its hour: the rain line, if any, says the radar needs a connection.
   */
  async offlineAged() {
    const c = await open('offline aged')
    if (c === null) return
    const saved = (await read(c.page)).oldestAt
    if (saved === null) {
      fail('offline aged: no saved time to age')
      await c.ctx.close()
      return
    }
    c.net.offline = true
    await c.ctx.setOffline(true)
    for (let i = 0; i < 8; i += 1) {
      await c.forward(10_000)
      await c.page.waitForTimeout(400)
      if ((await read(c.page)).lineKind === 'offline') break
    }
    const look = async (h) => {
      const now = await c.page.evaluate(() => Date.now())
      /* Five minutes past the mark: the line's own time is the oldest FAILED source's, which can be seconds after the oldest source's read here. */
      const to = saved + h * H + 5 * 60_000
      if (to > now) await c.forward(to - now)
      await c.page.waitForTimeout(1500)
      return JSON.parse(await c.page.evaluate(`JSON.stringify({
        aged: document.querySelector('.homep')?.dataset.aged ?? null,
        line: document.querySelector('[data-refresh-line]')?.textContent?.trim() ?? null,
        old: document.querySelector('[data-old-forecast] .hold__btn')?.textContent?.trim() ?? null,
        sun: document.querySelector('[data-old-forecast] .hold__sun')?.textContent?.trim() ?? null,
        weather: !!document.querySelector('.home [data-tile="weather"]'),
        tide: !!document.querySelector('.home [data-tile="tide"]'),
        wind: !!document.querySelector('.home [data-tile="wind"]'),
        rain: [...document.querySelectorAll('[data-rain-line]')].map((e) => e.dataset.rainLine + ':' + e.textContent.trim()),
      })`))
    }
    const lineOk = (r) => /^Offline · forecast from (\w{3} )?\d{1,2}:\d{2} [AP]M · may have changed$/.test(r.line ?? '')
    const r1 = await look(1)
    looked += 1
    console.log(`  offline +1 h: ${JSON.stringify(r1)}`)
    if (!lineOk(r1)) fail(`offline +1 h: the line says ${JSON.stringify(r1.line)}`)
    if (r1.aged !== null) fail(`offline +1 h: the forecast is ${r1.aged}, not as it is`)
    const r2 = await look(2)
    for (const x of r2.rain) if (!x.startsWith('needs-connection:')) fail(`offline +2 h: a saved nowcast said as live: ${x}`)
    const r30 = await look(30)
    looked += 1
    console.log(`  offline +30 h: ${JSON.stringify(r30)}`)
    if (!lineOk(r30) || !/forecast from \w{3} /.test(r30.line ?? '')) fail(`offline +30 h: the line says ${JSON.stringify(r30.line)}, not the saved day and time`)
    if (r30.aged !== 'dim') fail(`offline +30 h: the forecast is ${r30.aged ?? 'as it is'}, not dimmed`)
    if (!r30.weather || !r30.wind) fail('offline +30 h: the forecast tiles are gone (dimmed, not hidden, until 72 h)')
    const r96 = await look(96)
    looked += 1
    console.log(`  offline +4 days: ${JSON.stringify(r96)}`)
    if (r96.aged !== 'old') fail(`offline +4 days: the forecast is ${r96.aged ?? 'as it is'}, not old`)
    if (r96.old !== 'Old forecast · 4 days ›') fail(`offline +4 days: the fold says ${JSON.stringify(r96.old)}`)
    if (r96.sun === null || !/^Sunrise .* · sunset .* · moon \d+%$/.test(r96.sun)) fail(`offline +4 days: no sun and moon up front (${JSON.stringify(r96.sun)})`)
    if (!r96.tide) fail('offline +4 days: no tide up front')
    if (r96.weather || r96.wind) fail('offline +4 days: the saved forecast is up front, not behind a tap')
    await c.page.screenshot({ path: join(OUT, 'refresh-offline-4days.png') })
    await c.page.locator('[data-old-forecast] .hold__btn').click({ timeout: 4000 }).catch(() => fail('offline +4 days: no tap to the saved forecast'))
    await c.page.waitForTimeout(800)
    const shown = await c.page.evaluate(() => !!document.querySelector('.home [data-tile="weather"]') && !!document.querySelector('.home [data-tile="wind"]'))
    if (!shown) fail('offline +4 days: the tap did not show the saved forecast')
    await c.ctx.close()
  },
  async slow3g() {
    const c = await open('slow3g')
    if (c === null) return
    await background(c, 2 * H)
    c.net.delayMs = 3000
    const back = await c.page.evaluate(() => Date.now())
    await foreground(c)
    for (let i = 0; i < 4; i += 1) {
      await c.page.waitForTimeout(2500)
      const r = await read(c.page)
      if (r.engine === 'failed' || r.lines > 0) fail(`slow 3G: said "${r.line}" (engine ${r.engine}) while the answers were only late`)
      tilesClean('slow 3G, on the way', r)
    }
    await freshWithin('slow 3G (every answer 3 s late)', c, back, 30_000)
    await c.ctx.close()
  },
  async pull() {
    const c = await open('pull')
    if (c === null) return
    /* 15 min on (no tick yet at 10 min? the tick runs: let it), then a pull. */
    await c.forward(15 * 60_000)
    await waitFor(c.page, ENGINE_OK, 15_000)
    const sky0 = c.net.sky
    const obs0 = c.net.obs
    const before = await c.page.evaluate(() => Date.now())
    /* A finger: start, four moves and a release, each its own task with a frame between (as a phone delivers them). WebKit here has no Touch constructor: an event carrying the touch list React reads. */
    const send = (type, y) =>
      c.page.evaluate(([type, y]) => {
        const home = document.querySelector('.home.homep')
        if (home === null) return false
        const e = new Event(type, { bubbles: true, cancelable: true })
        const list = y === null ? [] : [{ identifier: 1, target: home, clientX: 195, clientY: y }]
        Object.defineProperty(e, 'touches', { value: list })
        Object.defineProperty(e, 'changedTouches', { value: list })
        home.dispatchEvent(e)
        return true
      }, [type, y])
    let pulled = await send('touchstart', 200)
    for (const y of [230, 260, 300, 340]) {
      await c.page.waitForTimeout(50)
      pulled = (await send('touchmove', y)) && pulled
    }
    const pill = await c.page.evaluate(() => document.querySelector('.homep__pull')?.textContent ?? null)
    await send('touchend', null)
    const after = await c.page.evaluate(() => document.querySelector('.homep__pull')?.textContent ?? null)
    console.log(`    the pull said "${pill}", then "${after}"`)
    if (pill !== 'Release to refresh') fail(`pull: pulled 140 px down and the home said "${pill}", not "Release to refresh"`)
    if (!pulled) {
      fail('pull: could not pull (no Touch in this WebKit)')
      await c.ctx.close()
      return
    }
    await c.page.waitForTimeout(500)
    const r = await freshWithin('pull to refresh', c, before, 15_000)
    console.log(`    sky lines asked ${c.net.sky - sky0}, observation profiles ${c.net.obs - obs0}; Sky tile "${r.sky.slice(0, 60)}"`)
    if (c.net.sky - sky0 === 0) fail('pull: the Sky tile\'s sky request was not asked again (4 Dec 4:24: Sky stayed "3 h ago")')
    await c.ctx.close()
  },
  async failed() {
    const c = await open('failed')
    if (c === null) return
    await background(c, 2 * H)
    c.net.refuseAll = true
    await foreground(c)
    const t0 = Date.now()
    await waitFor(c.page, `document.querySelector('[data-refresh-line="failed"]') !== null`, 40_000)
    const r = await read(c.page)
    looked += 1
    console.log(`  Open-Meteo refusing: line ${JSON.stringify(r.line)} after ${((Date.now() - t0) / 1000).toFixed(1)} s`)
    if (r.lineKind !== 'failed') fail(`Open-Meteo refusing: no "Couldn't refresh" line (engine ${r.engine}, line ${JSON.stringify(r.line)})`)
    else if (!/^Couldn't refresh · showing 4:0\d PM · Retry$/.test(r.line ?? '')) fail(`Open-Meteo refusing: the line says "${r.line}", not "Couldn't refresh · showing 4:0x PM · Retry"`)
    if (r.lines !== 1) fail(`Open-Meteo refusing: ${r.lines} lines, not one`)
    tilesClean('Open-Meteo refusing', r)
    for (const k of ['wind', 'drone', 'sky']) if (r.tiles[k] === undefined || r.tiles[k].value === '' || r.tiles[k].value === '—' || /Didn't load/.test(r.tiles[k].value)) fail(`Open-Meteo refusing: the ${k} tile lost its value ("${r.tiles[k]?.value}")`)
    await c.page.screenshot({ path: join(OUT, 'refresh-failed.png') })
    /* Retry, with Open-Meteo back: fresh. */
    c.net.refuseAll = false
    await c.forward(2 * 60_000)
    const back = await c.page.evaluate(() => Date.now())
    await c.page.getByRole('button', { name: /^Retry$/ }).click({ timeout: 3000 }).catch(() => fail('Open-Meteo refusing: no Retry button to tap'))
    await freshWithin('Retry after Open-Meteo came back', c, back, 15_000)
    await c.ctx.close()
  },
}

try {
  const only = process.argv.slice(3)
  for (const [name, run] of Object.entries(CASES)) {
    if (only.length > 0 && !only.includes(name)) continue
    console.log(`\n### ${name}`)
    await run()
    watchdog.note(name)
  }
} finally {
  await browser.close()
  watchdog.stop()
}

if (looked === 0) {
  console.log('\n=== REFRESH AUDIT ABORTED: nothing was looked at ===')
  process.exit(2)
}
console.log(`\n=== REFRESH PROBLEMS: ${problems} (${looked} looks) ===`)
process.exit(problems === 0 ? 0 : 1)
