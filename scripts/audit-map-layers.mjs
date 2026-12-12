/*
 * THE MAP'S WEATHER LAYERS AND THE FEATURES SHEET, ON A PHONE.
 *
 * Usage:  node scripts/audit-map-layers.mjs [screenshot-dir]
 * Exits:  0 clean; 1 a problem; 2 could not look.
 *
 * Three bugs from the iPhone on 8 Nov, each held here:
 *
 *   wind      Features › Weather › Wind drew nothing. The grid it draws is 25
 *             points and the forecast cache (api/forecast.ts) refused more
 *             than 16 with a 400, so the overlay had no cells and hid its
 *             canvas. Here the wind canvas must be on show, the size of the
 *             map, and have drawn pixels: its own pixels are read back and
 *             counted, not a data attribute (failure-modes.md, C: counts are
 *             not pictures).
 *   radar     The radar legend sat in the card under the time bar: it ran
 *             toward the bottom edge and went with the card when the sheet was
 *             lowered to see the map. While radar is on it is in the time
 *             sheet's place: inside the sheet's peek, no time bar beside it,
 *             fully on screen (above the home indicator standalone), and
 *             still there 5 s later and with the sheet raised.
 *   frames    (Batch SIMPLE-4, Section 2.2; 30 Nov: "scrub/Play only shows
 *             the current frame".) With the map zoomed out over the fixture's
 *             moving shower (scripts/gate/fixtures.mjs rainTile), every frame
 *             in hand, Play must move the slider to another frame, the radar
 *             source's tiles must be that frame's, and the pixels on the
 *             glass must change: screenshots, not the slider's word for it
 *             (failure-modes.md, C). First it proves there is rain on the
 *             glass at all (the layer hidden against shown), or it fails as
 *             "could not look".
 *   features  Closing Features opened the shoot card at full height (the old
 *             Plan sheet). Closing it must leave the map: the sheet at peek,
 *             no card on show, the map canvas over most of the screen.
 *
 * At 390 x 844 (WebKit, tab and home-screen insets) and 412 x 915 (Chromium).
 * Facts only: nothing on the legend says safe or clear (ux rule 28).
 */
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { decodePng } from '../src/lib/png.ts'
import { chromium, webkit, devices } from './gate/playwright.mjs'
import { ensureApp, findChrome, goToStage, guardAudit, startWatchdog, APP_ORIGIN } from './preflight.mjs'
import { shareLink } from '../src/lib/planShare.ts'
import { CALIBRATION_VENUE } from '../src/lib/venue.ts'
import { placeKey } from '../src/core/venueName.ts'
import { windOnGlass } from './windGlass.mjs'

guardAudit('map layers')
const watchdog = startWatchdog('map layers', 420_000)
const OUT = process.argv[2] ?? join(process.env.SCOUTNGO_OUT ?? tmpdir(), 'map-layers')
mkdirSync(OUT, { recursive: true })

const PIER = { lat: 36.8435575, lon: -75.9713104 }
await ensureApp()
const venue = { ...CALIBRATION_VENUE, name: { key: placeKey(String(PIER.lat), String(PIER.lon)), name: 'Virginia Beach Fishing Pier' }, latitude: String(PIER.lat), longitude: String(PIER.lon), date: '2026-11-02', startTime: '14:00', endTime: '16:00' }
const url = await shareLink(`${APP_ORIGIN}/`, { id: 'layers', name: 'Map layers check', savedAt: '2026-10-29T00:00:00Z', venue, kit: { bodyIds: [], lensIds: [], droneIds: ['dji-air-3s'], styleNotes: '' }, positions: [] })

let problems = 0
const looked = { wind: 0, radar: 0, frames: 0, features: 0 }
const fail = (why) => {
  console.log('      PROBLEM: ' + why)
  problems += 1
}

const LOOKS = [
  ['iPhone tab', 'webkit', { width: 390, height: 844 }, { top: 0, bottom: 0 }],
  ['iPhone home screen', 'webkit', { width: 390, height: 844 }, { top: 47, bottom: 34 }],
  ['Android tab', 'chromium', { width: 412, height: 915 }, { top: 0, bottom: 0 }],
]

/* The sheet, the card on show, the map's canvas and the time bar, as they are now. */
const SHEET = `JSON.stringify((() => {
  const s = document.querySelector('.sheet')
  const body = s?.querySelector('.sheet__body')
  const cards = [...document.querySelectorAll('.sheet .card2')].filter((c) => !c.closest('[hidden]') && c.getBoundingClientRect().height > 0).map((c) => c.getAttribute('aria-label'))
  const m = document.querySelector('.map canvas.maplibregl-canvas')
  const mr = m?.getBoundingClientRect()
  const top = s ? s.getBoundingClientRect().top : innerHeight
  return {
    detent: s?.dataset.detent ?? null,
    bodyShown: !!body && !body.hidden,
    cards,
    timebar: !!document.querySelector('.sheet__peek .tbar'),
    mapShare: mr ? Math.max(0, Math.min(top, mr.bottom) - Math.max(0, mr.top)) * Math.max(0, Math.min(innerWidth, mr.right) - Math.max(0, mr.left)) / (innerWidth * innerHeight) : 0,
  }
})())`

/* The wind canvas, and the number of its pixels that are not transparent, read from the canvas itself. */
/*
 * Batch Map, Section 1: the wind layer v3. Its colour canvas must cover the
 * WHOLE map: read back in a 6 x 6 grid of spots, every spot painted (the old
 * layer covered a 5 x 5 block of squares around the spot). Its particles
 * move (a count and the frame rate the layer itself counts), the marker's
 * readout says a speed and where from, the timeline bar is in the time
 * sheet's place with Blend chosen, its arrows, bars and key drawn, and the
 * sun's lines are off while it is on.
 *
 * Batch DRONE, Section 3: the crosshair fixed in the middle, the pill under
 * the search and the thin wind bar (.wbar) are gone. The readout is the card
 * beside the one marker ([data-marker-readout="wind"], up to three lines),
 * the bar is the one timeline bar ([data-wind-timebar] on .ltl), and "off"
 * is in the bar's layer menu.
 */
