/*
 * ONE HOME OPEN, TIMED (Batch SIMPLE-7, H7): the phone, the network and the
 * marks that scripts/measure-home-speed.mjs (the measurement) and
 * scripts/audit-speed.mjs (the gate's budget) share, so the gate holds the
 * number the measurement reports and not a cousin of it.
 *
 * The phone: Chromium at 390 x 844 (Pixel 7 profile), CPU throttled 4x. The
 * network: Lighthouse mobile slow 4G as DevTools applies it, 562.5 ms added to
 * each request, 1474.56 kbit/s down, 675 kbit/s up. See the head of
 * scripts/measure-home-speed.mjs for what each mark means and why Date alone
 * is shifted (never Playwright's clock).
 */
import { devices } from './playwright.mjs'
import { APP_ORIGIN } from '../preflight.mjs'

export const CPU = 4
/* Lighthouse mobile slow 4G, DevTools-applied: 150 ms RTT x 3.75, 1.6 Mbit/s x 0.9, 750 kbit/s x 0.9. */
export const NET = { latencyMs: 562.5, downKbps: 1474.56, upKbps: 675 }
export const QUIET_MS = 2000
export const CAP_MS = 30_000
export const SPOT = { at: { lat: 36.8435575, lon: -75.9713104 }, name: { key: 'x', name: 'Virginia Beach Fishing Pier' }, shootKind: 'sunset', platform: 'both', reachMeters: 2000 }
export const CLOCK = new Date('2026-11-02T14:00:00Z')

/* In the page, first: Date moved by a fixed offset (the fixtures' week), running at the real rate; performance untouched. */
export function shiftDate(offset) {
  const Real = Date
  class Shifted extends Real {
    constructor(...a) {
      if (a.length === 0) super(Real.now() + offset)
      else super(...a)
    }
    static now() {
      return Real.now() + offset
    }
  }
  globalThis.Date = Shifted
}

/*
 * In the page, first: /api/home's answer stamped on the page's clock.
 * api/home.ts stamps its answer `at` with the server's own clock, and the
 * app drops an answer stamped more than a minute ahead of the phone's
 * (src/lib/homeBoot.ts bootAnswers). With the page's Date moved back to the
 * fixtures' week and the server's not, every boot answer was dropped and the
 * home asked Open-Meteo again after its code came down (SIMPLE-7, H7: the
 * runs of 6-7 Dec timed that). On a phone the two clocks agree; here the
 * answer's `at` is moved by the same offset as Date, nothing else changed.
 */
export function shiftHomeAnswer(offset) {
  const realFetch = globalThis.fetch.bind(globalThis)
  globalThis.fetch = async (input, init) => {
    const r = await realFetch(input, init)
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (!/^\/api\/home\?|\/\/[^/]+\/api\/home\?/.test(url) || !r.ok) return r
    const body = await r.json()
    if (body !== null && typeof body === 'object' && typeof body.at === 'number') body.at += offset
    return new Response(JSON.stringify(body), { status: r.status, statusText: r.statusText, headers: r.headers })
  }
}

/* In the page, before any of the app: the marks, from native clocks. */
export function marks() {
  const w = window
  const now = () => performance.now()
  const m = (w.__speed = { fcp: null, firstNumber: null, allTiles: null, tilesSeen: 0 })
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (e.name === 'first-contentful-paint' && m.fcp === null) m.fcp = e.startTime
    }).observe({ type: 'paint', buffered: true })
  } catch {
    /* no paint timing: the number stays null and the script says so */
  }
  const look = () => {
    const tiles = [...document.querySelectorAll('.hwtile[data-tile], .htile[data-tile]')]
    if (m.firstNumber === null) {
      for (const t of tiles) {
        if (t.hasAttribute('data-loading')) continue
        const v = t.querySelector('.hwtile__temp, .htile__value')
        if (v !== null && /\d/.test(v.textContent ?? '')) {
          m.firstNumber = now()
          break
        }
      }
    }
    if (m.allTiles === null) {
      const weather = tiles.filter((t) => t.classList.contains('hwtile')).length
      const others = tiles.length - weather
      if (weather >= 1 && others >= 3 && tiles.every((t) => !t.hasAttribute('data-loading') && t.querySelector('.hskel') === null)) {
        m.allTiles = now()
        m.tilesSeen = tiles.length
      }
    }
  }
  new MutationObserver(look).observe(document, { subtree: true, childList: true, attributes: true, characterData: true })
}

export const mask = (url) => {
  try {
    const u = new URL(url)
    return `${u.host}${u.pathname.replace(/-?\d+\.\d+/g, '#')}`
  } catch {
    return url.slice(0, 80)
  }
}

/**
 * A new phone: a context with the spot seeded (as the gate does), the
 * fixtures' week, the marks, the request log and the throttles. `gzipCookie`:
 * ask the gate's server for gzipped code with a cookie on the app's origin
 * (scripts/gate/server.mjs), for a run against the gate's own server, which
 * sends it uncompressed to every other audit.
 */
