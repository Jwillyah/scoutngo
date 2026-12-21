/*
 * THE APP OUTSIDE THE US (Batch SIMPLE-5, addendum B1).
 *
 * Usage:  node scripts/audit-abroad.mjs [screenshot-dir]
 * Exits:  0 clean; 1 a problem found; 2 it could not look.
 *
 * The home opened as a phone opens it (the spot saved, a bare launch) at
 * Lisbon, Bali and Sydney, the gate's fixtures behind it, and then every
 * tile's own page from that home. Checked, as positives
 * (docs/failure-modes.md B and C):
 *
 *   - the app's venue IS the city: the forecast the app itself asked
 *     Open-Meteo for is at the city's coordinate (not the coordinate this
 *     script holds), and no forecast is asked far from it (the name is the
 *     gate's reverse-geocoding fixture's, "Fixture Place", everywhere)
 *   - every tile shows a value or a plain fallback in words: no light-bar
 *     skeleton left after the wait, no lone dash with nothing beside it
 *   - every tile's page opens and, after the wait, has words on it and no
 *     line still saying it is on its way ("…" at the end, a skeleton)
 *   - zero console errors and zero page errors, on the home and every page
 *   - no request to a US-only source (NOAA tides and buoys, the NWS, the
 *     FAA's services, the Census geocoder) leaves the phone from a spot
 *     outside the US (src/core/usOnly.ts)
 *
 * It counts the tiles and pages it looked at and fails on zero.
 */
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, devices } from './gate/playwright.mjs'
import { ensureApp, findChrome, guardAudit, homeTile, startWatchdog, APP_ORIGIN } from './preflight.mjs'
import { placeKey } from '../src/core/venueName.ts'

guardAudit('abroad')
const watchdog = startWatchdog('abroad', 900_000)
const OUT = process.argv[2] ?? join(process.env.SCOUTNGO_OUT ?? tmpdir(), 'abroad')
mkdirSync(OUT, { recursive: true })
await ensureApp()

/* The three cities of addendum B1. Coordinates: the city centre, Kuta beach for Bali, as published by each city's own map (read 5 Dec 2026). */
const CITIES = [
  { name: 'Lisbon', lat: 38.7223, lon: -9.1393 },
  { name: 'Bali', lat: -8.7184, lon: 115.1686 },
  { name: 'Sydney', lat: -33.8688, lon: 151.2093 },
]
const CLOCK = '2026-11-02T15:30:00Z'
/* The US-only hosts (src/core/usOnly.ts US_ONLY_HOSTS says why each is). */
const US_ONLY = /^(api\.tidesandcurrents\.noaa\.gov|api\.weather\.gov|www\.ndbc\.noaa\.gov|geocoding\.geo\.census\.gov|tfr\.faa\.gov)$|services6\.arcgis\.com/
/* A line still on its way: the app's loading words end in an ellipsis. */
const WAITING = /…\s*$/

let problems = 0
let tilesLooked = 0
let pagesLooked = 0
let citiesLooked = 0
const fail = (why) => {
  console.log('      PROBLEM: ' + why)
  problems += 1
}

const HOME = `JSON.stringify((() => {
  const home = document.querySelector('.home.homep')
  if (!home) return null
  const tiles = [...home.querySelectorAll('[data-tile]')].map((t) => ({
    kind: t.dataset.tile,
    loading: t.hasAttribute('data-loading') || t.querySelector('.hskel') !== null,
    value: (t.querySelector('.htile__value, .hwtile__temp')?.textContent ?? '').trim(),
    line: [...t.querySelectorAll('.htile__line, .hwtile__line')].map((e) => (e.textContent ?? '').trim()).filter((x) => x !== '').join(' | '),
    text: (t.textContent ?? '').replace(/\\s+/g, ' ').trim().slice(0, 140),
  }))
  return { spot: (home.querySelector('.homep__spot')?.textContent ?? '').trim(), tiles }
})())`

const PAGE = `JSON.stringify((() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && !e.closest('[inert]') }
  const home = document.querySelector('.home.homep')
  /* A page can open over the home with the home still laid out beneath: what is on top in the middle of the glass is what is shown. */
  const mid = document.elementFromPoint(innerWidth / 2, innerHeight / 2)
  const onHome = home !== null && mid !== null && home.contains(mid)
  const text = (document.body.innerText ?? '').trim()
  const waiting = text.split('\\n').map((l) => l.trim()).filter((l) => /…\\s*$/.test(l))
  const skel = [...document.querySelectorAll('.hskel, [aria-busy="true"]')].filter(vis).length
  return { onHome, chars: text.length, waiting, skel, head: text.replace(/\\s+/g, ' ').slice(0, 160) }
})())`