/* "9 kt NNW · gusts 13" (board Map_Timeline_Wind; SIMPLE-8, 3.4: never "g13"). */
const READ = /\d+ (kt|mph|km\/h|m\/s) [NESW]{1,3}\b/
/* SIMPLE-8, 3.4: no shorthand on the card: "g6", a METAR cloud code, a bare airport id as the station's name. */
const SHORTHAND = /\b[gG]\d+\b|\b(?:FEW|SCT|BKN|OVC)\d{3}\b|\bavg\b/
const WIND = `JSON.stringify((() => {
  const c = document.querySelector('canvas.windv3__field')
  if (!c) return { present: false }
  const r = c.getBoundingClientRect()
  let painted = 0
  const spots = []
  if (c.width > 0 && c.height > 0) {
    const g = c.getContext('2d')
    for (let i = 0; i < 6; i += 1) for (let j = 0; j < 6; j += 1) {
      const a = g.getImageData(Math.floor(((i + 0.5) / 6) * c.width), Math.floor(((j + 0.5) / 6) * c.height), 1, 1).data[3]
      spots.push(a)
      if (a > 0) painted += 1
    }
  }
  const t = document.querySelector('canvas.windv3__trails')
  const read = document.querySelector('[data-marker-readout="wind"]')
  const bar = document.querySelector('[data-wind-timebar]')
  return {
    present: true,
    hidden: c.hidden || getComputedStyle(c).display === 'none',
    w: Math.round(r.width),
    h: Math.round(r.height),
    painted,
    particles: Number(t?.dataset.particles ?? 0),
    fps: Number(t?.dataset.fps ?? 0),
    /* Batch 3D, Section 4.3: the readout's lines as they are drawn, one per line (textContent ran "NNE" into "cross-shore"). */
    readout: read?.innerText ?? null,
    legend: document.querySelector('[data-wind-timebar] [data-timeline-legend]')?.textContent ?? null,
    bar: bar === null ? null : { inPeek: !!bar.closest('.sheet__peek'), model: bar.dataset.model ?? null, h: Math.round(bar.getBoundingClientRect().height), arrows: bar.querySelectorAll('.ltl__arrow').length, bars: bar.querySelectorAll('.ltl__bar').length, tabs: [...bar.querySelectorAll('[data-day-tab]')].map((d) => d.textContent), handle: Math.round(bar.querySelector('[data-timeline-handle]')?.getBoundingClientRect().width ?? 0), value: bar.querySelector('[data-bar-value]')?.textContent ?? null },
    readH: read === null ? 0 : Math.round(read.getBoundingClientRect().height),
    /* Batch FIX, Section 2.3: the readout beside the marker, never on it; the ring's box and the card's. */
    ring: (() => { const e = document.querySelector('[data-layer-marker="wind"] .lmark__ring'); if (!e) return null; const q = e.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom] })(),
    card: read === null ? null : (() => { const q = read.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom] })(),
    /* Batch 3D, Section 4.2: what the readout covers of the layer chip and the rail's buttons. */
    covers: read === null ? [] : (() => { const q = read.getBoundingClientRect(); return [...document.querySelectorAll('[data-layer-source], .rail2__btn')].filter((e) => { const o = e.getBoundingClientRect(); return o.width > 0 && q.left < o.right && o.left < q.right && q.top < o.bottom && o.top < q.bottom }).map((e) => e.getAttribute('aria-label') ?? e.textContent) })(),
    /* Batch FIX, Section 2.4: the bar's own labels (each day's peak, the drone's limit), their boxes, for the overlap check. */
    barLabels: bar === null ? [] : [...bar.querySelectorAll('[data-wind-peak], [data-drone-limit]')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => { const q = e.getBoundingClientRect(); return { t: e.textContent, limit: e.hasAttribute('data-drone-limit'), b: [q.left, q.top, q.right, q.bottom] } }),
    centre: (() => {
      if (!(c.width > 0)) return 0
      return c.getContext('2d').getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data[3]
    })(),
    /* Wind is the whole map: no chips, no layer chip, the rail down to its compass. */
    chrome: [...document.querySelectorAll('.chips2, .wxchip, .rail2__slot')].filter((e) => e.getBoundingClientRect().height > 0 && getComputedStyle(e).display !== 'none').map((e) => e.className + ':' + (e.querySelector('button')?.getAttribute('aria-label') ?? '')),
    pills: document.querySelectorAll('.raypills > *').length,
    marker: !!document.querySelector('[data-layer-marker="wind"]'),
    cross: !!document.querySelector('.windv3__cross'),
  }
})())`

/* The radar legend: where it is, whether it is in the peek, and the slider's box. */
const RADAR = `JSON.stringify((() => {
  const l = document.querySelector('.wlay__legend[aria-label^="Radar colours"]')
  if (!l) return { present: false }
  const shown = (e) => !!e && !e.closest('[hidden]') && e.getBoundingClientRect().height > 0 && getComputedStyle(e).visibility !== 'hidden'
  const box = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] }
  const wrap = l.closest('.wlay')
  const range = wrap?.querySelector('.rslide__range') ?? null
  return {
    present: true,
    shown: shown(l),
    inPeek: !!l.closest('.sheet__peek'),
    legend: box(l),
    whole: wrap ? box(wrap) : null,
    range: range && shown(range) ? box(range) : null,
    text: wrap?.innerText ?? '',
    bar: !!l.querySelector('.wlay__bar') && /Light/.test(l.textContent) && /Extreme/.test(l.textContent),
  }
})())`

