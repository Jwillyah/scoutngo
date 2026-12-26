/*
 * WIND = THE MAP, IN WEBKIT, AS A TAB AND STANDALONE (Batch SIMPLE-2,
 * Section 5; boards docs/mockups/simple2/Wind_Map.png, Wind_Charts.png).
 *
 * Usage:  node scripts/audit-wind.mjs [screenshot-dir]
 *
 * The Virginia Beach pier with the Air 3S in the bag (rated 12 m/s, 27 mph).
 * Open-Meteo answers five models with the wind FROM the north (0°) at
 * 10-15 m/s at the ground and stronger aloft; KNTU's METAR says 02007KT; the
 * buoy says 6 m/s from 350°.
 *
 *   the map   the Wind chip opens the map on the wind layer at now, with the
 *             marker on the spot, Map | Charts in the top bar (Map on), the
 *             bar's chips Wind · Radar · Clouds with Wind on, no planner; the
 *             marker's readout beside the marker, on the glass, below the top
 *             bar and above the sheet, also with the spot 30 px from the
 *             right edge (flipped to its left)
 *   Charts    the ONE Wind page (SIMPLE-8, 4.12): the big now word, the
 *             next line, the 24 h line with its gust band and arrows pointing
 *             south (TO = FROM + 180), the hours "N → S", the grid by height
 *             with numbers, amber over the Air 3S's rating, the station
 *             by its place (Oceana airport, never the id KNTU, 3.4) and the
 *             five forecasts, no model names, no "More details ›", no
 *             "safe", nothing past 390 px, and no planner
 *   Map       Charts › Map is the map's wind again; Back is the home, the
 *             layers off
 *
 * SIMPLE-8c (11 Dec; board docs/mockups/map3x.png): the map is the screen.
 * The top is ‹ back and the chip row Wind · Rain · Clouds (no Map | Charts
 * on the map: "Charts stays on the Wind page"); the readout is the answer
 * bubble, and a tap on it is Charts; the day bar's day chips and hour strip
 * are gone (behind WEATHER_MAP_V3) for one card at the bottom: the time,
 * the tag, Live · 24 h · 3 days, one slider, the kt scale. Its checks here:
 * the card on the glass at 390 x 844, 390 x 664 and 412 x 915, under 15% of
 * the full heights, a drag on its slider moving the time.
 */
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { webkit, devices } from './gate/playwright.mjs'
import { answer } from './gate/fixtures.mjs'
import { ensureApp, goToStage, guardAudit, startWatchdog, APP_ORIGIN } from './preflight.mjs'
import { shareLink } from '../src/lib/planShare.ts'
import { CALIBRATION_VENUE } from '../src/lib/venue.ts'
import { placeKey } from '../src/core/venueName.ts'
import { WIND_MODELS } from '../src/lib/windModelsData.ts'
import { windOnGlass } from './windGlass.mjs'

guardAudit('wind')
const watchdog = startWatchdog('wind', 300_000)
const OUT = process.argv[2] ?? join(process.env.SCOUTNGO_OUT ?? tmpdir(), 'wind')
mkdirSync(OUT, { recursive: true })

const PIER = { lat: 36.8435575, lon: -75.9713104 }
await ensureApp()
const venue = { ...CALIBRATION_VENUE, name: { key: placeKey(String(PIER.lat), String(PIER.lon)), name: 'Virginia Beach Fishing Pier' }, latitude: String(PIER.lat), longitude: String(PIER.lon), date: '2026-10-30', startTime: '09:00', endTime: '11:00' }
const url = new URL(await shareLink(`${APP_ORIGIN}/`, { id: 'wind', name: 'Wind check', savedAt: '2026-10-29T00:00:00Z', venue, kit: { bodyIds: [], lensIds: [], droneIds: ['dji-air-3s'], styleNotes: '' }, positions: [] }))
/* ?probe=1: the map reachable, to put the spot near the right edge. */
url.searchParams.set('probe', '1')

let problems = 0
let looked = 0
const fail = (why) => {
  console.log('      PROBLEM: ' + why)
  problems += 1
}
const asked = { models: 0, grid: 0, nws: 0, buoy: 0 }

function models(u) {
  const days = Number(u.searchParams.get('forecast_days') ?? 3)
  const time = Array.from({ length: days * 24 }, (_, i) => new Date(Date.UTC(2026, 9, 30) + i * 3_600_000).toISOString().slice(0, 16))
  const hourly = { time }
  WIND_MODELS.forEach((m, k) => {
    hourly[`wind_speed_10m_${m}`] = time.map(() => 11 + k)
    hourly[`wind_direction_10m_${m}`] = time.map(() => [350, 355, 0, 5, 10][k])
    hourly[`wind_gusts_10m_${m}`] = time.map(() => 16 + k)
    hourly[`wind_speed_80m_${m}`] = time.map(() => 14 + k)
    hourly[`wind_direction_80m_${m}`] = time.map(() => 0)
    hourly[`wind_speed_120m_${m}`] = time.map(() => 16 + k)
    hourly[`wind_direction_120m_${m}`] = time.map(() => 0)
  })
  return { hourly }
}