const browser = await chromium.launch({ executablePath: findChrome() })
try {
  for (const city of CITIES) {
    const spot = { at: { lat: city.lat, lon: city.lon }, name: { key: placeKey(String(city.lat), String(city.lon)), name: city.name }, shootKind: 'sunset', platform: 'both', reachMeters: 2000 }
    const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
    await ctx.addInitScript((s) => {
      Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })
      try {
        localStorage.setItem('scoutngo.landing.v1', 'true')
        localStorage.setItem('scoutngo.nearMe.v1', 'off')
        localStorage.removeItem('scoutngo.persona.v1')
        localStorage.setItem('scoutngo.lastSetup.v1', JSON.stringify(s))
      } catch {
        /* about:blank */
      }
    }, spot)
    const page = await ctx.newPage()
    const errors = []
    const forecastAt = []
    const usOnly = []
    let where = 'home'
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`${where}: ${m.text().slice(0, 200)}`)
    })
    page.on('pageerror', (e) => errors.push(`${where}: page error ${String(e?.message ?? e).slice(0, 200)}`))
    page.on('request', (r) => {
      const u = new URL(r.url())
      const om = u.pathname.endsWith('/api/forecast') ? u.searchParams : /open-meteo\.com$/.test(u.hostname) ? u.searchParams : null
      if (om !== null && om.get('latitude') !== null) forecastAt.push([Number(om.get('latitude').split(',')[0]), Number(om.get('longitude').split(',')[0])])
      /*
       * SIMPLE-8d-1e: weather.gov for a place goes through this app's NOAA function: still a US-only
       * source. Its lightning question (nowCOAST) is not one (src/core/usOnly.ts), as before.
       */
      const noaa = u.pathname === '/api/noaa' ? (r.postDataJSON() ?? {}).ask : null
      if (US_ONLY.test(u.hostname) || (noaa !== null && noaa !== 'lightning')) usOnly.push(`${where}: ${u.hostname}${u.pathname}${noaa === null ? '' : ` (${noaa})`}`)
    })
    await page.clock.install({ time: new Date(CLOCK) })
    await page.clock.resume()
    await page.goto(`${APP_ORIGIN}/`)
    const ev = (js) => page.evaluate(js)
    const wait = (ms) => page.waitForTimeout(ms)

    /* The home: wait for every tile to leave its skeleton, up to 25 s. */
    let home = null
    const t0 = Date.now()
    while (Date.now() - t0 < 25_000) {
      await wait(500)
      home = JSON.parse(await ev(HOME))
      if (home !== null && home.tiles.length > 0 && home.tiles.every((t) => !t.loading)) break
    }
    await wait(1500)
    home = JSON.parse(await ev(HOME))
    watchdog.note(`${city.name} home`)
    await page.screenshot({ path: join(OUT, `${city.name.toLowerCase()}-home.png`) })
    console.log(`\n### ${city.name} (${city.lat}, ${city.lon})`)
    if (home === null || home.tiles.length === 0) {
      fail(`${city.name}: no home with tiles on screen`)
      await ctx.close()
      continue
    }

    /* Failure mode C: the app's own venue, by what it asked for. */
    const near = forecastAt.filter(([la, lo]) => Math.abs(la - city.lat) < 0.05 && Math.abs(lo - city.lon) < 0.05).length
    const far = forecastAt.filter(([la, lo]) => Math.abs(la - city.lat) > 1 || Math.abs(lo - city.lon) > 1)
    console.log(`  spot "${home.spot}" · ${forecastAt.length} forecast requests, ${near} at ${city.name}`)
    if (near === 0) fail(`${city.name}: the app asked for no forecast at ${city.name} (${forecastAt.slice(0, 3).map((p) => p.join(',')).join(' ; ') || 'none'}): its venue is not the city`)
    if (far.length > 0) fail(`${city.name}: the app asked for a forecast far from ${city.name}: ${far[0].join(',')}`)
    /* The name is not checked: the gate's reverse-geocoding fixture names every place "Fixture Place". The forecast's coordinate above is the app's venue. */

    for (const t of home.tiles) {
      tilesLooked += 1
      console.log(`  tile ${t.kind}: ${t.text}`)
      if (t.loading) fail(`${city.name}: the ${t.kind} tile is still a skeleton after 25 s`)
      else if ((t.value === '' || t.value === '—') && t.line === '') fail(`${city.name}: the ${t.kind} tile shows a dash and nothing else ("${t.text}")`)
      if (WAITING.test(t.value) || WAITING.test(t.line)) fail(`${city.name}: the ${t.kind} tile still says it is on its way ("${t.text}")`)
    }

    /* Every tile's page, from the home. */
    for (const t of home.tiles) {
      where = `${t.kind} page`
      const r = await homeTile(ev, wait, t.kind)
      if (r !== 'ok') {
        fail(`${city.name}: could not open the ${t.kind} page (${r})`)
        continue
      }
      await wait(8000)
      const p = JSON.parse(await ev(PAGE))
      watchdog.note(`${city.name} ${t.kind} page`)
      await page.screenshot({ path: join(OUT, `${city.name.toLowerCase()}-${t.kind}.png`) })
      if (p.onHome) {
        fail(`${city.name}: a tap on the ${t.kind} tile left the home on screen`)
        continue
      }
      pagesLooked += 1
      console.log(`  page ${t.kind}: ${p.chars} chars · ${p.head}`)
      if (p.chars < 40) fail(`${city.name}: the ${t.kind} page is blank (${p.chars} characters)`)
      if (p.skel > 0) fail(`${city.name}: the ${t.kind} page still shows ${p.skel} skeleton bars after 8 s`)
      for (const w of p.waiting) fail(`${city.name}: the ${t.kind} page still says "${w}" after 8 s`)
    }

    for (const e of errors) fail(`${city.name}: console error on the ${e}`)
    for (const u of [...new Set(usOnly)]) fail(`${city.name}: a US-only source was asked from outside the US: ${u}`)
    citiesLooked += 1
    await ctx.close()
  }
} finally {
  await browser.close()
}

if (citiesLooked === 0 || tilesLooked === 0 || pagesLooked === 0) {
  console.log(`\n=== ABROAD AUDIT ABORTED: looked at ${citiesLooked} cities, ${tilesLooked} tiles, ${pagesLooked} pages ===`)
  process.exit(2)
}
console.log(`\n=== ABROAD PROBLEMS: ${problems} (${citiesLooked} cities, ${tilesLooked} tiles, ${pagesLooked} pages) ===`)
watchdog.stop()
process.exit(problems === 0 ? 0 : 1)