export async function speedPhone(browser, { gzipCookie = false, shiftAnswer = true } = {}) {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
  if (gzipCookie) await ctx.addCookies([{ name: 'scoutngo_gzip', value: '1', url: APP_ORIGIN }])
  await ctx.addInitScript((spot) => {
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })
    localStorage.setItem('scoutngo.landing.v1', 'true')
    localStorage.setItem('scoutngo.nearMe.v1', 'off')
    localStorage.setItem('scoutngo.persona.v1', 'shoot')
    if (!localStorage.getItem('scoutngo.lastSetup.v1')) localStorage.setItem('scoutngo.lastSetup.v1', JSON.stringify(spot))
  }, SPOT)
  const offset = CLOCK.getTime() - Date.now()
  await ctx.addInitScript(shiftDate, offset)
  /* shiftAnswer false: as the runs before SIMPLE-7 H7 timed it (every boot answer dropped); kept to show the difference. */
  if (shiftAnswer) await ctx.addInitScript(shiftHomeAnswer, offset)
  await ctx.addInitScript(marks)
  const page = await ctx.newPage()
  const cdp = await ctx.newCDPSession(page)
  const log = []
  const byId = new Map()
  cdp.on('Network.requestWillBeSent', (e) => {
    if (e.request.url.startsWith('data:') || e.request.url.startsWith('blob:')) return
    if (byId.has(e.requestId)) return /* a redirect: one request */
    const r = { url: mask(e.request.url), type: e.type ?? '?', startWall: Date.now(), t: e.timestamp }
    byId.set(e.requestId, r)
    log.push(r)
  })
  cdp.on('Network.responseReceived', (e) => {
    const r = byId.get(e.requestId)
    if (r !== undefined) {
      r.status = e.response.status
      r.cached = e.response.fromDiskCache === true || e.response.fromServiceWorker === true || e.response.fromPrefetchCache === true
    }
  })
  cdp.on('Network.requestServedFromCache', (e) => {
    const r = byId.get(e.requestId)
    if (r !== undefined) r.cached = true
  })
  cdp.on('Network.loadingFinished', (e) => {
    const r = byId.get(e.requestId)
    if (r !== undefined) {
      r.endWall = Date.now()
      r.bytes = e.encodedDataLength
      /* Nothing on the wire for a finished request: served from the HTTP cache (an in-memory profile reports no fromDiskCache). */
      if (e.encodedDataLength === 0) r.cached = true
    }
  })
  cdp.on('Network.loadingFailed', (e) => {
    const r = byId.get(e.requestId)
    if (r !== undefined) {
      r.endWall = Date.now()
      r.failed = e.errorText
    }
  })
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: NET.latencyMs, downloadThroughput: (NET.downKbps * 1024) / 8, uploadThroughput: (NET.upKbps * 1024) / 8 })
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU })
  /* A new open starts a new log; the request ids of the last one are forgotten. */
  const open = async () => {
    byId.clear()
    return openHome(page, log)
  }
  return { ctx, page, cdp, log, open }
}

/** Open the home and wait until every tile is drawn and the network has been quiet QUIET_MS (cap CAP_MS). */
export async function openHome(page, log) {
  log.length = 0
  const t0 = Date.now()
  await page.goto(`${APP_ORIGIN}/`, { waitUntil: 'commit' })
  for (;;) {
    await page.waitForTimeout(250)
    const s = await page.evaluate(() => window.__speed ?? null).catch(() => null)
    if (s === null) continue
    const last = Math.max(t0, ...log.map((r) => r.endWall ?? r.startWall))
    const open = log.some((r) => r.endWall === undefined)
    if (Date.now() - t0 > CAP_MS) break
    if (s.allTiles !== null && !open && Date.now() - last > QUIET_MS) break
  }
  const s = await page.evaluate(() => window.__speed)
  const done = log.filter((r) => r.endWall !== undefined)
  const net = done.filter((r) => !r.cached)
  return {
    fcp: s.fcp,
    firstNumber: s.firstNumber,
    allTiles: s.allTiles,
    tiles: s.tilesSeen,
    requests: log.length,
    network: net.length,
    cached: done.length - net.length,
    failed: log.filter((r) => r.failed).length,
    kb: net.reduce((a, r) => a + (r.bytes ?? 0), 0) / 1024,
    /* Asked before every tile was drawn: the home's own requests, not the idle work after it. */
    beforeTiles: s.allTiles === null ? log.length : log.filter((r) => (r.t - (log[0]?.t ?? 0)) * 1000 <= s.allTiles).length,
    kbBeforeTiles: (s.allTiles === null ? net : net.filter((r) => (r.t - (log[0]?.t ?? 0)) * 1000 <= s.allTiles)).reduce((a, r) => a + (r.bytes ?? 0), 0) / 1024,
    list: log.map((r) => ({ ...r })),
  }
}

/** The median of three (or of any count), null when any open never showed it. */
export function median(values) {
  if (values.some((v) => v === null || v === undefined)) return null
  const s = [...values].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}