/*
 * Batch SIMPLE-4, Section 2.1: the wind layer's own grid (src/lib/useWindViewport.ts
 * blockUrl), the same north wind at every point. This audit refused it until
 * 30 Nov, so the map it opened never drew a field and nothing here could see
 * that the phone's drew nothing either.
 */
function grid(u) {
  const points = (u.searchParams.get('latitude') ?? '').split(',').filter(Boolean).length || 1
  const models = (u.searchParams.get('models') ?? '').split(',').filter(Boolean)
  const days = Number(u.searchParams.get('forecast_days') ?? 3)
  const time = Array.from({ length: days * 24 }, (_, i) => new Date(Date.UTC(2026, 9, 30) + i * 3_600_000).toISOString().slice(0, 16))
  const vars = (u.searchParams.get('hourly') ?? '').split(',').filter(Boolean)
  const names = models.length <= 1 ? vars.map((v) => [v, '']) : vars.flatMap((v) => models.map((m) => [`${v}_${m}`, m]))
  /* HRRR as Open-Meteo answers it: nothing at 120 m. */
  const hourly = Object.fromEntries([['time', time], ...names.map(([n, m]) => [n, time.map(() => (m === 'gfs_hrrr' && /120m/.test(n) ? null : /direction/.test(n) ? 0 : /gust/.test(n) ? 16 : 11))])])
  return points === 1 ? { hourly } : Array.from({ length: points }, () => ({ hourly }))
}
const GRID = /^wind_speed_(10m,wind_direction_10m,wind_gusts_10m|120m,wind_direction_120m)$/