const browsers = {}
try {
  for (const [label, engine, viewport, insets] of LOOKS) {
    console.log(`\n### ${label}`)
    browsers[engine] ??= engine === 'webkit' ? await webkit.launch() : await chromium.launch({ executablePath: findChrome() })
    const ctx = await browsers[engine].newContext({ ...(engine === 'webkit' ? devices['iPhone 13'] : devices['Pixel 7']), viewport })
    await ctx.addInitScript(([top, bottom]) => {
      try {
        localStorage.setItem('scoutngo.landing.v1', 'true')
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
    }, [insets.top, insets.bottom])
    const page = await ctx.newPage()
    /* Inside the fixtures' week (scripts/gate/fixtures.mjs FIXTURE_NOW, 30 Oct): the wind grid's three days start there. */
    await page.clock.install({ time: new Date('2026-10-30T15:00:00Z') })
    await page.clock.resume()
    const wait = (ms) => page.waitForTimeout(ms)
    const ev = (x) => page.evaluate(x)
    const shot = (name) => page.screenshot({ path: join(OUT, `${name}-${label.replace(/\s/g, '-').toLowerCase()}.png`) })
    /* ?probe=1: the map instance reachable, for the zooms the wind is checked at (Batch TRUTH, Section 7). */
    const probed = new URL(url)
    probed.searchParams.set('probe', '1')
    await page.goto(probed.href)
    await wait(3500)
    await page.getByRole('button', { name: /^open$/i }).click({ timeout: 4000 }).catch(() => {})
    await goToStage(ev, wait, 'plan')
    await wait(2500)
    const features = page.locator('.rail2__btn[aria-label="Features"]').first()
    const openFeatures = async () => {
      /* The rail is not drawn over a full sheet: lowered first (the handle steps full → peek), so one failure here does not hide the next check. */
      if (JSON.parse(await ev(SHEET)).detent === 'full') {
        await page.locator('.sheet__handle').click()
        await wait(900)
      }
      await features.click({ timeout: 5000 })
      await wait(900)
      const s = JSON.parse(await ev(SHEET))
      if (!s.cards.includes('Map')) throw new Error(`${label}: the Features button opened ${JSON.stringify(s.cards)}, not the Map sheet`)
    }

    /* FEATURES: closing it is back to the map. */
    await openFeatures()
    await page.locator('.card2[aria-label="Map"] .card2__x').click()
    await wait(1200)
    const closed = JSON.parse(await ev(SHEET))
    looked.features += 1
    console.log(`  features closed: ${JSON.stringify(closed)}`)
    if (closed.detent !== 'peek') fail(`${label}: closing Features left the sheet at ${closed.detent}, not peek`)
    if (closed.cards.length > 0) fail(`${label}: closing Features opened ${JSON.stringify(closed.cards)}`)
    if (closed.mapShare < 0.6) fail(`${label}: after closing Features the map shows over ${Math.round(closed.mapShare * 100)}% of the screen, not most of it`)
    await shot('features-closed')
    watchdog.note(`${label} features`)

    /* WIND: the canvas has drawn pixels. */
    /* The wind's grid requests for this one view: no more than MAX_BLOCKS (src/core/windViewport.ts). */
    let gridAsks = 0
    page.on('request', (rq) => {
      if (/wind_speed_10m%2Cwind_direction_10m%2Cwind_gusts_10m|wind_speed_10m,wind_direction_10m,wind_gusts_10m/.test(rq.url())) gridAsks += 1
    })
    await openFeatures()
    await page.locator('[data-weather="wind"]').click()
    let w = null
    for (let i = 0; i < 24; i += 1) {
      await wait(500)
      w = JSON.parse(await ev(WIND))
      /* Batch SIMPLE-4: and the bar's own bars, the real signal that the marker's hours have come (dry run 30 Nov: read before they had, "0 arrows and 0 bars"). */
      if (w.present && !w.hidden && w.painted >= 36 && w.particles > 0 && READ.test(w.readout ?? '') && (w.bar?.bars ?? 0) > 0) break
    }
    looked.wind += 1
    console.log(`  wind layer: ${JSON.stringify(w)}`)
    if (!w.present) fail(`${label}: no wind layer canvas on the page`)
    else {
      if (w.hidden) fail(`${label}: the wind canvas is hidden with the Wind layer on`)
      if (w.w < viewport.width * 0.9 || w.h < viewport.height * 0.6) fail(`${label}: the wind canvas is ${w.w} x ${w.h}, not the map's size`)
      if (w.painted < 36) fail(`${label}: the wind colour covers ${w.painted} of 36 spots across the screen, not all of it`)
      if (w.particles === 0) fail(`${label}: no particles`)
      if (!READ.test(w.readout ?? '')) fail(`${label}: the marker's readout says "${w.readout}"`)
      else if (SHORTHAND.test(w.readout ?? '')) fail(`${label}: the marker's readout says "${w.readout}", shorthand (SIMPLE-8, 3.4)`)
      else console.log(`  readout words: ${JSON.stringify(w.readout)} (no shorthand)`)
      /* Batch DRONE, Section 3: the readout beside the marker, three lines at most (the wind, the swell, the station). */
      /* Batch FIX 2.3: narrowed beside a marker in mid-screen its lines may wrap once more at a space; 120 px is four lines and the padding. */
      if (w.readH === 0 || w.readH > 120) fail(`${label}: the marker's readout is ${w.readH} px tall, not one to four lines`)
      /* Batch FIX 2.3: beside the marker, never on it. Both boxes must be there to say so (failure-modes B). */
      if (w.ring === null || w.card === null) fail(`${label}: could not find the marker's ring (${JSON.stringify(w.ring)}) or its readout (${JSON.stringify(w.card)}) to check they are apart`)
      for (const c of w.covers ?? []) fail(`${label}: the readout covers ${JSON.stringify(c)}`)
      if (w.ring !== null && w.card !== null && w.card[0] < w.ring[2] - 0.5 && w.ring[0] < w.card[2] - 0.5 && w.card[1] < w.ring[3] - 0.5 && w.ring[1] < w.card[3] - 0.5) fail(`${label}: the readout ${JSON.stringify(w.card.map(Math.round))} sits on the marker ${JSON.stringify(w.ring.map(Math.round))}`)
      /* Batch FIX 2.4: no label on the wind bar over another ("drone limit 23" over the "11" peak, 17 Nov). The kit has the Air 3S, so the limit is drawn: counted, so an empty bar is not a pass. */
      /* Batch SIMPLE-3, 5b: one day of bars has no peak labels (the day tabs say the maxima); the limit's words are the one label, and the thumb must not be on them. */
      if (!w.barLabels.some((l) => l.limit)) fail(`${label}: the wind bar shows no drone limit: nothing to check`)
      for (const [i, a] of w.barLabels.entries()) for (const b of w.barLabels.slice(i + 1)) if (a.b[0] < b.b[2] - 0.5 && b.b[0] < a.b[2] - 0.5 && a.b[1] < b.b[3] - 0.5 && b.b[1] < a.b[3] - 0.5) fail(`${label}: on the wind bar "${a.t}" overlaps "${b.t}"`)
      console.log(`  wind bar labels: ${w.barLabels.map((l) => l.t).join(' | ')}`)
      if (w.chrome.length !== 1 || !/heading|north/.test(w.chrome[0] ?? '')) fail(`${label}: with wind on, the map still shows ${JSON.stringify(w.chrome)}`)
      if (!w.marker) fail(`${label}: no marker`)
      if (w.cross) fail(`${label}: the old crosshair is still on the map beside the marker`)
      if (w.bar === null) fail(`${label}: no wind timeline bar`)
      else {
        if (!w.bar.inPeek) fail(`${label}: the wind timeline bar is not in the time sheet's place`)
        if (w.bar.model !== 'Blend') fail(`${label}: the bar's model reads ${w.bar.model}, not Blend`)
        /* SIMPLE-3, 5b: the row 44, the value line 18, the arrows 16, the bars 52, the hours 20, the tabs 48 and the gaps: about 226 summed from timeline.css; 250 is the most. */
        if (w.bar.h > 250) fail(`${label}: the wind bar is ${w.bar.h} px tall, more than 250`)
        if (w.bar.arrows === 0 || w.bar.bars === 0) fail(`${label}: the wind bar drew ${w.bar.arrows} arrows and ${w.bar.bars} bars`)
        if (w.bar.tabs.length !== 5) fail(`${label}: the day tabs read ${JSON.stringify(w.bar.tabs)}, not five days`)
        if (w.bar.handle < 44) fail(`${label}: the thumb's handle is ${w.bar.handle} px wide, under 44`)
        if (!w.bar.value) fail(`${label}: no value line in the bar's header`)
      }
      if (w.pills > 0) fail(`${label}: the sun's line labels are on the map with the wind layer on`)
      console.log(`  wind grid requests for this view: ${gridAsks}; frame rate ${w.fps} fps`)
      if (gridAsks === 0 || gridAsks > 9) fail(`${label}: ${gridAsks} wind grid requests for one view (1 to 9)`)
    }
    /*
     * Batch SIMPLE-4, Section 2.1: ON THE GLASS, not in the canvas. The frame
     * as it is against the same frame with the wind layer's own canvases
     * hidden (scripts/windGlass.mjs): the open map between the top bar and
     * the sheet must change in nearly every region.
     */
    const glassCheck = async (where) => {
      const g = await windOnGlass(page).catch((e) => ({ error: String(e?.message ?? e) }))
      console.log(`  wind on the glass, ${where}: ${g.error ?? `${g.painted} of ${g.regions} open regions changed by the layer (open map ${JSON.stringify(g.band)} px)`}`)
      if (g.error !== undefined) fail(`${label}, ${where}: could not look at the wind on the glass: ${g.error}`)
      else if (g.verdict !== 'ok') fail(`${label}, ${where}: on the glass, ${g.verdict} (open map ${JSON.stringify(g.band)} px; shares ${JSON.stringify(g.shares)})`)
    }
    await glassCheck('Blend at the surface')
    await shot('wind')
    /*
     * Batch NOW, Section 4.2: wind mode at a future time. A tap on the bar
     * lifts the sheet; under it was the planner ("0 positions · Suggest ·
     * BOTH GROUND AIR"). Three hours on, then a tap: none of the planner.
     */
    {
      const slider = page.locator('[data-wind-timebar] [role="slider"]').first()
      await slider.focus().catch(() => undefined)
      for (let i = 0; i < 3; i += 1) await page.keyboard.press('ArrowRight')
      await slider.click({ timeout: 3000 }).catch(() => undefined)
      await wait(1500)
      const planner = JSON.parse(await ev(`JSON.stringify([...document.querySelectorAll('.shootc__acts, .shootc__head')].filter((e) => e.getBoundingClientRect().height > 0).map((e) => e.className))`))
      console.log(`  wind mode, 3 h on: planner shown ${JSON.stringify(planner)}`)
      if (planner.length > 0) fail(`${label}: wind mode at a future time shows the planner under the wind bar (${planner.join(', ')})`)
      await shot('wind-future')
    }
    /*
     * Batch MAP2: the drone's 400 ft in the same look. Switching to it once
     * blanked the app (an update loop); here the layer must still draw, with
     * its readout, after the switch.
     */
    const crashed = []
    page.on('pageerror', (e) => crashed.push(String(e).slice(0, 120)))
    await page.locator('.seg__btn', { hasText: '400 ft' }).first().click({ timeout: 4000 }).catch(() => fail(`${label}: no 400 ft choice on the wind card`))
    let w4 = null
    for (let i = 0; i < 20; i += 1) {
      await wait(500)
      w4 = JSON.parse(await ev(WIND))
      if (w4.present && w4.painted >= 36 && READ.test(w4.readout ?? '')) break
    }
    console.log(`  wind at 400 ft: ${JSON.stringify({ painted: w4?.painted, particles: w4?.particles, readout: w4?.readout })}`)
    if (crashed.length > 0) fail(`${label}: the page crashed at 400 ft: ${crashed[0]}`)
    else if (!w4?.present || w4.painted < 36 || !READ.test(w4.readout ?? '')) fail(`${label}: the wind layer did not draw at 400 ft`)
    await page.locator('.seg__btn', { hasText: 'Surface' }).first().click({ timeout: 4000 }).catch(() => {})
    await wait(800)
    /*
     * Batch SIMPLE-4, Section 2.1: HRRR at 400 ft. Open-Meteo has no HRRR at
     * 120 m (null every hour, and so does the gate's stand-in now,
     * scripts/openMeteoFake.mjs); asked alone the field was empty and the
     * map drew nothing. The ⋯ menu picks the model and the height.
     */
    {
      /*
       * The ⋯ menu's state is read back, never assumed. Dry run, 30 Nov, iPhone home
       * screen: the restore to Surface did not land (the zooms after it read no gust:
       * still 400 ft), its failure was caught silently, the menu stayed open, the next
       * ⋯ tap closed it, "Layers off" was never found, the wind stayed on and every later
       * check looked at the wrong map (failure-modes B and C). Each pick now opens the
       * menu from closed, taps the item as a finger would, says what is under the item
       * when the tap cannot land, checks the result on ⋯'s own label, and leaves the
       * menu closed.
       */
      const MORE = '[data-wind-timebar] [data-layer-more]'
      const moreState = () => page.evaluate((m) => {
        const b = document.querySelector(m)
        return b ? { open: b.getAttribute('aria-expanded') === 'true', label: b.getAttribute('aria-label') ?? '' } : null
      }, MORE)
      const closeMenu = async () => {
        if ((await moreState())?.open) {
          await page.locator(MORE).first().click({ timeout: 3000 }).catch(() => undefined)
          await wait(300)
        }
      }
      /* Where the item is and what is on top of its centre, when a tap cannot land on it. */
      const whyNot = (sel) => page.evaluate((q) => {
        const e = document.querySelector(q)
        if (!e) return 'not in the menu (is the menu open?)'
        const r = e.getBoundingClientRect()
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        const name = (n) => (n === null ? 'nothing (off the screen)' : `${n.tagName.toLowerCase()}${typeof n.className === 'string' && n.className.trim() !== '' ? '.' + n.className.trim().split(/\s+/).join('.') : ''}`)
        return `at ${JSON.stringify([r.left, r.top, r.right, r.bottom].map(Math.round))} in ${innerWidth}x${innerHeight}, ${top !== null && (top === e || e.contains(top)) ? 'on top' : `under ${name(top)}`}`
      }, `[data-layer-menu] ${sel}`)
      const pick = async (sel, want, what) => {
        await closeMenu()
        const opened = await page.locator(MORE).first().click({ timeout: 3000 }).then(() => true, () => false)
        if (!opened) {
          fail(`${label}: no ⋯ on the wind bar to pick ${what}`)
          return false
        }
        await wait(300)
        const tapped = await page.locator(`[data-layer-menu] ${sel}`).first().click({ timeout: 3000 }).then(() => true, () => false)
        if (!tapped) {
          fail(`${label}: ${what} in the wind bar's ⋯ menu cannot be tapped: ${await whyNot(sel)}`)
          /* Set through the element itself, so the checks after this one still look at the map they mean to. */
          await page.evaluate((q) => document.querySelector(q)?.click(), `[data-layer-menu] ${sel}`)
        }
        await wait(400)
        await closeMenu()
        const st = await moreState()
        const ok = st !== null && !st.open && want.test(st.label)
        if (!ok) fail(`${label}: after picking ${what} the wind bar's ⋯ reads ${JSON.stringify(st)}`)
        return tapped && ok
      }
      const picked = (await pick('[data-model-pick="hrrr"]', /model HRRR/, 'HRRR')) && (await pick('[data-level-pick="400"]', /height 400 ft, model HRRR/, '400 ft'))
      if (picked) {
        let wh = null
        for (let i = 0; i < 20; i += 1) {
          await wait(500)
          wh = JSON.parse(await ev(WIND))
          if (wh.present && wh.painted >= 36 && READ.test(wh.readout ?? '')) break
        }
        console.log(`  HRRR at 400 ft: ${JSON.stringify({ painted: wh?.painted, particles: wh?.particles, readout: wh?.readout, model: wh?.bar?.model })}`)
        if (!wh?.present || wh.painted < 36 || !READ.test(wh.readout ?? '')) fail(`${label}: with HRRR at 400 ft the wind layer drew ${wh?.painted ?? 0} of 36 spots and reads "${wh?.readout}"`)
        await glassCheck('HRRR at 400 ft')
        await shot('wind-hrrr-400')
      }
      /* Back to Blend at the surface, checked, before the zooms and Layers off. */
      await pick('[data-model-pick="blend"]', /model Blend/, 'Blend')
      await pick('[data-level-pick="0"]', /height surface, model Blend/, 'Surface')
      console.log(`  the wind bar after the HRRR check: ${JSON.stringify(await moreState())}`)
      /*
       * Batch SIMPLE-4, Section 2.1 (gate 30 Nov: Surface "under button.pill-venue" from the
       * home-screen icon): every item of the ⋯ menu where a finger is, at this screen and at
       * 390 x 664: on screen, inside the safe area, on top at its centre. Counted, so an
       * empty menu is not a pass.
       */
      const reach = async (where) => {
        await closeMenu()
        await page.locator(MORE).first().click({ timeout: 3000 }).catch(() => undefined)
        await wait(300)
        const items = await page.evaluate(([top, bottom]) => [...document.querySelectorAll('[data-layer-menu] [role^="menuitem"]')].map((e) => {
          const r = e.getBoundingClientRect()
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
          const name = hit === null ? 'nothing' : `${hit.tagName.toLowerCase()}${typeof hit.className === 'string' && hit.className.trim() !== '' ? '.' + hit.className.trim().split(/\s+/).join('.') : ''}`
          return { t: (e.textContent ?? '').trim(), box: [r.left, r.top, r.right, r.bottom].map(Math.round), inside: r.top >= top && r.bottom <= innerHeight - bottom && r.left >= 0 && r.right <= innerWidth, onTop: hit !== null && (hit === e || e.contains(hit)), under: name, tall: r.height >= 44 }
        }), [insets.top, insets.bottom])
        await closeMenu()
        console.log(`  ⋯ menu at ${where}: ${items.length} items, ${items.filter((i) => i.inside && i.onTop && i.tall).length} where a finger is`)
        /* SIMPLE-8c decisions, 1: 2 heights, 3 models and Tide; Layers off is the row's Off chip now. */
        if (items.length < 6) fail(`${label}, ${where}: the wind bar's ⋯ menu has ${items.length} items, not the height, the model and the layers`)
        for (const i of items) if (!i.inside || !i.onTop || !i.tall) fail(`${label}, ${where}: the ⋯ menu's "${i.t}" is not where a finger is: ${JSON.stringify(i)}`)
      }
      await reach(`${viewport.width} x ${viewport.height}`)
      if (viewport.height !== 664) {
        await page.setViewportSize({ width: 390, height: 664 })
        await wait(900)
        await reach('390 x 664')
        await page.setViewportSize(viewport)
        await wait(900)
      }
    }
    /* Batch TRUTH, Section 7: wind colour at the map's centre at every zoom, a street to the world (the marker reads the same point at every zoom). */
    for (const z of [12, 7, 4, 2]) {
      await ev(`window.__probe?.map?.jumpTo({ zoom: ${z} })`)
      let wz = null
      for (let i = 0; i < 24; i += 1) {
        await wait(500)
        wz = JSON.parse(await ev(WIND))
        if (wz.centre > 0 && READ.test(wz.readout ?? '')) break
      }
      console.log(`  wind at zoom ${z}: centre alpha ${wz?.centre}, painted ${wz?.painted} of 36, "${wz?.readout}"`)
      if (!(wz?.centre > 0)) fail(`${label}: no wind colour at the map's centre at zoom ${z}`)
      if (/No wind here|didn.t load/.test(wz?.readout ?? '')) fail(`${label}: at zoom ${z} the readout says "${wz?.readout}"`)
      await shot(`wind-z${z}`)
    }
    await ev(`window.__probe?.map?.jumpTo({ zoom: 16.5 })`)
    await wait(800)
    /*
     * Batch SIMPLE-2, Section 5 (board Wind_Map): the bar's chips are Wind ·
     * Radar · Clouds, Wind on, and ⋯ holds the height, the model, the tide and
     * Layers off.
     */
    const chips = JSON.parse(await ev(`JSON.stringify([...document.querySelectorAll('[data-wind-timebar] .ltl__seg [data-layer-pick]')].map((b) => ({ p: b.dataset.layerPick, t: b.textContent.trim(), on: b.getAttribute('aria-checked') === 'true', w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height) })))`))
    console.log(`  the bar's chips: ${chips.map((c) => `${c.t}${c.on ? ' (on)' : ''} ${c.w}x${c.h}`).join(' · ')}`)
    /* SIMPLE-8c decisions, 1 (11 Dec): Off is the row's last chip; ⋯ has no Layers off. */
    if (chips.map((c) => c.t).join(' · ') !== 'Wind · Radar · Clouds · Off') fail(`${label}: the bar's chips read ${JSON.stringify(chips.map((c) => c.t))}, not Wind · Radar · Clouds · Off`)
    else if (!chips[0].on || chips.slice(1).some((c) => c.on)) fail(`${label}: with the wind on, the chips on are ${JSON.stringify(chips.filter((c) => c.on).map((c) => c.t))}`)
    if (chips.some((c) => c.w < 44 || c.h < 44)) fail(`${label}: a chip is under a finger's 44 px: ${JSON.stringify(chips)}`)
    /* The row is one line: play, the time over now, the chips and ⋯ inside the screen, none over another. */
    const row = JSON.parse(await ev(`JSON.stringify([...(document.querySelector('[data-wind-timebar] .ltl__row')?.querySelectorAll('.ltl__play, .ltl__when, .ltl__chip, .ltl__more') ?? [])].map((e) => { const q = e.getBoundingClientRect(); return { c: String(e.className.baseVal ?? e.className).split(' ')[0], l: q.left, t: q.top, r: q.right, b: q.bottom } }))`))
    const hit = row.flatMap((a, i) => row.slice(i + 1).filter((b) => a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5).map((b) => `${a.c} over ${b.c}`))
    if (row.length < 6) fail(`${label}: the bar's row has ${row.length} of play, the time and now, three chips and ⋯`)
    if (hit.length > 0) fail(`${label}: in the bar's row ${hit.join(', ')}`)
    if (row.some((e) => e.l < 0 || e.r > viewport.width)) fail(`${label}: the bar's row runs off the screen: ${JSON.stringify(row.map((e) => [e.c, Math.round(e.l), Math.round(e.r)]))}`)
    if (new Set(row.map((e) => Math.round((e.t + e.b) / 2 / 4))).size > 2) fail(`${label}: the bar's row is not one line: ${JSON.stringify(row.map((e) => [e.c, Math.round(e.t)]))}`)
    /* Wind mode hides the rail and the layer chip; the row's Off chip turns it off and gives them back (Batch DRONE, Section 3; SIMPLE-8c decisions, 1: no longer under ⋯). */
    await page.locator('[data-wind-timebar] .ltl__seg [data-wind-off]').first().click({ timeout: 4000 }).catch(() => fail(`${label}: no way to turn the wind off from its bar`))
    await wait(800)
    watchdog.note(`${label} wind`)

    /*
     * Batch SIMPLE-2, Section 5.4 (Trey and Jwilly): no dashed sun or moon
     * line over the radar or the clouds. Read from the map's own sources: the
     * axis through the pin and the rays. First the precondition, with every
     * layer off: the lines are there to lose (failure-modes.md, B).
     */
    const LINES = `JSON.stringify((() => { const m = window.__probe?.map; if (!m || !m.getSource) return null; const n = (id) => { const src = m.getSource(id); const d = src?.serialize?.().data; return d && Array.isArray(d.features) ? d.features.length : -1 }; return { axis: n('sun-axis'), rays: n('sun-rays'), pills: document.querySelectorAll('.raypills > *').length } })())`
    const linesNow = async () => JSON.parse(await ev(LINES))
    /* By day the sun's dashed axis runs through the pin whatever the Sun switch says (the line that stayed over the radar). */
    const off = await linesNow()
    console.log(`  sun and moon lines, layers off: ${JSON.stringify(off)}`)
    if (off === null) fail(`${label}: could not read the map's sun and moon sources (no probe)`)
    else if (off.axis + off.rays <= 0) fail(`${label}: could not look: no sun or moon line on the map with every layer off, so their going under radar proves nothing (${JSON.stringify(off)})`)

    /* RADAR: the legend in the time sheet's place, on screen, and staying. */
    await openFeatures()
    await page.locator('[data-weather="radar"]').click()
    await wait(800)
    const checkRadar = async (when) => {
      const r = JSON.parse(await ev(RADAR))
      const s = JSON.parse(await ev(SHEET))
      console.log(`  radar ${when}: ${JSON.stringify({ ...r, text: r.text?.slice(0, 60) })} sheet ${s.detent}${s.timebar ? ' with the time bar' : ''}`)
      if (!r.present || !r.shown) return fail(`${label}, radar ${when}: the radar legend is not on show`)
      if (!r.inPeek) fail(`${label}, radar ${when}: the legend is not in the time sheet's place (it is in the card)`)
      if (s.timebar) fail(`${label}, radar ${when}: the time bar is still in the peek beside the legend`)
      if (!r.bar) fail(`${label}, radar ${when}: no labelled bar, light to extreme, in the legend`)
      const floor = viewport.height - insets.bottom
      for (const [name, b] of [['legend', r.legend], ['legend and timeline', r.whole], ['radar slider', r.range]]) {
        if (b === null) {
          if (name === 'radar slider') fail(`${label}, radar ${when}: no radar slider on show`)
          continue
        }
        if (b[0] < 0 || b[1] < 0 || b[2] > viewport.width || b[3] > floor) fail(`${label}, radar ${when}: the ${name} runs off the screen: ${JSON.stringify(b)} in ${viewport.width} x ${floor}`)
      }
      if (/\bsafe\b|\ball clear\b|\bclear to\b|\bclear of\b/i.test(r.text)) fail(`${label}, radar ${when}: the legend says safe or clear: ${JSON.stringify(r.text)}`)
    }
    await checkRadar('on')
    looked.radar += 1
    {
      const l = await linesNow()
      console.log(`  sun and moon lines, radar on: ${JSON.stringify(l)}`)
      if (l === null || l.axis !== 0 || l.rays !== 0 || l.pills !== 0) fail(`${label}: with radar on the sun and moon lines are on the map: ${JSON.stringify(l)}`)
      /* The bar's chips over the radar legend, Radar on (one bar, ux-rules 15). */
      const rc = JSON.parse(await ev(`JSON.stringify([...document.querySelectorAll('.sheet__peek [data-layer-chips="radar"] .ltl__seg [data-layer-pick]')].map((b) => (b.getAttribute('aria-checked') === 'true' ? '*' : '') + b.textContent.trim()))`))
      console.log(`  radar's chips: ${rc.join(' · ')}`)
      if (rc.join(' · ') !== 'Wind · *Radar · Clouds · Off') fail(`${label}: over the radar legend the chips read ${JSON.stringify(rc)}, not Wind · Radar (on) · Clouds · Off`)
    }
    await shot('radar')

    /* RADAR FRAMES: Play changes what is on the glass (Batch SIMPLE-4, Section 2.2). */
    {
      /* The map between the top bar and the sheet: the glass, not the legend's words. */
      const mapShot = async () => {
        const box = JSON.parse(await ev(`JSON.stringify((() => { const s = document.querySelector('.sheet'); const top = s ? s.getBoundingClientRect().top : innerHeight; return { x: 0, y: 120, width: innerWidth, height: Math.max(40, Math.round(top) - 128) } })())`))
        return decodePng(new Uint8Array(await page.screenshot({ clip: box })))
      }
      const differing = (a, b) => {
        if (a.width !== b.width || a.height !== b.height) return -1
        let n = 0
        for (let k = 0; k < a.data.length; k += 4) if (Math.abs(a.data[k] - b.data[k]) + Math.abs(a.data[k + 1] - b.data[k + 1]) + Math.abs(a.data[k + 2] - b.data[k + 2]) > 36) n += 1
        return n
      }
      /* The real signal: the map idle with its tiles in, not a timer. */
      const idle = () => ev(`new Promise((r) => { const m = window.__probe?.map; if (!m) return r(false); if (m.loaded() && m.areTilesLoaded()) return r(true); const t = setTimeout(() => r(false), 10000); m.once('idle', () => { clearTimeout(t); r(true) }) })`)
      const frameNow = () => ev(`document.querySelector('.sheet__peek [data-radar-frame]')?.getAttribute('data-radar-frame') ?? null`)
      const radarTiles = () => ev(`window.__probe?.map?.getSource('radar')?.tiles?.[0] ?? null`)
      const framesNow = async () => JSON.parse(await ev(`JSON.stringify((() => { const t = document.querySelector('.sheet__peek [data-radar-frames]'); return t ? { n: Number(t.getAttribute('data-radar-frames')), ready: Number(t.getAttribute('data-radar-ready') ?? -1) } : null })())`))
      /* Zoomed out round the pier, so the fixture's shower is on screen (its disc sits in each zoom 10 tile). */
      await ev(`window.__probe?.map?.jumpTo({ zoom: 8 })`)
      await idle()
      let fr = null
      for (let k = 0; k < 30; k += 1) {
        fr = await framesNow()
        if (fr !== null && fr.n > 0 && fr.ready === fr.n) break
        await wait(500)
      }
      console.log(`  radar frames: ${JSON.stringify(fr)}`)
      if (fr === null || !(fr.n > 0)) fail(`${label}: could not look: the radar legend lists no frames (${JSON.stringify(fr)})`)
      else {
        if (fr.ready !== fr.n) fail(`${label}: only ${fr.ready} of ${fr.n} radar frames were in hand after 15 s`)
        await idle()
        await wait(400)
        const a = await mapShot()
        const baseline = differing(a, await mapShot())
        await ev(`window.__probe.map.setLayoutProperty('radar', 'visibility', 'none')`)
        await idle()
        await wait(300)
        const rainPx = differing(a, await mapShot())
        await ev(`window.__probe.map.setLayoutProperty('radar', 'visibility', 'visible')`)
        await idle()
        await wait(300)
        const frameA = await frameNow()
        const tilesA = await radarTiles()
        const play = page.locator('.sheet__peek .wlay__play').first()
        await play.click({ timeout: 4000 }).catch(() => fail(`${label}: no Play on the radar's legend`))
        let frameB = frameA
        for (let k = 0; k < 20 && frameB === frameA; k += 1) {
          await wait(200)
          frameB = await frameNow()
        }
        if ((await play.getAttribute('aria-pressed').catch(() => null)) === 'true') await play.click().catch(() => undefined)
        await idle()
        await wait(300)
        const tilesB = await radarTiles()
        const b = await mapShot()
        const changed = differing(a, b)
        await shot('radar-played')
        looked.frames += 1
        console.log(`  radar play: frame ${frameA} -> ${frameB}; tiles ${String(tilesA).slice(-40)} -> ${String(tilesB).slice(-40)}; rain on the glass ${rainPx} px, still ${baseline} px, changed ${changed} px`)
        if (rainPx < 300) fail(`${label}: could not look: the radar layer drew ${rainPx} px on the glass (hidden against shown), so a frame change could not be seen`)
        else {
          if (frameB === null || frameB === frameA) fail(`${label}: Play did not move the radar's frame in 4 s (still ${frameA})`)
          if (tilesB === tilesA) fail(`${label}: Play moved the slider to ${frameB}, but the map's radar tiles are still ${tilesA}`)
          if (changed <= Math.max(200, baseline * 5)) fail(`${label}: Play moved to ${frameB}, but only ${changed} px of the map changed (${baseline} px between two shots of one frame)`)
        }
      }
    }

    await wait(5000)
    await checkRadar('after 5 s')
    /* Raised: the legend is the peek's, so it stays at every height. */
    await page.locator('.sheet__handle').click()
    await wait(900)
    await checkRadar('with the sheet raised')
    await shot('radar-raised')
    watchdog.note(`${label} radar`)
    /* Clouds from the bar's own chip: no sun or moon line either; then Layers off brings them back. */
    await page.locator('.sheet__handle').click()
    await wait(600)
    await page.locator('.sheet__peek [data-layer-chips] [data-layer-pick="clouds"]').first().click({ timeout: 4000 }).catch(() => fail(`${label}: no Clouds chip on the radar's bar`))
    await wait(1500)
    {
      const l = await linesNow()
      const on = await ev(`document.querySelector('.mode-plan')?.getAttribute('data-weather-layer')`)
      console.log(`  sun and moon lines, clouds on (${on}): ${JSON.stringify(l)}`)
      if (on !== 'clouds') fail(`${label}: the Clouds chip left the layer at ${on}`)
      if (l === null || l.axis !== 0 || l.rays !== 0 || l.pills !== 0) fail(`${label}: with the clouds on the sun and moon lines are on the map: ${JSON.stringify(l)}`)
      await shot('clouds')
      /* SIMPLE-8c decisions, 1: Off is the clouds bar's chip, not under ⋯. */
      await page.locator('.ltl__seg [data-wind-off]').first().click({ timeout: 4000 }).catch(() => fail(`${label}: no Off chip on the clouds bar`))
      await wait(1200)
      const back = await linesNow()
      console.log(`  sun and moon lines, layers off again: ${JSON.stringify(back)}`)
      if (back === null || back.axis + back.rays <= 0) fail(`${label}: the sun and moon lines did not come back with the layers off: ${JSON.stringify(back)}`)
    }
    await ctx.close()
  }
} finally {
  for (const b of Object.values(browsers)) await b.close()
}
watchdog.stop()
if (looked.wind === 0 || looked.radar === 0 || looked.frames === 0 || looked.features === 0) {
  console.log(`=== MAP LAYERS AUDIT ABORTED: nothing was looked at ${JSON.stringify(looked)} ===`)
  process.exit(2)
}
console.log(`  screenshots: ${OUT}`)
console.log(`\n=== MAP LAYERS PROBLEMS: ${problems} ===`)
process.exit(problems === 0 ? 0 : 1)
