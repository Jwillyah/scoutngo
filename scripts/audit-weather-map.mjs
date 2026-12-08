/*
 * THE WEATHER MAP: EVERY WAY IN OPENS WHAT IT PROMISES (Batch SIMPLE-5,
 * addendum B3; batch Section 5 items 5-6).
 *
 * Usage:  node scripts/audit-weather-map.mjs [screenshot-dir]
 * Exits:  0 clean; 1 a problem; 2 could not look.
 *
 * Evidence it holds (4 Dec): Wind opened at street-level satellite with wind
 * streaks over rooftops; "Toronto" sat under the layer chip; "Cape He…" was
 * cut; "Wind · Blend · surface"; "Rain up to 0%" beside a drawn shower.
 *
 * From the home as a phone opens it (the spot saved, a bare launch), each way
 * in: the Wind tile, the Weather tile's "map ›", the Sky tile's "clouds map ›",
 * and the Map button with a layer kept from before. For each it asserts the
 * IDENTITY of what is on screen, three ways that must agree
 * (docs/failure-modes.md C):
 *   - the address says ?layer=<it>&t=now
 *   - the bar's active chip (aria-checked) is that layer, and so is the map's
 *     own word (data-weather-layer)
 *   - the map is regional: centred within 10 km of the spot, 150-400 km
 *     across (src/core/weatherMapRoute.ts), never street level; the ground is
 *     the dark vector map (no imagery layer visible)
 * and, on screen:
 *   - the chip is plain words ("Wind at ground level", "Rain radar · 5:20 PM")
 *   - no map label under a control (src/core/mapLabels.ts MAP_CONTROLS), and
 *     at least one label to look at on some layer, or it could not look
 *   - on Radar: the legend with its unit and five numbers, on screen; the
 *     forecast chance named as the forecast's, never "Rain up to"
 *   - the readout card's station name is not cut
 *   - G7 (addendum 6): only the selected layer draws: no radar, satellite or
 *     cloud field visible under another layer
 * And a morning (9:18 AM, 6 Dec: Wind opened at "Sun 5 AM"): the Wind tile
 * opens the bar on this minute and it stays there.
 * Then: Wind → Radar → Clouds on the bar keeps the same map (its data-map-id),
 * and Back (the browser's) leaves for the home with the address put back.
 * And the pages' map icons (addendum 4, E3: Sky color and the Surf tabs
 * opened the old planner map, satellite and its layer sheet): Tide and Surf's
 * detail pages open the Weather map on Wind and Back is the page again; Sky
 * color opens it on Clouds; the Weather page on Radar (src/core/mapDoor.ts).
 *
 * And H8 (SIMPLE-6, 6 Dec 4:20 PM near Norfolk: the Radar opened on the
 * 3:30 PM frame, and that frame covered a dry Hampton Roads in blue and green
 * "rain"): a dry afternoon, as it was. Iowa State's composite time stuck at
 * 3:30 (its composite stopped 3:10-4:05 PM), the satellite's infrared picture
 * of that day's cold cloud (scripts/gate/tiles/goes/), and the rain service raining
 * only where it has no radar (its satellite estimate). The radar must open on
 * the newest scan, say "latest", and on every frame of the loop draw no
 * pixel within 100 mi of Virginia Beach (the glass with the radar shown
 * against hidden). Then the ⋯ menu's "Satellite rain estimate" turned on must
 * draw rain past radar's reach, or it could not look.
 *
 * At 390 × 844 tab and home screen, 390 × 664 (WebKit) and 412 × 915
 * (Chromium). Screenshots of every look are the contact sheet's frames.
 */
import { mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { decodePng, encodePng } from '../src/lib/png.ts'
import { nexradTileShares } from '../src/core/nexradCoverage.ts'
import { chromium, devices, webkit } from './gate/playwright.mjs'
import { ensureApp, findChrome, guardAudit, startWatchdog, APP_ORIGIN } from './preflight.mjs'
import { MAP_CONTROLS } from '../src/core/mapLabels.ts'
import { STREET_ZOOM, viewSpanKm, LAST_LAYER_KEY } from '../src/core/weatherMapRoute.ts'

guardAudit('weather map')
const watchdog = startWatchdog('weather map', 900_000)
const OUT = process.argv[2] ?? join(process.env.SCOUTNGO_OUT ?? tmpdir(), 'weather-map')
mkdirSync(OUT, { recursive: true })
await ensureApp()

const SPOT = { at: { lat: 36.8435575, lon: -75.9713104 }, name: { key: 'x', name: 'Virginia Beach Fishing Pier' }, shootKind: 'sunset', platform: 'both', reachMeters: 2000 }
const LOOKS = [
  ['tab 390x844', 'webkit', { width: 390, height: 844 }, { top: 0, bottom: 0 }],
  ['standalone 390x844', 'webkit', { width: 390, height: 844 }, { top: 47, bottom: 34 }],
  ['tab 390x664', 'webkit', { width: 390, height: 664 }, { top: 0, bottom: 0 }],
  ['android 412x915', 'chromium', { width: 412, height: 915 }, { top: 0, bottom: 0 }],
]
/* The ways in: what to tap on the home, and the layer it promises. */
const ENTRIES = [
  ['wind tile', '.htile[data-tile="wind"] .htile__open', 'wind', null],
  ['weather tile rain line', '[data-weather-map="radar"]', 'radar', null],
  ['sky tile clouds map', '[data-map-hint="clouds"]', 'clouds', null],
  ['map button, radar kept', '.hdock__map', 'radar', 'radar'],
]
const CHIP = { wind: /^Wind at (ground level|400 ft)$/, radar: /^Rain radar( · \d{1,2}:\d{2}\s?[AP]M)?$/, clouds: /^Clouds( · \d{1,2}:\d{2}\s?[AP]M)?$/ }
const CLOCK = '2026-11-02T20:00:00Z'

let problems = 0
const looked = { entries: 0, labels: 0, legends: 0, switches: 0, backs: 0 }
const fail = (why) => {
  console.log('      PROBLEM: ' + why)
  problems += 1
}

const READ = (controls) => `JSON.stringify((() => {
  const m = window.__probe?.map ?? null
  const box = document.querySelector('.map__canvas')
  const root = document.querySelector('[data-weather-layer]')
  const chipOn = document.querySelector('.ltl__chip[aria-checked="true"]')
  const source = document.querySelector('[data-layer-source]')
  const c = box?.getBoundingClientRect() ?? null
  const ctrls = c === null ? [] : [...document.querySelectorAll(${JSON.stringify(controls)})].filter((e) => {
    if (e.closest('.mlabels') !== null) return false
    if (box.contains(e) && !e.closest('.lmark__card')) return false
    const r = e.getBoundingClientRect(); const st = getComputedStyle(e)
    if (r.width === 0 || r.height === 0 || st.visibility === 'hidden' || st.display === 'none' || st.opacity === '0') return false
    return r.width * r.height <= (c.width * c.height) / 2 && r.right > c.left && r.left < c.right && r.bottom > c.top && r.top < c.bottom
  }).map((e) => { const r = e.getBoundingClientRect(); return { n: (e.getAttribute('class') ?? e.tagName).split(' ')[0], l: r.left, t: r.top, r: r.right, b: r.bottom } })
  const labels = [...document.querySelectorAll('.mlabel')].map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent, l: r.left, top: r.top, r: r.right, b: r.bottom } })
  const legend = document.querySelector('[data-legend-unit]')
  const lr = legend?.getBoundingClientRect() ?? null
  const name = document.querySelector('.lmark__name')
  const vis = (id) => { try { return m?.getLayer(id) ? m.getLayoutProperty(id, 'visibility') ?? 'visible' : 'none' } catch { return 'none' } }
  /* G7: only the selected layer draws. Another weather layer visible under it (and not faded to nothing) is named. */
  const on = root?.dataset.weatherLayer ?? null
  const op = (l) => { try { const v = l.type === 'raster' ? m.getPaintProperty(l.id, 'raster-opacity') : l.type === 'fill' ? m.getPaintProperty(l.id, 'fill-opacity') : 1; return typeof v === 'number' ? v : 1 } catch { return 1 } }
  /* The style mid-load (a map just built) has no layers to name yet. */
  const others = m === null ? [] : (m.getStyle()?.layers ?? []).filter((l) => vis(l.id) !== 'none' && op(l) > 0 && ((on !== 'radar' && /^radar/.test(l.id)) || (on !== 'clouds' && /^(goes-sky|cloud-field|cloud-forecast)/.test(l.id)))).map((l) => l.id)
  return {
    others,
    url: location.search,
    layer: root?.dataset.weatherLayer ?? null,
    chipOn: chipOn?.dataset.layerPick ?? null,
    chip: source?.textContent?.trim() ?? null,
    title: document.querySelector('[data-weather-map-title]')?.textContent ?? null,
    zoom: m?.getZoom() ?? null,
    centre: m ? m.getCenter() : null,
    width: c?.width ?? null,
    mapId: box?.dataset.mapId ?? null,
    imagery: vis('esri') !== 'none' || vis('esri-underlay') !== 'none',
    vector: vis('ofm-bg') !== 'none',
    controls: ctrls,
    labels,
    legend: legend === null ? null : { unit: legend.dataset.legendUnit, ticks: legend.querySelectorAll('.wlay__ticks > span').length, on: lr.top >= 0 && lr.bottom <= innerHeight && lr.left >= 0 && lr.right <= innerWidth },
    rainWord: document.querySelector('.wlay__rainword')?.textContent ?? null,
    nameCut: name === null ? null : name.scrollWidth > name.clientWidth + 1,
    home: document.querySelector('.home.homep') !== null,
  }
})())`

const km = (a, b) => {
  const R = 6371
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLon = ((b.lng - a.lon) * Math.PI) / 180
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

function checkState(name, want, s) {
  if (!new RegExp(`[?&]layer=${want}(&|$)`).test(s.url) || !/[?&]t=now(&|$)/.test(s.url)) fail(`${name}: the address is "${s.url}", not ?layer=${want}&t=now`)
  if (s.chipOn !== want) fail(`${name}: the bar's active chip is ${s.chipOn}, not ${want}`)
  if (s.layer !== want) fail(`${name}: the map's layer is ${s.layer}, not ${want}`)
  if (s.zoom === null || s.centre === null || s.width === null) {
    fail(`${name}: no map to measure (probe missing)`)
    return
  }
  const span = viewSpanKm(SPOT.at.lat, s.width, s.zoom)
  const off = km(SPOT.at, s.centre)
  console.log(`    ${name}: ${s.url} · chip "${s.chip}" · zoom ${s.zoom.toFixed(2)}, ${Math.round(span)} km across, centre ${off.toFixed(1)} km off the spot · ${s.labels.length} labels · map ${s.mapId}`)
  if (s.zoom >= STREET_ZOOM || span < 150 || span > 400) fail(`${name}: the map is ${Math.round(span)} km across at zoom ${s.zoom.toFixed(1)}, not regional (150-400 km)`)
  if (off > 10) fail(`${name}: the map's centre is ${off.toFixed(1)} km from the spot`)
  if (s.imagery) fail(`${name}: satellite imagery is drawn under the weather layer`)
  if (s.others.length > 0) fail(`${name}: with ${want} selected another weather layer draws: ${s.others.join(', ')}`)
  if (!s.vector) fail(`${name}: the dark vector map is not on`)
  if (s.chip === null || !CHIP[want].test(s.chip)) fail(`${name}: the chip reads "${s.chip}", not plain words for ${want}`)
  if (s.chip !== null && /blend|surface|ecmwf|gfs|hrrr/i.test(s.chip)) fail(`${name}: jargon in the chip "${s.chip}"`)
  for (const l of s.labels) {
    looked.labels += 1
    for (const k of s.controls) if (l.l < k.r && k.l < l.r && l.top < k.b && k.t < l.b) fail(`${name}: the label "${l.t}" sits under ${k.n}`)
  }
  if (want === 'radar') {
    if (s.legend === null) fail(`${name}: no radar legend`)
    else {
      looked.legends += 1
      if (!/^(in|mm)\/h$/.test(s.legend.unit ?? '')) fail(`${name}: the legend's unit is "${s.legend.unit}"`)
      if (s.legend.ticks !== 5) fail(`${name}: the legend has ${s.legend.ticks} numbers, not 5`)
      if (!s.legend.on) fail(`${name}: the legend runs off the screen`)
    }
    if (s.rainWord !== null && /^Rain up to/.test(s.rainWord)) fail(`${name}: "${s.rainWord}" reads as the radar's`)
  }
  if (s.nameCut === true) fail(`${name}: the readout card's station name is cut`)
}

const browsers = {}
try {
  for (const [label, engine, viewport, insets] of LOOKS) {
    browsers[engine] ??= engine === 'webkit' ? await webkit.launch() : await chromium.launch({ executablePath: findChrome() })
    for (const [entry, selector, want, kept] of ENTRIES) {
      const name = `${label}, ${entry}`
      watchdog.note(name)
      const ctx = await browsers[engine].newContext({ ...(engine === 'webkit' ? devices['iPhone 13'] : devices['Pixel 7']), viewport, serviceWorkers: 'block' })
      await ctx.addInitScript(([spot, top, bottom, kept, key]) => {
        Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })
        try {
          localStorage.setItem('scoutngo.landing.v1', 'true')
          localStorage.setItem('scoutngo.nearMe.v1', 'off')
          localStorage.setItem('scoutngo.persona.v1', 'shoot')
          if (!localStorage.getItem('scoutngo.lastSetup.v1')) localStorage.setItem('scoutngo.lastSetup.v1', JSON.stringify(spot))
          if (kept !== null && sessionStorage.getItem('wmap-kept') === null) {
            localStorage.setItem(key, kept)
            sessionStorage.setItem('wmap-kept', '1')
          }
        } catch {
          /* about:blank */
        }
        const add = () => {
          const s = document.createElement('style')
          s.textContent = `:root{--safe-top:${top}px!important;--safe-bottom:${bottom}px!important}`
          document.head.appendChild(s)
        }
        if (document.head) add()
        else document.addEventListener('DOMContentLoaded', add)
      }, [SPOT, insets.top, insets.bottom, kept, LAST_LAYER_KEY])
      const page = await ctx.newPage()
      await page.clock.install({ time: new Date(CLOCK) })
      await page.clock.resume()
      await page.goto(`${APP_ORIGIN}/`)
      try {
        await page.waitForSelector('.home.homep', { timeout: 20_000 })
        /* The map is not built yet (it mounts when opened): ?probe=1 lets the audit read the map it builds. */
        await page.evaluate(() => history.replaceState(null, '', '/?probe=1'))
        await page.waitForSelector(selector, { timeout: 20_000 })
        await page.waitForTimeout(1500)
        /* The home with its "map ›" hints, once per look, for the contact sheet. */
        if (entry === 'wind tile') await page.screenshot({ path: join(OUT, `${label.replace(/\W+/g, '-')}-home.png`) })
        await page.click(selector)
        let s = null
        for (let i = 0; i < 40; i += 1) {
          await page.waitForTimeout(250)
          s = JSON.parse(await page.evaluate(READ(MAP_CONTROLS)))
          if (s.layer === want && s.chipOn === want && s.zoom !== null) break
        }
        /* The tiles and the labels settle. */
        await page.waitForTimeout(2500)
        s = JSON.parse(await page.evaluate(READ(MAP_CONTROLS)))
        looked.entries += 1
        checkState(name, want, s)
        await page.screenshot({ path: join(OUT, `${label.replace(/\W+/g, '-')}-${want}-${entry.replace(/\W+/g, '-')}.png`) })

        if (entry === 'wind tile') {
          /* Switching layers keeps the map: the same box, the same id. */
          const id = s.mapId
          for (const next of ['radar', 'clouds', 'wind']) {
            await page.click(`.ltl__chip[data-layer-pick="${next}"]`)
            let t = null
            for (let i = 0; i < 20; i += 1) {
              await page.waitForTimeout(150)
              t = JSON.parse(await page.evaluate(READ(MAP_CONTROLS)))
              if (t.layer === next && t.chipOn === next) break
            }
            await page.waitForTimeout(1500)
            t = JSON.parse(await page.evaluate(READ(MAP_CONTROLS)))
            looked.switches += 1
            if (t.mapId !== id) fail(`${name}: switching to ${next} built another map (${id} → ${t.mapId})`)
            if (t.layer !== next || !new RegExp(`layer=${next}`).test(t.url)) fail(`${name}: switched to ${next}, the map says ${t.layer} and the address "${t.url}"`)
            checkState(`${name} → ${next}`, next, t)
            if (label === 'tab 390x844' || label === 'standalone 390x844' || label === 'tab 390x664' || label === 'android 412x915') await page.screenshot({ path: join(OUT, `${label.replace(/\W+/g, '-')}-${next}-switched.png`) })
          }
        }
        /* Back leaves the Weather map for the home, and the address forgets the layer. */
        await page.goBack()
        let b = null
        for (let i = 0; i < 20; i += 1) {
          await page.waitForTimeout(250)
          b = JSON.parse(await page.evaluate(READ(MAP_CONTROLS)))
          if (b.home) break
        }
        looked.backs += 1
        if (!b.home) fail(`${name}: Back did not bring the home back (${b.url})`)
        if (/[?&]layer=/.test(b.url)) fail(`${name}: after Back the address still names a layer: ${b.url}`)
      } catch (error) {
        fail(`${name}: could not look: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`)
      }
      await ctx.close()
    }
  }
  /*
   * G7 (addendum 6, 6 Dec 9:18: a fresh install's Wind opened at "Sun 5 AM").
   * A morning, away from the default afternoon window: the Wind tile opens
   * the bar on this minute, and it is still there once everything has come in.
   */
  {
    const MORNING = '2026-12-06T14:18:00Z'
    const WANT = 'Sun 9:18 AM'
    const name = 'tab 390x844, wind tile at 9:18 AM'
    watchdog.note(name)
    const ctx = await browsers.webkit.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, serviceWorkers: 'block', timezoneId: 'America/New_York' })
    await ctx.addInitScript((spot) => {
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
    try {
      await page.clock.install({ time: new Date(MORNING) })
      await page.clock.resume()
      await page.goto(`${APP_ORIGIN}/`)
      await page.waitForSelector('.home.homep', { timeout: 20_000 })
      await page.evaluate(() => history.replaceState(null, '', '/?probe=1'))
      await page.waitForSelector(ENTRIES[0][1], { timeout: 20_000 })
      await page.waitForTimeout(1500)
      await page.click(ENTRIES[0][1])
      for (const wait of [2500, 6000]) {
        await page.waitForTimeout(wait)
        const t = await page.evaluate(() => ({ time: document.querySelector('.ltl__time')?.textContent?.trim() ?? null, url: location.search }))
        console.log(`    ${name}, +${wait} ms: the bar reads "${t.time}" · ${t.url}`)
        looked.mornings = (looked.mornings ?? 0) + 1
        if (t.time !== WANT) fail(`${name}: the bar reads "${t.time}", not now (${WANT})`)
        if (!/[?&]t=now(&|$)/.test(t.url)) fail(`${name}: the address is "${t.url}", not t=now`)
      }
      const s = JSON.parse(await page.evaluate(READ(MAP_CONTROLS)))
      if (s.others.length > 0) fail(`${name}: with wind selected another weather layer draws: ${s.others.join(', ')}`)
      await page.screenshot({ path: join(OUT, 'tab-390x844-wind-morning.png') })
    } catch (error) {
      fail(`${name}: could not look: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`)
    }
    await ctx.close()
  }
  /*
   * E3 (addendum 4): each page's map icon opens the Weather map on the page's
   * layer, never the planner map (satellite, the planner's layer sheet).
   */
  {
    const DOORS = [
      /* SIMPLE-7 D3: one Tide page, its map icon on the page itself (no "More details ›"). */
      ['tide page', ['.htile[data-tile="tide"] .htile__open'], '.tipage', 'wind'],
      ['surf page', ['.htile[data-tile="surf"] .htile__open', '.tipage__more'], '.dpage--surf', 'wind'],
      ['sky color', ['.home [data-tile="sky"]', 'NOW_TAB', '.tipage__more'], '.mpage', 'clouds'],
      /* F5: one Weather page, opened by the tile itself (no "More details ›" on it). */
      ['weather page', ['.home [data-tile="weather"] .hwtile__temp'], '.wpage', 'radar'],
    ]
    for (const [door, taps, shell, want] of DOORS) {
      const name = `tab 390x844, ${door} map icon`
      watchdog.note(name)
      const ctx = await browsers.webkit.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
      await ctx.addInitScript((spot) => {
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
      try {
        await page.clock.install({ time: new Date(CLOCK) })
        await page.clock.resume()
        await page.goto(`${APP_ORIGIN}/`)
        await page.waitForSelector('.home.homep', { timeout: 20_000 })
        await page.evaluate(() => history.replaceState(null, '', '/?probe=1'))
        for (const tap of taps) {
          if (tap === 'NOW_TAB') {
            await page.locator('[role="tab"]', { hasText: /^Now/ }).first().click({ timeout: 4000 }).catch(() => undefined)
            await page.waitForTimeout(400)
            continue
          }
          const el = page.locator(tap).filter({ visible: true }).first()
          await el.waitFor({ timeout: 20_000 })
          await el.scrollIntoViewIfNeeded()
          await el.click()
          await page.waitForTimeout(600)
        }
        const icon = page.locator(`${shell} .ppage__map`).filter({ visible: true }).first()
        await icon.waitFor({ timeout: 20_000 })
        await page.screenshot({ path: join(OUT, `tab-390x844-${door.replace(/\W+/g, '-')}.png`) })
        await icon.click()
        let s = null
        for (let i = 0; i < 40; i += 1) {
          await page.waitForTimeout(250)
          s = JSON.parse(await page.evaluate(READ(MAP_CONTROLS)))
          if (s.layer === want && s.chipOn === want && s.zoom !== null) break
        }
        await page.waitForTimeout(2000)
        s = JSON.parse(await page.evaluate(READ(MAP_CONTROLS)))
        const planner = await page.evaluate(() => [...document.querySelectorAll('.feat3')].some((e) => { const r = e.getBoundingClientRect(); const st = getComputedStyle(e); return r.width > 0 && r.height > 0 && r.top < innerHeight && r.bottom > 0 && st.visibility !== 'hidden' && e.closest('[inert]') === null }))
        looked.doors = (looked.doors ?? 0) + 1
        console.log(`    ${name}: ${s.url} · layer ${s.layer} · chip "${s.chip}" · imagery ${s.imagery} · planner sheet ${planner}`)
        if (!new RegExp(`[?&]layer=${want}(&|$)`).test(s.url)) fail(`${name}: the address is "${s.url}", not the Weather map on ${want}`)
        if (s.layer !== want || s.chipOn !== want) fail(`${name}: the map's layer is ${s.layer} (chip ${s.chipOn}), not ${want}`)
        if (s.imagery) fail(`${name}: satellite imagery: the planner map, not the Weather map`)
        if (planner) fail(`${name}: the planner's layer sheet is open`)
        await page.screenshot({ path: join(OUT, `tab-390x844-${door.replace(/\W+/g, '-')}-map.png`) })
        if (shell.startsWith('.dpage')) {
          /* Back is the page the icon was on. */
          await page.goBack()
          const back = await page.locator(shell).first().waitFor({ timeout: 8000 }).then(() => true, () => false)
          if (!back) fail(`${name}: Back did not bring ${shell} back (${await page.evaluate(() => location.search)})`)
        }
      } catch (error) {
        fail(`${name}: could not look: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`)
      }
      await ctx.close()
    }
  }

  /*
   * H8: A DRY AFTERNOON UNDER RADAR (6 Dec, 4:20 PM near Norfolk). Every
   * answer the radar needs is this run's own (routes answer before the proxy).
   */
  {
    const name = 'tab 390x844, dry day radar (H8)'
    watchdog.note(name)
    const NEWEST = Date.parse('2026-12-06T21:10:00Z') / 1000
    const VB = { lat: 36.85, lon: -75.98 }
    const GOES_IR = readFileSync(new URL('./gate/tiles/goes/2026-12-06T2030Z-ir-6-18-24.png', import.meta.url))
    const estTiles = new Map()
    /* The rain service's tile: blotchy rain (28 and 38 dBZ) wherever it has no radar (its satellite estimate), nothing under radar. */
    const estimateOnly = async (z, x, y) => {
      const key = `${z}/${x}/${y}`
      if (!estTiles.has(key)) {
        const w = nexradTileShares(z, x, y, 256)
        const data = new Uint8ClampedArray(256 * 256 * 4)
        for (let k = 0; k < 256 * 256; k += 1) {
          if (w[k] < 1) continue
          const v = (((k % 256) >> 4) + ((k >> 8) >> 4)) % 2 === 0 ? 60 : 70
          data.set([v, v, v, 255], k * 4)
        }
        estTiles.set(key, Buffer.from(await encodePng({ width: 256, height: 256, data })))
      }
      return estTiles.get(key)
    }
    const ctx = await browsers.webkit.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
    /* In by the Map button with Radar the layer kept: the forecast's fixture days end before 6 Dec, so the Weather tile has no rain line to tap. */
    await ctx.addInitScript(([spot, key]) => {
      Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })
      try {
        localStorage.setItem('scoutngo.landing.v1', 'true')
        localStorage.setItem('scoutngo.nearMe.v1', 'off')
        localStorage.setItem('scoutngo.persona.v1', 'shoot')
        if (!localStorage.getItem('scoutngo.lastSetup.v1')) localStorage.setItem('scoutngo.lastSetup.v1', JSON.stringify(spot))
        localStorage.setItem(key, 'radar')
      } catch {
        /* about:blank */
      }
    }, [SPOT, LAST_LAYER_KEY])
    await ctx.route(/^https:\/\/gibs\.earthdata\.nasa\.gov\//, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: GOES_IR }))
    await ctx.route(/^https:\/\/mesonet\.agron\.iastate\.edu\/data\/gis\/images\/4326\/USCOMP\/n0q_0\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ meta: { product: 'N0Q', site: 'USCOMP', valid: '2026-12-06T20:30:00Z' } }) }))
    await ctx.route(/^https:\/\/api\.librewxr\.net\/public\/weather-maps\.json/, (r) => {
      const past = Array.from({ length: 12 }, (_, i) => ({ time: NEWEST - (11 - i) * 600, path: `/v2/radar/${NEWEST - (11 - i) * 600}` }))
      const nowcast = Array.from({ length: 6 }, (_, i) => ({ time: NEWEST + (i + 1) * 600, path: `/v2/radar/${NEWEST + (i + 1) * 600}` }))
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version: '2.0', generated: NEWEST + 600, host: 'https://api.librewxr.net', radar: { past, nowcast }, satellite: { infrared: [] } }) })
    })
    await ctx.route(/^https:\/\/api\.librewxr\.net\/v2\/radar\//, async (r) => {
      const m = /\/256\/(\d+)\/(\d+)\/(\d+)\/0\//.exec(r.request().url())
      return m === null ? r.fulfill({ status: 404, body: '' }) : r.fulfill({ status: 200, contentType: 'image/png', body: await estimateOnly(Number(m[1]), Number(m[2]), Number(m[3])) })
    })
    const page = await ctx.newPage()
    try {
      await page.clock.install({ time: new Date('2026-12-06T21:20:00Z') })
      await page.clock.resume()
      await page.goto(`${APP_ORIGIN}/`)
      await page.waitForSelector('.home.homep', { timeout: 20_000 })
      await page.evaluate(() => history.replaceState(null, '', '/?probe=1'))
      await page.locator('.hdock__map').filter({ visible: true }).first().click({ timeout: 20_000 })
      await page.waitForSelector('.sheet__peek [data-radar-frames]', { timeout: 20_000 })
      /* Iowa State's stale time arrives late, as it did: give it the time to. */
      await page.waitForTimeout(3000)
      const idle = () => page.evaluate(() => new Promise((r) => { const m = window.__probe?.map; if (!m) return r(false); if (m.loaded() && m.areTilesLoaded()) return r(true); const t = setTimeout(() => r(false), 10000); m.once('idle', () => { clearTimeout(t); r(true) }) }))
      const opened = await page.evaluate(() => ({
        frame: document.querySelector('.sheet__peek [data-radar-frame]')?.getAttribute('data-radar-frame') ?? null,
        words: document.querySelector('.sheet__peek [data-radar-frame]')?.textContent ?? null,
        index: Number(document.querySelector('.sheet__peek .rslide__range')?.value ?? -1),
        tiles: window.__probe?.map?.getSource('radar')?.tiles?.[0] ?? null,
        chip: document.querySelector('[data-layer-source]')?.textContent?.trim() ?? null,
        n: Number(document.querySelector('.sheet__peek [data-radar-frames]')?.getAttribute('data-radar-frames') ?? 0),
        estimateKey: document.querySelector('[data-legend-estimate]') !== null,
      }))
      console.log(`    ${name}: opened on ${opened.frame} "${opened.words}" (frame ${opened.index} of ${opened.n}) · tiles …${String(opened.tiles).slice(-42)} · chip "${opened.chip}"`)
      if (opened.frame !== new Date(NEWEST * 1000).toISOString()) fail(`${name}: the radar opened on ${opened.frame}, not the newest scan ${new Date(NEWEST * 1000).toISOString()}`)
      if (!/radar, latest/.test(opened.words ?? '')) fail(`${name}: the slider reads "${opened.words}", not "radar, latest"`)
      if (!String(opened.tiles).includes(`/v2/radar/${NEWEST}/`)) fail(`${name}: the map draws ${opened.tiles}, not the newest scan's tiles (the slider and the map disagree)`)
      if (!/4:10\s?PM/.test(opened.chip ?? '')) fail(`${name}: the chip reads "${opened.chip}", not the newest scan's time (4:10 PM)`)
      if (opened.estimateKey) fail(`${name}: the legend shows the satellite estimate's key with the estimate off`)
      await page.screenshot({ path: join(OUT, 'tab-390x844-radar-dry-opened.png') })
      /* The whole 100 mi round the pier on the glass. */
      await page.evaluate((vb) => window.__probe.map.jumpTo({ center: [vb.lon, vb.lat], zoom: 5.6 }), VB)
      await idle()
      const glass = async () => decodePng(await page.screenshot({ scale: 'css' }))
      /* Pixels the radar's layers add (shown against hidden), inside and outside the 100 mi circle. */
      const added = async () => {
        const where = await page.evaluate((vb) => {
          const m = window.__probe.map
          const c = m.project([vb.lon, vb.lat])
          const box = m.getCanvas().getBoundingClientRect()
          const mPerPx = (40075016.686 * Math.cos((vb.lat * Math.PI) / 180)) / (512 * 2 ** m.getZoom())
          return { x: c.x + box.left, y: c.y + box.top, r: 160934 / mPerPx, sat: m.getLayer('radar-sat') ? (m.getLayoutProperty('radar-sat', 'visibility') ?? 'visible') : 'none' }
        }, VB)
        const a = await glass()
        await page.evaluate(() => { const m = window.__probe.map; for (const id of ['radar', 'radar-sat']) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', 'none') })
        await idle()
        await page.waitForTimeout(250)
        const b = await glass()
        /* Put back as the app had them. */
        await page.evaluate((sat) => { const m = window.__probe.map; m.setLayoutProperty('radar', 'visibility', 'visible'); if (m.getLayer('radar-sat')) m.setLayoutProperty('radar-sat', 'visibility', sat) }, where.sat)
        await idle()
        let inside = 0
        let outside = 0
        for (let y = 0; y < Math.min(a.height, b.height); y += 1) {
          for (let x = 0; x < Math.min(a.width, b.width); x += 1) {
            const k = (y * a.width + x) * 4
            if (Math.abs(a.data[k] - b.data[k]) + Math.abs(a.data[k + 1] - b.data[k + 1]) + Math.abs(a.data[k + 2] - b.data[k + 2]) <= 36) continue
            if (Math.hypot(x - where.x, y - where.y) <= where.r) inside += 1
            else outside += 1
          }
        }
        return { inside, outside, sat: where.sat, r: Math.round(where.r) }
      }
      const step = (i) => page.evaluate((k) => { const el = document.querySelector('.sheet__peek .rslide__range'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, String(k)); el.dispatchEvent(new Event('input', { bubbles: true })) }, i)
      let worst = { inside: 0, frame: null }
      for (let i = 0; i < opened.n; i += 1) {
        await step(i)
        await idle()
        await page.waitForTimeout(300)
        const f = await page.evaluate(() => document.querySelector('.sheet__peek [data-radar-frame]')?.getAttribute('data-radar-frame') ?? null)
        const d = await added()
        looked.dryFrames = (looked.dryFrames ?? 0) + 1
        if (d.sat !== 'none') fail(`${name}: on ${f} the satellite's infrared picture is drawn under the radar`)
        if (d.inside > worst.inside) worst = { inside: d.inside, frame: f }
        if (f === '2026-12-06T20:30:00.000Z') await page.screenshot({ path: join(OUT, 'tab-390x844-radar-dry-3-30.png') })
      }
      console.log(`    ${name}: ${looked.dryFrames ?? 0} frames, most radar pixels within 100 mi of the pier ${worst.inside}${worst.frame ? ` (${worst.frame})` : ''}`)
      if ((looked.dryFrames ?? 0) < opened.n || opened.n === 0) fail(`${name}: could not look: ${looked.dryFrames ?? 0} of ${opened.n} frames looked at`)
      if (worst.inside > 0) fail(`${name}: on a dry afternoon the radar drew ${worst.inside} px within 100 mi of Virginia Beach (frame ${worst.frame})`)
      /* Could it see rain at all? The estimate on (the radar bar's ⋯), back on the newest scan. */
      await page.locator('.sheet__peek [data-layer-chips="radar"] .ltl__more').first().click({ timeout: 4000 })
      await page.locator('[data-rain-estimate]').first().click({ timeout: 4000 })
      await step(opened.index)
      await idle()
      await page.waitForTimeout(500)
      const on = await added()
      const key = await page.evaluate(() => document.querySelector('[data-legend-estimate]') !== null)
      console.log(`    ${name}: estimate on: ${on.outside} px past radar's reach, ${on.inside} px within 100 mi (radius ${on.r} px); legend key ${key}`)
      await page.screenshot({ path: join(OUT, 'tab-390x844-radar-estimate-on.png') })
      if (on.outside < 300) fail(`${name}: could not look: with the estimate on, only ${on.outside} px of rain on the glass past radar's reach`)
      if (!key) fail(`${name}: the estimate is on but the legend has no "satellite est." key`)
      looked.dry = 1
    } catch (error) {
      fail(`${name}: could not look: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`)
    }
    await ctx.close()
  }
} catch (error) {
  fail(`ABORTED: ${error instanceof Error ? error.message : String(error)}`)
} finally {
  for (const b of Object.values(browsers)) await b.close()
  watchdog.stop()
}
console.log(`\nlooked at: ${looked.entries} ways in, ${looked.switches} layer switches, ${looked.backs} Backs, ${looked.labels} labels, ${looked.legends} legends`)
/* Could not look is not a pass (failure-modes.md B). */
if ((looked.mornings ?? 0) < 2) fail('the morning opening (G7) was not looked at')
if ((looked.doors ?? 0) < 4) fail(`only ${looked.doors ?? 0} of 4 pages' map icons were looked at (E3)`)
if (looked.entries < LOOKS.length * ENTRIES.length) fail(`only ${looked.entries} of ${LOOKS.length * ENTRIES.length} ways in were looked at`)
if (looked.labels === 0) fail('no map label was on screen in any look: nothing was checked against the controls')
if (looked.legends === 0) fail('no radar legend was looked at')
if ((looked.dry ?? 0) < 1) fail('the dry afternoon under radar (H8) was not looked at')
console.log(`\n=== WEATHER MAP PROBLEMS: ${problems} ===`)
process.exit(problems === 0 ? 0 : 1)