const browser = await webkit.launch()
try {
  for (const [label, insets] of [['browser', { top: 0, bottom: 0 }], ['standalone', { top: 47, bottom: 34 }]]) {
    console.log(`\n### ${label}`)
    const ctx = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 } })
    /* Registered first, so the routes after it (which Playwright tries first) answer before it. Outside hosts only: a bare word would match the dev server's own modules (/src/lib/overpass.ts). */
    await ctx.route(/^https:\/\/[^/]*(open-meteo|tidesandcurrents|arcgisonline|openfreemap|amazonaws|nominatim|overpass)|\/api\/forecast\?/, (r) => r.fulfill({ status: 503, body: 'not in this audit' }))
    /* Batch Flow, Section 6: the dial's picture. The tab is answered (the gate's flat imagery fixture) and must show it; standalone is refused and must draw nothing, never a broken-image mark. */
    if (label === 'browser') await ctx.route(/World_Imagery\/MapServer\/export/, async (r) => {
      const f = await answer(r.request().url())
      return r.fulfill({ status: f.status, contentType: f.type, body: f.body })
    })
    await ctx.route(/api\.open-meteo\.com\/v1\/forecast/, (r) => {
      const u = new URL(r.request().url())
      if ((u.searchParams.get('hourly') ?? '').includes('wind_speed_120m') && u.searchParams.has('models')) {
        asked.models += 1
        return r.fulfill({ json: models(u) })
      }
      if (GRID.test(u.searchParams.get('hourly') ?? '')) {
        asked.grid += 1
        return r.fulfill({ json: grid(u) })
      }
      return r.fulfill({ status: 503, body: 'not in this audit' })
    })
    /* SIMPLE-8d-1e: the points lookup goes through this app's NOAA function (a POST to /api/noaa, { ask: 'points' }); the station ids to weather.gov. */
    await ctx.route(/api\.weather\.gov|\/api\/noaa$/, (r) => {
      const u = new URL(r.request().url())
      const noaa = u.pathname === '/api/noaa' ? (r.request().postDataJSON() ?? {}).ask : null
      if (noaa !== null && noaa !== 'points') return r.fallback()
      asked.nws += 1
      if (u.pathname.startsWith('/points/') || noaa === 'points') return r.fulfill({ json: { properties: { observationStations: 'https://api.weather.gov/gridpoints/AKQ/102,53/stations' } } })
      if (u.pathname.endsWith('/stations')) return r.fulfill({ json: { features: [{ properties: { stationIdentifier: 'KNTU' } }] } })
      return r.fulfill({ json: { properties: { rawMessage: 'METAR KNTU 301256Z 02007KT 10SM BKN030 17/15 A3026', timestamp: '2026-10-30T12:56:00+00:00' } } })
    })
    await ctx.route(/\/api\/buoy/, (r) => {
      asked.buoy += 1
      return r.fulfill({ json: { status: 'ok', station: '44099', at: '2026-10-30T12:40:00Z', waveM: 1, periodS: 8, fromDeg: 80, wind: { at: '2026-10-30T12:40:00Z', mps: 6, fromDeg: 350, gustMps: 8 } } })
    })
    await ctx.addInitScript(([top, bottom]) => {
      /* Past the cover: on a cold dev server it took the taps meant for the map. */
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
    await page.clock.setFixedTime(new Date('2026-10-30T13:30:00Z'))
    const wait = (ms) => page.waitForTimeout(ms)
    const ev = (x) => page.evaluate(x)
    await page.goto(url.href)
    await wait(3500)
    await page.getByRole('button', { name: /^open$/i }).click({ timeout: 4000 }).catch(() => {})
    await wait(1500)
    await page.getByText(/^(Open the map|Open ScoutNGo)$/).click({ timeout: 4000 }).catch(() => {})
    await wait(1500)
    await goToStage(ev, wait, 'plan')
    await wait(2500)
    /* Batch SIMPLE-2, Section 5: the map's Wind chip opens the map on the wind layer, not a page (POLISH-3 1: the home's Wind tile is the Wind page now). */
    await page.locator('.chip2[data-chip="wind"]').first().tap()
    const MAPSTATE = `(() => {
      const box = (e) => { if (!e) return null; const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0 ? { l: Math.round(q.left), t: Math.round(q.top), r: Math.round(q.right), b: Math.round(q.bottom) } : null }
      const tabs = [...document.querySelectorAll('.topbar [data-wind-tab]')].map((t) => ({ text: t.textContent.trim(), on: t.getAttribute('aria-selected') === 'true' }))
      const chips = [...document.querySelectorAll('[data-wind-timebar] .ltl__seg [data-layer-pick]')].map((b) => (b.getAttribute('aria-checked') === 'true' ? '*' : '') + b.textContent.trim())
      const ring = document.querySelector('[data-layer-marker="wind"] .lmark__ring')
      /* SIMPLE-8c: the new screen's floor is its one card (the sheet is not under it). */
      const v3card = document.querySelector('.wmap-card')
      const sheet = v3card ?? document.querySelector('.sheet')
      return {
        v3: v3card !== null,
        chipsV3: [...document.querySelectorAll('.wmap-chips [data-layer-pick]')].map((b) => (b.getAttribute('aria-checked') === 'true' ? '*' : '') + b.textContent.trim()),
        timeV3: v3card?.querySelector('[data-map-time]')?.textContent?.trim() ?? null,
        layer: document.querySelector('.mode-plan')?.getAttribute('data-weather-layer') ?? null,
        view: document.querySelector('[data-wind-view]')?.getAttribute('data-wind-view') ?? null,
        tabs,
        chips,
        atNow: !!document.querySelector('[data-wind-timebar] .ltl__now') && !document.querySelector('[data-wind-timebar] .ltl__when--go'),
        atSpot: document.querySelector('[data-layer-marker="wind"]')?.getAttribute('data-at-spot') ?? null,
        ring: box(ring),
        card: box(document.querySelector('[data-marker-readout="wind"]')),
        side: document.querySelector('[data-marker-readout="wind"]')?.dataset.side ?? null,
        topbar: box(document.querySelector('.topbar')),
        sheetTop: sheet ? Math.round(sheet.getBoundingClientRect().top) : null,
        home: !!document.querySelector('.home'),
        planner: [...document.querySelectorAll('.mode-setup, .shootc')].some((e) => e.getBoundingClientRect().height > 0) || [...document.querySelectorAll('button')].some((b) => b.getBoundingClientRect().height > 0 && /^Suggest$/.test((b.textContent ?? '').trim())),
        page: !!document.querySelector('.wcharts, .dpage--wind'),
      }
    })()`
    let m = null
    for (let i = 0; i < 24; i += 1) {
      await wait(500)
      m = await ev(MAPSTATE)
      if (m.view === 'map' && m.layer === 'wind' && m.card !== null && m.ring !== null) break
    }
    looked += 1
    console.log(`  the map: ${JSON.stringify(m)}`)
    /* The readout on the glass: beside the ring (no pixel shared), inside the screen, below the top bar, above the sheet. */
    const readoutOk = (s, where) => {
      if (s.card === null || s.ring === null) return fail(`${label}, ${where}: no marker or no readout beside it (${JSON.stringify({ ring: s.ring, card: s.card })})`)
      const apart = s.card.l >= s.ring.r || s.card.r <= s.ring.l
      if (!apart) fail(`${label}, ${where}: the readout sits on the marker: ${JSON.stringify({ ring: s.ring, card: s.card })}`)
      if (s.card.l < 0 || s.card.r > 390) fail(`${label}, ${where}: the readout runs off the screen sideways: ${JSON.stringify(s.card)}`)
      if (s.topbar !== null && s.card.t < s.topbar.b) fail(`${label}, ${where}: the readout is up under the top bar: ${JSON.stringify({ card: s.card, topbar: s.topbar })}`)
      if (s.sheetTop !== null && s.card.b > s.sheetTop) fail(`${label}, ${where}: the readout runs under the sheet: ${JSON.stringify({ card: s.card, sheetTop: s.sheetTop })}`)
    }
    if (m.layer !== 'wind' || m.view !== 'map') fail(`${label}: the Wind chip did not open the map's wind view (layer ${m.layer}, view ${m.view})`)
    else {
      if (m.v3) {
        /* SIMPLE-8c, 1.1-1.2: no Map | Charts on the map; ‹ back and Wind · Rain · Clouds, Wind on; the card at now. */
        if (m.tabs.length !== 0) fail(`${label}: Map | Charts is still on the map: ${JSON.stringify(m.tabs)}`)
        /* And Off at its end (the plain map's door, the old bar's More › Off). */
        if (m.chipsV3.join(' · ') !== '*Wind · Rain · Clouds · Off') fail(`${label}: the chip row reads ${JSON.stringify(m.chipsV3)}, not Wind (on) · Rain · Clouds · Off`)
        if (!/^Now /.test(m.timeV3 ?? '')) fail(`${label}: the wind view did not open at now ("${m.timeV3}")`)
      } else {
        if (m.tabs.map((t) => t.text).join('|') !== 'Map|Charts' || !m.tabs[0].on || m.tabs[1].on) fail(`${label}: no Map | Charts at the top with Map on: ${JSON.stringify(m.tabs)}`)
        /* SIMPLE-8c decisions, 1: Off is the row's last chip. */
        if (m.chips.join(' · ') !== '*Wind · Radar · Clouds · Off') fail(`${label}: the bar's chips read ${JSON.stringify(m.chips)}, not Wind (on) · Radar · Clouds · Off`)
        if (!m.atNow) fail(`${label}: the wind view did not open at now`)
      }
      if (m.atSpot !== '1') fail(`${label}: the marker is not on the spot (${m.atSpot})`)
      if (m.page) fail(`${label}: a page is over the map's wind`)
      if (m.planner) fail(`${label}: the planner is on the map's wind`)
      readoutOk(m, 'the spot in the middle')
    }
    /* Batch SIMPLE-4, Section 2.1: the wind's colour on the glass, as the Wind chip opens it (scripts/windGlass.mjs). */
    for (let i = 0; i < 12; i += 1) {
      if (Number(await ev(`document.querySelector('canvas.windv3__field')?.dataset.cells ?? 0`)) > 0) break
      await wait(500)
    }
    const g = await windOnGlass(page).catch((e) => ({ error: String(e?.message ?? e) }))
    console.log(`  wind on the glass: ${g.error ?? `${g.painted} of ${g.regions} open regions changed by the layer (open map ${JSON.stringify(g.band)} px)`}`)
    if (g.error !== undefined) fail(`${label}: could not look at the wind on the glass: ${g.error}`)
    else if (g.verdict !== 'ok') fail(`${label}: the Wind chip's map, on the glass: ${g.verdict} (open map ${JSON.stringify(g.band)} px; shares ${JSON.stringify(g.shares)})`)
    await page.screenshot({ path: join(OUT, `wind-map-${label}.png`) })
    /*
     * THE DAY BAR (Batch SIMPLE-3, Section 5b; board Wind_Bar_8): day tabs under one day of 24 bars.
     * The tabs exist and name a top wind or "calm"; a tap changes the day (and the header's day);
     * a drag across the bars changes the header's time; the handle is a finger's 44 px; the arrows
     * are the day's every third hour; a pull past the edge moves a day.
     */
    const DAYBAR = `(() => {
      const bar = document.querySelector('[data-wind-timebar] [data-day-bar]')
      if (!bar) return null
      const box = (e) => { if (!e) return null; const q = e.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom, w: q.width, h: q.height } }
      return {
        tabs: [...bar.querySelectorAll('[data-day-tab]')].map((t) => ({ k: t.dataset.dayTab, text: t.textContent.trim(), on: t.getAttribute('aria-selected') === 'true', h: Math.round(t.getBoundingClientRect().height) })),
        when: document.querySelector('[data-wind-when]')?.textContent ?? null,
        value: document.querySelector('[data-bar-value]')?.textContent ?? null,
        bars: bar.querySelectorAll('.ltl__bar').length,
        arrows: bar.querySelectorAll('.ltl__arrow').length,
        plot: box(bar.querySelector('[data-day-plot]')),
        handle: box(bar.querySelector('[data-timeline-handle]')),
        track: box(bar.querySelector('[data-timeline-track]')),
        limit: box(bar.querySelector('[data-drone-limit]')),
        thumb: box(bar.querySelector('[data-timeline-thumb]')),
        sheetTop: Math.round(document.querySelector('.sheet')?.getBoundingClientRect().top ?? -1),
      }
    })()`
    const d0 = m.v3 ? null : await ev(DAYBAR)
    if (m.v3) {
      /*
       * SIMPLE-8c, 1.5: the day chips and the hour strip are gone (WEATHER_MAP_V3): one card. On the glass at
       * every size, under 15% of the full heights, and a drag on its slider moves the time.
       */
      const CARD = `(() => { const c = document.querySelector('.wmap-card'); if (!c) return null; const q = c.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom, h: q.height, vw: innerWidth, vh: innerHeight, time: c.querySelector('[data-map-time]')?.textContent?.trim() ?? null, scale: c.querySelector('[data-scale]')?.dataset.scale ?? null } })()`
      const c0 = await ev(CARD)
      console.log(`  the card: ${JSON.stringify(c0)}`)
      if (c0 === null) fail(`${label}: no card on the map's wind`)
      else {
        if (c0.h / c0.vh >= 0.15) fail(`${label}: the card is ${Math.round(c0.h)} px of ${c0.vh} (under 15%)`)
        if (c0.scale !== 'wind') fail(`${label}: no kt scale on the wind's card (${c0.scale})`)
        await page.locator('[data-range-pick="24h"]').first().tap().catch(() => fail(`${label}: no 24 h on the card`))
        await wait(500)
        await ev(`(() => { const el = document.querySelector('.wmap-slider__range'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, '600'); el.dispatchEvent(new Event('input', { bubbles: true })) })()`)
        await wait(700)
        const c1 = await ev(CARD)
        console.log(`  the slider moved: ${JSON.stringify(c0.time)} -> ${JSON.stringify(c1?.time)}`)
        if (c1 === null || c1.time === c0.time) fail(`${label}: a move of the card's slider left the time at ${JSON.stringify(c0.time)}`)
        /* Back to now for what follows. */
        await page.locator('[data-range-pick="live"]').first().tap().catch(() => undefined)
        await ev(`(() => { const el = document.querySelector('.wmap-slider__range'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, String(Math.round(1000 * 2 / 3))); el.dispatchEvent(new Event('input', { bubbles: true })) })()`)
        await wait(700)
      }
      if (label === 'browser') {
        for (const [vw, vh] of [[390, 664], [412, 915]]) {
          await page.setViewportSize({ width: vw, height: vh })
          await wait(900)
          const c = await ev(CARD)
          if (c === null || c.l < 0 || c.r > vw || c.b > vh || (vh >= 800 && c.h / vh >= 0.15)) fail(`${label}: the card does not fit ${vw} x ${vh}: ${JSON.stringify(c)}`)
          await page.screenshot({ path: join(OUT, `wind-card-${vw}x${vh}.png`) })
        }
        await page.setViewportSize({ width: 390, height: 844 })
        await wait(900)
      }
    }
    if (!m.v3) console.log(`  day bar: ${JSON.stringify(d0 === null ? null : { ...d0, plot: undefined, track: undefined, limit: undefined, thumb: undefined })}`)
    if (d0 === null) {
      if (!m.v3) fail(`${label}: no day bar on the wind`)
    } else {
      if (d0.tabs.length < 3 || d0.tabs.filter((t) => t.on).length !== 1) fail(`${label}: the day tabs are ${JSON.stringify(d0.tabs)}`)
      if (!d0.tabs.every((t) => /^[A-Z][a-z]{2}(calm|max \d+ \w+|—)$/.test(t.text))) fail(`${label}: a day tab does not read "Mon calm" or "Mon max 19 kt": ${JSON.stringify(d0.tabs.map((t) => t.text))}`)
      if (d0.tabs.some((t) => t.h < 44)) fail(`${label}: a day tab is under 44 px tall`)
      /* This audit's forecast host is refused (the models answer only), so the hours are unknown: no bars, and the value line says so. With data, one day's 24. */
      if (d0.bars !== 0 ? d0.bars < 20 || d0.bars > 25 : !/did not say/.test(d0.value ?? '')) fail(`${label}: the bar draws ${d0.bars} hourly bars, not one day's 24`)
      if (d0.arrows > 8) fail(`${label}: ${d0.arrows} arrows for one day: more than every third hour`)
      const fit0 = await ev(`(() => { const b = document.querySelector('[data-wind-timebar]')?.getBoundingClientRect(); const dk = document.querySelector('.dock')?.getBoundingClientRect(); return { b: Math.round(b.bottom), dock: dk && dk.height > 0 ? Math.round(dk.top) : null, vh: innerHeight } })()`)
      console.log(`  day bar fit: ${JSON.stringify(fit0)}`)
      if (fit0.b > Math.min(fit0.vh, fit0.dock ?? fit0.vh)) fail(`${label}: the day bar runs under the dock or off the screen: ${JSON.stringify(fit0)}`)
      if (d0.handle === null || d0.handle.w < 44 || d0.handle.h < 44) fail(`${label}: the thumb's handle is ${JSON.stringify(d0.handle)}, under 44 px`)
      if (d0.limit !== null && d0.thumb !== null && !(d0.limit.r <= d0.thumb.l - 1 || d0.limit.l >= d0.thumb.r + 1)) fail(`${label}: the drone limit's words are under the thumb: ${JSON.stringify({ limit: d0.limit, thumb: d0.thumb })}`)
      if (!/ kt| mph| km\/h| m\/s|did not say/.test(d0.value ?? '')) fail(`${label}: the header's value line reads ${JSON.stringify(d0.value)}`)
      /* A tap on the next day's tab changes the day: that tab on, the header's day word follows. */
      const pick = d0.tabs.find((t) => !t.on)
      await page.locator(`[data-wind-timebar] [data-day-tab="${pick.k}"]`).tap()
      await wait(600)
      const d1 = await ev(DAYBAR)
      if (d1.tabs.find((t) => t.k === pick.k)?.on !== true) fail(`${label}: tapping the ${pick.text} tab did not select it: ${JSON.stringify(d1.tabs)}`)
      if (d1.when === d0.when || d1.when.slice(0, 3) !== pick.text.slice(0, 3)) fail(`${label}: after the tap the header says ${JSON.stringify(d1.when)} (was ${JSON.stringify(d0.when)}), not ${pick.text.slice(0, 3)}`)
      /* A drag across the bars changes the header's time, and nothing else moves (the sheet's top, the day). */
      const t1 = d1.track
      const y = (d1.plot.t + d1.plot.b) / 2
      await page.mouse.move(d1.plot.l + d1.plot.w * 0.1, y)
      await page.mouse.down()
      for (let i = 1; i <= 10; i += 1) await page.mouse.move(d1.plot.l + d1.plot.w * (0.1 + 0.07 * i), y + (i % 2 ? 6 : -6))
      const mid = await ev(DAYBAR)
      await page.mouse.up()
      await wait(400)
      const d2 = await ev(DAYBAR)
      console.log(`  drag: header ${JSON.stringify(d1.when)} -> ${JSON.stringify(mid.when)} -> ${JSON.stringify(d2.when)}; value ${JSON.stringify(d2.value)}; track ${Math.round(t1.h)} px tall`)
      if (d2.when === d1.when) fail(`${label}: dragging across the bars left the header at ${JSON.stringify(d2.when)}`)
      if (d2.sheetTop !== d1.sheetTop) fail(`${label}: the drag moved the sheet (${d1.sheetTop} -> ${d2.sheetTop})`)
      if (d2.tabs.find((t) => t.on)?.k !== pick.k) fail(`${label}: a drag inside the day changed the day tab`)
      /* Pulled past the right edge: the next day. */
      await page.mouse.move(d2.plot.l + d2.plot.w * 0.9, y)
      await page.mouse.down()
      for (let i = 1; i <= 6; i += 1) await page.mouse.move(Math.min(389, d2.plot.r + 5 * i), y)
      await wait(250)
      await page.mouse.up()
      await wait(400)
      const d3 = await ev(DAYBAR)
      const was = Number(pick.k)
      if (was + 1 < d0.tabs.length && d3.tabs.find((t) => t.on)?.k !== String(was + 1)) fail(`${label}: pulling past the right edge did not move to the next day: ${JSON.stringify(d3.tabs.map((t) => t.on))}`)
      /* Back to now for what follows. */
      await page.locator('[data-wind-timebar] .ltl__when--go').tap({ timeout: 2000 }).catch(() => {})
      await wait(800)
    }
    await page.screenshot({ path: join(OUT, `wind-daybar-${label}.png`) })
    /* The day bar at the other sizes it must hold (the contact sheets): a short phone and a tall one. */
    if (label === 'browser' && !m.v3) {
      for (const [vw, vh] of [[390, 664], [412, 915]]) {
        await page.setViewportSize({ width: vw, height: vh })
        await wait(900)
        const fit = await ev(`(() => { const b = document.querySelector('[data-wind-timebar]')?.getBoundingClientRect(); const dk = document.querySelector('.dock')?.getBoundingClientRect(); return b ? { dock: dk && dk.height > 0 ? Math.round(dk.top) : null, b: Math.round(b.bottom), r: Math.round(b.right), l: Math.round(b.left), t: Math.round(b.top) } : null })()`)
        if (fit === null || fit.r > vw || fit.l < 0 || fit.b > Math.min(vh, fit.dock ?? vh)) fail(`${label}: the day bar does not fit ${vw} x ${vh}: ${JSON.stringify(fit)}`)
        await page.screenshot({ path: join(OUT, `wind-daybar-${vw}x${vh}.png`) })
      }
      await page.setViewportSize({ width: 390, height: 844 })
      await wait(900)
    }
    /* The spot 30 px from the right edge: the readout flips to its left and stays on the glass. */
    await ev(`(() => { const mp = window.__probe?.map; if (!mp) return; const w = mp.getContainer().getBoundingClientRect().width; mp.panBy([-(w / 2 - 30), 0], { animate: false }) })()`)
    await wait(1200)
    const edge = await ev(MAPSTATE)
    console.log(`  the spot at the right edge: readout ${edge.side} ${JSON.stringify(edge.card)} beside ${JSON.stringify(edge.ring)}`)
    if (edge.side !== 'left') fail(`${label}: near the right edge the readout is on the ${edge.side}, not flipped to the left`)
    readoutOk(edge, 'the spot near the right edge')
    await page.screenshot({ path: join(OUT, `wind-map-edge-${label}.png`) })
    await ev(`(() => { const mp = window.__probe?.map; if (!mp) return; const w = mp.getContainer().getBoundingClientRect().width; mp.panBy([w / 2 - 30, 0], { animate: false }) })()`)

    /*
     * CHARTS (SIMPLE-8, 4.12; mockups docs/mockups/wind_A.png, wind_A2.png):
     * the ONE Wind page. The big now word, the next line, the 24 h line with
     * its gust band and arrows every 3 h pointing south (TO = FROM + 180), the
     * hours "N → S", the grid by height with numbers (amber over the Air 3S's
     * rating), the station (Oceana airport from the NNE, its age) and the five
     * forecasts in one card, no model names, no "More details ›".
     */
    /* SIMPLE-8c, 1.4: Charts is the bubble's door ("Charts stays on the Wind page"); before, the Charts tab at the top. */
    if (m.v3) await page.locator('[data-bubble="wind"] .lmark__open').first().tap().catch(() => fail(`${label}: no answer bubble to open Charts from the map's wind`))
    else await page.locator('[data-wind-tab="charts"]').first().tap().catch(() => fail(`${label}: no Charts at the top of the map's wind`))
    let w = null
    for (let i = 0; i < 20; i += 1) {
      await wait(500)
      w = await ev(`(() => {
        const p = document.querySelector('.wcharts')
        if (!p) return null
        const sources = p.querySelector('[data-wind-sources]')?.textContent ?? ''
        const arrows = [...p.querySelectorAll('[data-wind-arrow]')].map((a) => a.getAttribute('transform'))
        /* SIMPLE-8, 3.4: the station is said by its place, "Oceana airport" (KNTU), never its id alone. */
        if (arrows.length === 0 || !/Oceana airport/.test(sources)) return null
        return {
          big: p.querySelector('.wone__now')?.textContent ?? '',
          /* SIMPLE-8b, 0.2: the big word's knots, the line's first point, the grid's ground cell (now). */
          one: [p.querySelector('.wone__now')?.getAttribute('data-wind-now') ?? '', (p.querySelector('[data-kts]')?.getAttribute('data-kts') ?? '').split(',')[0], [...p.querySelectorAll('.wone__hrow')].find((r) => r.querySelector('.wone__rowk')?.textContent?.trim() === 'ground')?.querySelector('.wone__cell')?.textContent?.trim() ?? ''],
          next: p.querySelector('.wone__next')?.textContent ?? '',
          small: p.querySelector('.wone__small')?.textContent ?? '',
          tabs: [...p.querySelectorAll('.tipage__tabs [role="tab"]')].map((t) => (t.getAttribute('aria-selected') === 'true' ? '*' : '') + t.textContent.trim()),
          line: Number(p.querySelector('[data-wind-line]')?.getAttribute('data-wind-line') ?? 0),
          gust: !!p.querySelector('[data-gust-line]'),
          arrows,
          rows: [...p.querySelectorAll('.wone__row')].map((r) => r.textContent),
          grid: Number(p.querySelector('[data-wind-grid]')?.getAttribute('data-wind-grid') ?? 0),
          cells: p.querySelectorAll('.wone__cell:not(.wone__cell--none)').length,
          over: p.querySelectorAll('.wone__cell--over').length,
          gridSub: p.querySelector('.wone__height .wone__cardsub')?.textContent ?? '',
          sources,
          more: !!p.querySelector('.tipage__more'),
          text: p.textContent,
          wide: document.documentElement.scrollWidth > innerWidth + 1 || [...p.querySelectorAll('*')].some((e) => e.getBoundingClientRect().right > innerWidth + 1),
          planner: [...document.querySelectorAll('.mode-setup, .shootc')].some((e) => e.getBoundingClientRect().height > 0),
        }
      })()`)
      if (w !== null) break
    }
    console.log(`  charts: ${JSON.stringify(w === null ? null : { ...w, text: undefined, arrows: w.arrows.slice(0, 2), rows: w.rows.slice(0, 2) })}`)
    if (w === null) fail(`${label}: Charts did not open with the line and the station`)
    else {
      if (w.tabs.join('|') !== 'Map|*Charts') fail(`${label}: Charts has no Map | Charts with Charts on: ${JSON.stringify(w.tabs)}`)
      if (!/^\d+ (kt|mph|km\/h|m\/s)$/.test(w.big)) fail(`${label}: a 10-15 m/s wind's big word reads "${w.big}"`)
      if (w.next === '') fail(`${label}: no line saying what is next under the big word`)
      /* SIMPLE-8b, 0.2: the briefing refused here, the big word said the models' raw 25 kt over a line and a grid leaned to KNTU's 7 kt (10 kt). One wind now. */
      if (w.one.some((v) => v === '') || new Set(w.one).size !== 1) fail(`${label}: the big word, the line's first point and the grid's ground cell are not one number: ${JSON.stringify(w.one)}`)
      if (!/^(Gusts \d+ now · )?Oceana airport, \d+ (min|h)/.test(w.small)) fail(`${label}: the small line is not "Gusts … now · Oceana airport, … ago": "${w.small}"`)
      if (w.line < 20) fail(`${label}: the 24 h line has ${w.line} hours`)
      if (!w.gust) fail(`${label}: no gust band's dashed top on the 24 h line`)
      /*
       * The line's first arrow is the hour that holds now (the mockup's arrow over "now"; the old bars
       * drew one only on every sixth clock hour, so never this one). That hour is the one wind leaned to
       * KNTU's 02007KT (from 020°, src/lib/windNow.ts windAt), so it points between S and the station's
       * SSW (180–200; the 10 Dec dry run drew 192). From three hours on the lean has faded and
       * every arrow points south for the forecast's north wind.
       */
      const deg = (t) => Number(/rotate\(([\d.]+)\)/.exec(t ?? '')?.[1] ?? NaN)
      if (w.arrows.length < 3 || !(deg(w.arrows[0]) >= 175 && deg(w.arrows[0]) <= 200) || !w.arrows.slice(1).every((t) => deg(t) >= 175 && deg(t) <= 185)) fail(`${label}: the line's arrows do not point south for a north wind (the first, now's hour, between S and the station's SSW): ${JSON.stringify(w.arrows)}`)
      if (w.rows.length < 5 || !w.rows.slice(1).some((r) => /N{1,2}[EW]? → S{1,2}[EW]?/.test(r))) fail(`${label}: the hour rows do not say "N → S": ${JSON.stringify(w.rows)}`)
      if (w.grid !== 12 || w.cells < 40) fail(`${label}: the by-height grid has ${w.grid} hours and ${w.cells} cells`)
      if (!/Air 3S/.test(w.gridSub) || w.over === 0) fail(`${label}: the grid's amber is not over the Air 3S's rating (${w.over} amber, "${w.gridSub}")`)
      if (!/Oceana airport.*NNE.*\d+ (min|h)/.test(w.sources) || !/forecasts agree|Five forecasts/.test(w.sources)) fail(`${label}: no station (Oceana airport from the NNE, its age) and forecasts card: ${JSON.stringify(w.sources)}`)
      if (/\bKNTU\b/.test(w.small + w.sources)) fail(`${label}: Charts names the station by its id KNTU (SIMPLE-8, 3.4: by its place): ${JSON.stringify([w.small, w.sources])}`)
      if (/HRRR|ECMWF|\bGFS\b/.test(w.text)) fail(`${label}: a model is named on the page (only under How we got this)`)
      if (w.more) fail(`${label}: Charts has a "More details ›" again (4.12: one Wind page)`)
      if (/\bsafe\b/i.test(w.text)) fail(`${label}: Charts says safe`)
      if (w.wide) fail(`${label}: something on Charts runs past 390 px`)
      if (w.planner) fail(`${label}: the planner is on screen with Charts`)
    }
    await page.screenshot({ path: join(OUT, `wind-charts-${label}.png`) })
    await ev(`document.querySelector('.wcharts .ppage__body, .wcharts .tipage__swipe')?.scrollTo?.(0, 99999)`).catch(() => {})
    await wait(300)
    await page.screenshot({ path: join(OUT, `wind-charts-low-${label}.png`) })

    /* CHARTS › MAP: the map's wind again, never the planner. */
    await page.locator('.wcharts [role="tab"]', { hasText: 'Map' }).first().tap().catch(() => fail(`${label}: no Map tab on Charts`))
    let again = null
    for (let i = 0; i < 10; i += 1) {
      await wait(400)
      again = await ev(MAPSTATE)
      if (again.view === 'map' && !again.page) break
    }
    console.log(`  charts › map: ${JSON.stringify({ layer: again.layer, view: again.view, page: again.page, planner: again.planner })}`)
    if (again.layer !== 'wind' || again.view !== 'map' || again.page || again.planner) fail(`${label}: Charts › Map did not land on the map's wind: ${JSON.stringify(again)}`)

    /* BACK: the home, the layers off. */
    await page.locator('.topbar__back').first().tap().catch(() => fail(`${label}: no Back on the map's wind`))
    await wait(1500)
    const out = await ev(`({ layer: document.querySelector('.mode-plan')?.getAttribute('data-weather-layer') ?? null, view: document.querySelector('[data-wind-view]')?.getAttribute('data-wind-view') ?? null, home: !!document.querySelector('.home') })`)
    console.log(`  back: ${JSON.stringify(out)}`)
    if (out.layer !== 'off' || out.view !== null) fail(`${label}: Back left the wind view on (${JSON.stringify(out)})`)
    await ctx.close()
    watchdog.note(label)
  }
} finally {
  await browser.close()
}
watchdog.stop()
if (asked.models === 0 || asked.grid === 0 || asked.nws === 0) fail(`the app never asked for ${JSON.stringify(asked)}`)
if (looked === 0) {
  console.log('=== WIND AUDIT ABORTED: nothing was looked at ===')
  process.exit(2)
}
console.log(`  screenshots: ${OUT}`)
console.log(`\n=== WIND PROBLEMS: ${problems} ===`)
process.exit(problems === 0 ? 0 : 1)
