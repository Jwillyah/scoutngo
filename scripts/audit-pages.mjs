/*
 * THE PAGES OF THEIR OWN (Batch Pages; boards WeatherPage, SkyPage), IN
 * WEBKIT AND CHROMIUM, every phone the home is checked on but the short tab.
 *
 * Usage:  node scripts/audit-pages.mjs [screenshot-dir]
 *
 * From the home, as a person would:
 *
 *   Weather   Addendum 5, F5: "Weather ›" opens the ONE page: headline, hour
 *             strip, ONE chart, six tiles (Wind · Rain · UV · Humidity ·
 *             Pressure · Cloud), 7 days, the radar, in that order; it may
 *             scroll, nothing runs off its sides; the temperature is the
 *             home's; the chart says the start, high, low and end, a tick
 *             every 3 h, the 0/50/100 rain scale and now, and no two of its
 *             drawn words meet; "Forecasts agree / disagree today ›" opens
 *             the models and the 7 days the days, Back the page again; Back
 *             is the home. The fog line's door (visibility 500 m): the same
 *             page, scrolled to the chart, the window "Fog possible"
 *
 *   Drone     the home's Drone card opens it (Batch Flow, Section 5): the
 *             wind at 400 ft and the drone's limit, the air from the
 *             ground to 400 ft, the best time to fly, Airspace · Battery ·
 *             GPS, Preflight check and Plan the flight (Batch DRONE: the 3D view's button, renamed)
 *   Sky       the home's Sky card opens it; Sunset · Sunrise; the call
 *             on the 5-step scale (H12: Flat ... Fire) and a reason; the three plain
 *             checks by name; Golden · Set · Blue · Dark with times; RARE
 *             LIGHT THIS WEEK (rows or its own "nothing" line), never the
 *             icon-only week grid; Viewfinder and Calendar ›; the map's
 *             Cloud chip opens it too, and the map has no Sky sheet tabs
 *
 *   Back      Batch SIMPLE-3, Section 0.4: the spot search's × and Escape, from
 *             the home and from the map, and Back from Surf, Tide, Wind,
 *             Sky and Weather opened from the home: each lands where it
 *             came from, never on the spot search
 *
 *   Settings  Batch SIMPLE-5, addendum 6, G2 and G3 (WebKit, an iPhone 13
 *             tab): every way out of Settings, from the home and from the
 *             map, lands where it was opened from and never on the planner;
 *             and on a phone that picked Fish before it was turned off, no
 *             screen shows the word Fish (the block at the end says which)
 *
 * Nothing on a page says safe or clear (rule 28; ux-rules 12), except the
 * station's own "below 12,000 ft" cloud report, which is about cloud.
 */
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, webkit, devices } from './gate/playwright.mjs'
import { ensureApp, findChrome, goToStage, guardAudit, startWatchdog, APP_ORIGIN } from './preflight.mjs'
import { goHome, TILE_HOLD_MS } from './preflight.mjs'

import { shareLink } from '../src/lib/planShare.ts'
import { CALIBRATION_VENUE } from '../src/lib/venue.ts'
import { placeKey } from '../src/core/venueName.ts'

guardAudit('pages')
const watchdog = startWatchdog('pages', 900_000)
const OUT = process.argv[2] ?? join(process.env.SCOUTNGO_OUT ?? tmpdir(), 'pages')
mkdirSync(OUT, { recursive: true })

const PIER = { lat: 36.8435575, lon: -75.9713104 }
await ensureApp()
const venue = { ...CALIBRATION_VENUE, name: { key: placeKey(String(PIER.lat), String(PIER.lon)), name: 'Virginia Beach Fishing Pier' }, latitude: String(PIER.lat), longitude: String(PIER.lon), date: '2026-11-02', startTime: '06:00', endTime: '08:00' }
const url = await shareLink(`${APP_ORIGIN}/`, { id: 'pages', name: 'Pages check', savedAt: '2026-10-29T00:00:00Z', venue, kit: { bodyIds: [], lensIds: [], droneIds: ['dji-air-3s'], styleNotes: '' }, positions: [] })

let problems = 0
let looked = 0
const fail = (why) => {
  console.log('      PROBLEM: ' + why)
  problems += 1
}
/*
 * SIMPLE-8, 3.4: no shorthand in what a page shows: "g6" (gusts 6), a METAR's
 * cloud code ("BKN120"), "avg", "Tmrw". Read on every page this walk already
 * reads for "safe or clear" (tests/words.test.ts holds the source to it).
 */
const SHORTHAND = /\b[gG]\d+\b|\b(?:FEW|SCT|BKN|OVC)\d{3}\b|\bavg\b|\bTmrw\b/
let shorthandRead = 0
const noShorthand = (where, text) => {
  shorthandRead += 1
  const m = (text ?? '').match(SHORTHAND)
  if (m !== null) fail(`${where} says ${JSON.stringify(text.slice(Math.max(0, m.index - 30), m.index + 30))}: shorthand (SIMPLE-8, 3.4)`)
}

/** The page on top: whether its body scrolls, what runs off the screen or its sides, its text. */
const FIT = (sel) => `JSON.stringify((() => {
  const pg = document.querySelector(${JSON.stringify(sel)})
  if (pg === null) return { missing: true }
  const body = pg.querySelector('.ppage__body')
  const out = [...pg.querySelectorAll('*')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && !e.closest('.rstrip__map') && (b.bottom > innerHeight + 1 || b.right > innerWidth + 1 || b.left < -1) }).map((e) => (e.getAttribute('class') ?? e.tagName) + ' ' + Math.round(e.getBoundingClientRect().bottom)).slice(0, 4)
  return { scrolls: body.scrollHeight > body.clientHeight + 1, content: body.scrollHeight, box: body.clientHeight, out, text: pg.innerText }
})())`

/*
 * THE ONE WEATHER PAGE (Addendum 5, F5), read off the glass: its parts in
 * order, ONE chart with its words measured as drawn (getBoundingClientRect of
 * every <text>, so "no two words meet" is about the pixels, not the plan),
 * the tiles, the 7 days, the radar, the foot, and what runs off its sides.
 */
const ONE_WEATHER = `JSON.stringify((() => {
  const pg = document.querySelector('.wpage')
  if (pg === null) return { missing: true }
  const body = pg.querySelector('.ppage__body')
  const top = (sel) => { const e = body.querySelector(sel); return e === null ? null : Math.round(e.getBoundingClientRect().top + body.scrollTop) }
  const order = ['[data-weather-head]', '.wpage__hours', '[data-wdchart]', '.wtiles', '.wweek, .wpage__note', '.rstrip'].map((s) => [s, top(s)])
  const side = [...pg.querySelectorAll('*')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && !e.closest('.rstrip__map') && (b.right > innerWidth + 1 || b.left < -1) }).map((e) => (e.getAttribute('class') ?? e.tagName) + ' ' + Math.round(e.getBoundingClientRect().right)).slice(0, 4)
  const svg = pg.querySelector('[data-wdchart] svg')
  const words = svg === null ? [] : [...svg.querySelectorAll('text')].map((t) => { const r = t.getBoundingClientRect(); return { t: t.textContent, c: t.getAttribute('class'), x: r.left, y: r.top, w: r.width, h: r.height } })
  const meet = []
  for (let a = 0; a < words.length; a += 1) for (let b = a + 1; b < words.length; b += 1) { const p = words[a]; const q = words[b]; if (p.x + p.w - 0.5 > q.x && q.x + q.w - 0.5 > p.x && p.y + p.h - 0.5 > q.y && q.y + q.h - 0.5 > p.y) meet.push(p.t + ' on ' + q.t) }
  const sr = svg?.getBoundingClientRect()
  const cut = sr === undefined ? [] : words.filter((w) => w.x < sr.left - 1 || w.x + w.w > sr.right + 1).map((w) => w.t)
  return {
    order,
    side,
    charts: pg.querySelectorAll('[data-wdchart]').length,
    oldChart: pg.querySelectorAll('.wchart__line, .tipage__chart').length,
    more: pg.querySelectorAll('.tipage__more').length,
    temp: pg.querySelector('[data-shared="temp"]')?.getAttribute('data-value') ?? null,
    line: pg.querySelectorAll('[data-wdchart] .wdchart__line').length,
    /* The line's heights: one value is a flat day, said at its start and end only (src/core/weatherDayChart.ts). */
    heights: [...new Set([...pg.querySelectorAll('[data-wdchart] .wdchart__line')].flatMap((l) => (l.getAttribute('d') ?? '').match(/ [\\d.]+/g) ?? []))].length,
    roles: [...pg.querySelectorAll('[data-wdchart] .wdchart__temp')].flatMap((t) => (t.dataset.roles ?? '').split(' ')),
    ticks: [...pg.querySelectorAll('[data-wdchart] .wdchart__tick')].map((t) => t.textContent),
    scale: [...pg.querySelectorAll('[data-wdchart] .wdchart__scale')].map((t) => t.textContent),
    now: pg.querySelectorAll('[data-wdchart] [data-now]').length,
    words,
    meet,
    cut,
    chartW: sr === undefined ? 0 : Math.round(sr.width),
    tiles: [...pg.querySelectorAll('.wtile')].map((t) => [t.querySelector('.wtile__label')?.textContent, t.querySelector('.wtile__big')?.textContent, t.querySelector('.wtile__line')?.textContent]),
    days: pg.querySelectorAll('.wweek__day').length,
    foot: [...pg.querySelectorAll('.ppage__foot button')].map((b) => b.textContent),
    forecasts: pg.querySelector('[data-forecasts]')?.textContent ?? null,
    safety: pg.querySelector('.dpage__safety')?.textContent ?? null,
    text: pg.innerText,
  }
})())`

/*
 * SIMPLE-7 W1: THE SKY GLASS WEATHER PAGE (src/components/WeatherGlass.tsx;
 * mockup docs/mockups/simple7/wx_A.png), read off the glass: its parts in the
 * mockup's order, the drawn sky behind, eight tiles, the 7 days, the radar,
 * the promise and the foot, and nothing off its sides.
 */
const GLASS_WEATHER = `JSON.stringify((() => {
  const pg = document.querySelector('.wpage.wglass')
  if (pg === null) return { missing: true }
  const body = pg.querySelector('.ppage__body')
  const top = (sel) => { const e = body.querySelector(sel); return e === null ? null : Math.round(e.getBoundingClientRect().top + body.scrollTop) }
  const order = ['[data-weather-head]', '[data-summary]', '.wpage__hours--48', '.wglass__week, .wpage__note', '.rstrip', '.wglass__tiles', '.wglass__promise'].map((s) => [s, top(s)])
  const side = [...pg.querySelectorAll('*')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && !e.closest('.rstrip__map') && !e.closest('.wglass__hours') && !e.closest('.skyglass') && (b.right > innerWidth + 1 || b.left < -1) }).map((e) => (e.getAttribute('class') ?? e.tagName) + ' ' + Math.round(e.getBoundingClientRect().right)).slice(0, 4)
  const sky = pg.querySelector('canvas.skyglass')
  return {
    order,
    side,
    sky: sky === null ? null : { band: sky.dataset.skyGlass, motion: sky.dataset.motion ?? null, frameMs: sky.dataset.frameMs ?? null, w: sky.getBoundingClientRect().width, h: sky.getBoundingClientRect().height },
    temp: pg.querySelector('.wglass__temp')?.textContent ?? null,
    hours: pg.querySelectorAll('.wpage__hours--48 .hstrip__step').length,
    tiles: [...pg.querySelectorAll('.wglass__tile')].map((t) => [t.className.match(/wtile--([a-z]+)/)?.[1], t.querySelector('.wglass__big, .wglass__speed')?.textContent ?? null, t.querySelector('.wglass__line')?.textContent ?? null, t.querySelector('[data-tile-open]')?.dataset.tileOpen ?? null]),
    days: pg.querySelectorAll('.wglass__day').length,
    dayNames: [...pg.querySelectorAll('.wglass__day .wglass__name')].map((n) => n.textContent),
    summary: pg.querySelector('[data-summary] .wglass__words')?.textContent ?? null,
    foot: [...pg.querySelectorAll('.ppage__foot button')].map((b) => b.textContent),
    forecasts: pg.querySelector('[data-forecasts]')?.textContent ?? null,
    safety: pg.querySelector('.dpage__safety')?.textContent ?? null,
    text: pg.innerText,
  }
})())`

function glassWeatherProblems(label, d, homeTemp) {
  for (const [sel, y] of d.order) if (y === null) fail(`${label}: the Sky Glass Weather page has no ${sel}`)
  const ys = d.order.map(([, y]) => y).filter((y) => y !== null)
  if (ys.some((y, i) => i > 0 && y < ys[i - 1])) fail(`${label}: the Weather page's parts are out of order: ${JSON.stringify(d.order)}`)
  for (const o of d.side) fail(`${label}: on the Weather page ${o} runs off the side`)
  if (d.sky === null || d.sky.w < 300 || d.sky.h < 500) fail(`${label}: no drawn sky behind the Weather page (${JSON.stringify(d.sky)})`)
  if (d.sky !== null && d.sky.frameMs !== null && Number(d.sky.frameMs) > 2) fail(`${label}: the sky takes ${d.sky.frameMs} ms a frame (budget 2 ms)`)
  if (d.temp !== homeTemp) fail(`${label}: the Weather page says ${JSON.stringify(d.temp)}, the home ${JSON.stringify(homeTemp)}`)
  if (d.hours !== 48) fail(`${label}: ${d.hours} hours in the strip, not 48`)
  /* SIMPLE-8, 4.3: Precipitation and Pressure join (the fixtures answer both; Rain and Precipitation are drawn only when known). */
  const want = ['wind', 'feels', 'sunset', 'rain', 'precip', 'uv', 'humidity', 'pressure', 'visibility', 'moon']
  if (d.tiles.map((t) => t[0]).join('|') !== want.join('|')) fail(`${label}: the tiles are ${JSON.stringify(d.tiles.map((t) => t[0]))}, not ${want.join(' · ')}`)
  for (const [name, big, line, to] of d.tiles) {
    if (name !== 'moon' && (big === null || big === '—')) fail(`${label}: the ${name} tile reads ${JSON.stringify([big, line])} (the fixtures answer it)`)
    if (to === null || /plan/i.test(to)) fail(`${label}: the ${name} tile opens ${JSON.stringify(to)}`)
  }
  /*
   * SIMPLE-7 W1: the week starts at today (the old page listed every day the blend held, past ones too). The
   * fixtures' forecast week ends 5 Nov and the page clock is 2 Nov, so today is followed by every day still in it:
   * 2-5 Nov. Held: it starts with Today, each next day follows on, and there are no more than 7.
   */
  const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const names = d.dayNames ?? []
  if (names[0] !== 'Today') fail(`${label}: the 7 days do not start with Today: ${JSON.stringify(names)}`)
  if (d.days < 4 || d.days > 7) fail(`${label}: ${d.days} days in the week (the fixtures hold today and 3 more)`)
  for (let i = 2; i < names.length; i++) if (WEEK.indexOf(names[i]) !== (WEEK.indexOf(names[i - 1]) + 1) % 7) fail(`${label}: the week skips or repeats a day: ${JSON.stringify(names)}`)
  if (d.summary === null || d.summary.length < 8 || /did not say|Reading/.test(d.summary)) fail(`${label}: the summary reads ${JSON.stringify(d.summary)}`)
  if (!d.foot.includes('How we got this ›')) fail(`${label}: no "How we got this ›"`)
  if (!/^Forecasts (agree|disagree) today ›$/.test(d.forecasts ?? '')) fail(`${label}: the foot's forecasts line reads ${JSON.stringify(d.forecasts)}`)
  if (!d.text.includes('No ads. No account. Your spots stay on your phone.')) fail(`${label}: no "No ads. No account." promise`)
  if (d.safety !== 'Forecasts can be wrong · look first') fail(`${label}: the Weather safety line reads ${JSON.stringify(d.safety)}`)
  if (/\bsafe\b|all clear|clear to/i.test(d.text)) fail(`${label}: the Weather page says safe or clear`)
  noShorthand(`${label}: the Weather page`, d.text)
}

function oneWeatherProblems(label, d, homeTemp) {
  for (const [sel, y] of d.order) if (y === null) fail(`${label}: the one Weather page has no ${sel}`)
  const ys = d.order.map(([, y]) => y).filter((y) => y !== null)
  if (ys.some((y, i) => i > 0 && y < ys[i - 1])) fail(`${label}: the Weather page's parts are out of order: ${JSON.stringify(d.order)}`)
  for (const o of d.side) fail(`${label}: on the Weather page ${o} runs off the side`)
  if (d.charts !== 1) fail(`${label}: ${d.charts} charts on the Weather page, not ONE`)
  if (d.oldChart !== 0 || d.more !== 0) fail(`${label}: the tap-in page's chart or "More details" is still on the Weather page`)
  if (d.temp !== homeTemp) fail(`${label}: the Weather page says ${JSON.stringify(d.temp)}, the home ${JSON.stringify(homeTemp)}`)
  if (d.line < 1) fail(`${label}: the chart has no temperature line`)
  for (const r of d.heights > 1 ? ['start', 'high', 'low', 'end'] : ['start', 'end']) if (!d.roles.includes(r)) fail(`${label}: the chart does not say the ${r} temperature (${JSON.stringify(d.roles)}, ${d.heights} heights on its line)`)
  if (d.ticks.length < 6) fail(`${label}: ${d.ticks.length} hour ticks on 24 h, not one every 3 h`)
  if (d.scale.join('|') !== '0%|50%|100%' && !/rain/.test(d.scale.join(' '))) fail(`${label}: the rain scale reads ${JSON.stringify(d.scale)}`)
  if (d.now !== 1) fail(`${label}: no "now" marker on the chart`)
  if (d.words.length < 10) fail(`${label}: only ${d.words.length} words on the chart, so nothing to check for overlaps`)
  for (const m of d.meet) fail(`${label}: chart words meet: ${m}`)
  for (const c of d.cut) fail(`${label}: a chart word runs off the chart: ${c}`)
  const wantTiles = ['Wind', 'Rain', 'UV', 'Humidity', 'Pressure', 'Cloud']
  if (d.tiles.map((t) => t[0]).join('|') !== wantTiles.join('|')) fail(`${label}: the tiles are ${JSON.stringify(d.tiles.map((t) => t[0]))}, not ${wantTiles.join(' · ')}`)
  for (const [name, big, line] of d.tiles) if (!big || big === '—' || !line) fail(`${label}: the ${name} tile reads ${JSON.stringify([big, line])}`)
  if (d.days !== 7) fail(`${label}: ${d.days} days, not 7`)
  if (!d.foot.includes('How we got this ›')) fail(`${label}: no "How we got this ›"`)
  if (!/^Forecasts (agree|disagree) today ›$/.test(d.forecasts ?? '')) fail(`${label}: the foot's forecasts line reads ${JSON.stringify(d.forecasts)}`)
  if (/models? (split|agree)|leads here/i.test(d.foot.join(' '))) fail(`${label}: the foot still speaks of models: ${JSON.stringify(d.foot)}`)
  if (d.safety !== 'Forecasts can be wrong · look first') fail(`${label}: the Weather safety line reads ${JSON.stringify(d.safety)}`)
  if (/\bsafe\b|all clear|clear to/i.test(d.text)) fail(`${label}: the Weather page says safe or clear`)
  noShorthand(`${label}: the Weather page`, d.text)
}

const LOOKS = [
  ['iPhone tab', 'webkit', { width: 390, height: 844 }, { top: 0, bottom: 0 }],
  ['iPhone home screen', 'webkit', { width: 390, height: 844 }, { top: 47, bottom: 34 }],
  ['Android tab', 'chromium', { width: 412, height: 915 }, { top: 0, bottom: 0 }],
  ['Android installed', 'chromium', { width: 412, height: 915 }, { top: 24, bottom: 0 }],
]
const browsers = {}
try {
  /* SCOUTNGO_PAGES_SETTINGS_ONLY=1: only the Settings exits and Fish block at the end, for working on it (the gate runs it all). */
  for (const [label, engine, viewport, insets] of process.env.SCOUTNGO_PAGES_SETTINGS_ONLY === '1' ? [] : LOOKS) {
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
    await page.clock.install({ time: new Date('2026-11-02T15:30:00Z') })
    await page.clock.resume()
    const wait = (ms) => page.waitForTimeout(ms)
    const ev = (x) => page.evaluate(x)
    await page.goto(url)
    await wait(3500)
    await page.getByRole('button', { name: /^open$/i }).click({ timeout: 4000 }).catch(() => {})
    await goToStage(ev, wait, 'plan')
    await wait(2500)
    /* Batch SIMPLE-2, Section 2: the map's Back to the home (the menu has no Today card); each page from its tile. */
    await goHome(ev, wait)
    await wait(6000)
    if (!(await ev(`!!document.querySelector('.home')`))) {
      fail(`${label}: the map's Back to the home opened no home`)
      await ctx.close()
      continue
    }
    const homeTemp = await ev(`document.querySelector('.home .hwtile__temp')?.textContent ?? null`)

    /* ---------------------------------------------------------- Weather */
    /* Addendum 5, F5: ONE Weather page (src/config/flags.ts WEATHER_TWO_PAGES off). It scrolls; nothing runs off its sides. */
    const opened = await page.locator('.home [data-tile="weather"] .hwtile__temp').first().click({ timeout: 4000 }).then(() => true, () => false)
    if (!opened) fail(`${label}: no "Weather ›" on the home`)
    await wait(5000)
    const glassOn = await ev(`!!document.querySelector('.wpage.wglass')`)
    const d = glassOn ? { missing: true } : JSON.parse(await ev(ONE_WEATHER))
    if (glassOn) {
      /* SIMPLE-7 W1: the Sky Glass page; the 7 days and a Feels like tile one tap deeper, Back the page again. */
      const g = JSON.parse(await ev(GLASS_WEATHER))
      looked += 1
      console.log(`  Weather (Sky Glass): ${JSON.stringify({ ...g, text: undefined }).slice(0, 900)}`)
      glassWeatherProblems(label, g, homeTemp)
      if (await page.locator('.wpage .wglass__week').first().click({ timeout: 4000 }).then(() => true, () => false)) {
        await wait(900)
        if (!(await ev(`!!document.querySelector('.wpage .wxl__days')`))) fail(`${label}: the 7 days opened nothing`)
        await page.locator('.wpage .ppage__back').click()
        await wait(800)
        if (!(await ev(`!!document.querySelector('.wpage.wglass [data-summary]')`))) fail(`${label}: Back from the 7 days did not return to the Weather page`)
      } else fail(`${label}: no 7 days to tap`)
      if (await page.locator('.wpage [data-tile-open="details"]').first().click({ timeout: 4000 }).then(() => true, () => false)) {
        await wait(1500)
        if (!(await ev(`!!document.querySelector('.wpage [data-wdchart]')`))) fail(`${label}: Feels like opened no hour chart`)
        if (await ev(`!!document.querySelector('.mode-setup') || /Drag the pin/.test(document.body.innerText)`)) fail(`${label}: a Weather tile opened the planner`)
        await page.locator('.wpage .ppage__back').last().click()
        await wait(900)
        if (!(await ev(`!!document.querySelector('.wpage.wglass [data-summary]')`))) fail(`${label}: Back from Feels like did not return to the Weather page`)
      } else fail(`${label}: no Feels like tile to tap`)
      await page.screenshot({ path: join(OUT, `weather-${label.replace(/\s/g, '-').toLowerCase()}.png`) })
      await page.locator('.wpage .ppage__back').click()
      await wait(800)
      if (await ev(`!!document.querySelector('.wpage')`)) fail(`${label}: Back left the Weather page open`)
      if (!(await ev(`!!document.querySelector('.home')`))) fail(`${label}: Back from the Weather page is not the home`)
    } else if (d.missing) fail(`${label}: "Weather ›" opened no Weather page`)
    else {
      looked += 1
      console.log(`  Weather: ${JSON.stringify({ ...d, text: undefined, words: d.words.length }).slice(0, 700)}`)
      oneWeatherProblems(label, d, homeTemp)
      /* The models, one tap deeper: "Forecasts agree / disagree today ›" opens them; Back is the page again. */
      if (await page.locator('.wpage [data-forecasts]').first().click({ timeout: 4000 }).then(() => true, () => false)) {
        await wait(900)
        if (!(await ev(`!!document.querySelector('.wpage .wxl__modelspage')`))) fail(`${label}: "${d.forecasts}" opened no models page`)
        await page.locator('.wpage .ppage__back').click()
        await wait(800)
        if (!(await ev(`!!document.querySelector('.wpage [data-wdchart]')`))) fail(`${label}: Back from the models did not return to the one Weather page`)
      } else fail(`${label}: no "Forecasts … today ›" at the foot`)
      /* The 7 days in full, one tap; Back is the page again. */
      if (await page.locator('.wpage .wweek').first().click({ timeout: 4000 }).then(() => true, () => false)) {
        await wait(900)
        if (!(await ev(`!!document.querySelector('.wpage .wxl__days')`))) fail(`${label}: the 7 days opened nothing`)
        await page.locator('.wpage .ppage__back').click()
        await wait(800)
        if (!(await ev(`!!document.querySelector('.wpage [data-wdchart]')`))) fail(`${label}: Back from the 7 days did not return to the one Weather page`)
      } else fail(`${label}: no 7 days to tap`)
      await page.screenshot({ path: join(OUT, `weather-${label.replace(/\s/g, '-').toLowerCase()}.png`) })
      await page.locator('.wpage .ppage__back').click()
      await wait(800)
      if (await ev(`!!document.querySelector('.wpage')`)) fail(`${label}: Back left the Weather page open`)
      if (!(await ev(`!!document.querySelector('.home')`))) fail(`${label}: Back from the Weather page is not the home`)
    }

    /* --------------------------------------- back goes where you came from (Batch QA, Section 1) */
    if (await page.locator('.home [data-tile="surf"]').first().click({ timeout: 4000, noWaitAfter: true }).then(() => true, () => false)) {
      await wait(2500)
      await page.locator('.dpage--surf .ppage__back, .dpage--surf .dpage__back').first().click({ timeout: 4000, noWaitAfter: true }).catch(() => {})
      await wait(1500)
      const home = await ev(`!!document.querySelector('.home')`)
      console.log(`  Surf from the home, then back: ${home ? 'the home' : 'not the home'}`)
      if (!home) fail(`${label}: back from the Surf page the home opened is not the home`)
    }

    /* -------------------------------------------------------------- Sky */
    /*
     * noWaitAfter (Batch QA, Section 0): on the busy gate's Android Chrome a
     * card's tap was done and Playwright then waited past 4 s for "scheduled
     * navigations" (the shared plan's link tidies the address bar once it has
     * read it). Whether the page opened is checked by itself below.
     */
    const skyCard = await page.locator('.home [data-tile="sky"]').first().click({ timeout: 4000, noWaitAfter: true }).then(() => true, (e) => String(e?.message ?? e).split('\n').slice(0, 14).join(' | '))
    if (skyCard !== true) fail(`${label}: no Sky card on the home (${skyCard})`)
    await wait(5000)
    const k = JSON.parse(await ev(FIT('.spage')))
    if (k.missing) fail(`${label}: the Sky card opened no Sky page`)
    else {
      looked += 1
      console.log(`  Sky: ${k.content}/${k.box} px, ${k.out.length === 0 && !k.scrolls ? 'fits' : `scrolls or runs off ${JSON.stringify(k.out)}`}`)
      /*
       * Batch SIMPLE-2, Section 4: the Sky page is the tap-in skeleton, Now · Sunrise · Sunset · Night (fixed, SIMPLE-3 S3.1); at 10:30 AM it
       * opens on Now (src/core/skyTabs.ts): the sky in a word, the cams, then Clouds · Moving · (Rare light, only when it fires) · Next. Every
       * tab, every size and the Viewfinder are scripts/audit-sky.mjs's; here, the page the home's Sky card opens.
       */
      const TABS = `[...document.querySelectorAll('.tipage.spage .tipage__tabs [role="tab"]')]`
      const READ = `JSON.stringify({ seg: ${TABS}.map((b) => ({ t: b.textContent, on: b.getAttribute('aria-selected') === 'true' })), value: document.querySelector('.tipage.spage .tipage__value')?.textContent ?? null, sub: document.querySelector('.tipage.spage .tipage__sub')?.textContent ?? null, rows: [...document.querySelectorAll('.tipage.spage .tipage__row')].map((r) => (r.querySelector('.tipage__label') ?? r.querySelector('.tipage__morelabel'))?.textContent + ' ' + (r.querySelector('.tipage__val')?.textContent ?? '').trim()), picture: !!document.querySelector('.tipage.spage svg[data-sky-picture], .tipage.spage .skypic__none'), why: document.querySelector('.tipage.spage .spage__why:not(.spage__behind)')?.textContent ?? null, buttons: [...document.querySelectorAll('.tipage.spage .tipage__btn')].map((b) => b.textContent) })`
      /* Batch SIMPLE-5, C2: the page opens on the next event's tab (at 10:30 AM, Sunset); Now is a tap away. */
      const opened = JSON.parse(await ev(READ))
      if (opened.seg.map((x) => x.t).join('|') !== 'Now|Sunrise|Sunset|Night') fail(`${label}: the Sky page's tabs read ${JSON.stringify(opened.seg)}`)
      if (opened.seg[2]?.on !== true) fail(`${label}: the Sky page did not open on Sunset, the next event, at 10:30 AM (${JSON.stringify(opened.seg)})`)
      await ev(`${TABS}[0]?.click()`)
      await wait(800)
      const nowTab = JSON.parse(await ev(READ))
      console.log(`  Now: ${JSON.stringify(nowTab)}`)
      if (nowTab.seg[0]?.on !== true) fail(`${label}: Now did not open (${JSON.stringify(nowTab.seg)})`)
      if (!/^(Fog [^·]+ · )?(Textured clouds now|Light rays now|Iridescence now|A halo now|Color now|Afterglow now|Nothing special now)/.test(nowTab.sub ?? '')) fail(`${label}: Now's line reads ${JSON.stringify(nowTab.sub)}`)
      if (!/^Clouds /.test(nowTab.rows[0] ?? '') || /^Clouds\s*$/.test(nowTab.rows[0] ?? '')) fail(`${label}: Now does not say the clouds (${JSON.stringify(nowTab.rows[0])})`)
      if (!nowTab.rows.some((r) => /^Next (Sunset|Sunrise) \d+:\d\d [AP]M ?(Flat|A little|Some color|Good|Fire|No call yet)/.test(r))) fail(`${label}: Now's Next row reads ${JSON.stringify(nowTab.rows)}`)
      /* Batch SIMPLE-3, Section 3.1: the fixed pills, Sunset third. */
      await ev(`${TABS}[2]?.click()`)
      await wait(800)
      /* SIMPLE-7, S2.10 (mockup sky_A.png): the call, the Color tonight card, The light, the tiles; the light rows, the why line and the drawing are in More details. */
      const glass = JSON.parse(await ev(`JSON.stringify({ card: !!document.querySelector('.tipage.spage [data-color-open]'), ticks: [...document.querySelectorAll('.tipage.spage [data-light-tick]')].map((e) => e.getAttribute('data-light-tick')), tiles: [...document.querySelectorAll('.tipage.spage [data-sky-tile]')].map((e) => e.getAttribute('data-sky-tile')), callsKept: Number(document.querySelector('.tipage.spage [data-calls-kept]')?.getAttribute('data-calls-kept') ?? NaN) })`))
      console.log(`  Sunset glass: ${JSON.stringify(glass)}`)
      if (!glass.card) fail(`${label}: no Color tonight card with its "map ›" door on Sunset`)
      if (glass.ticks.join('|') !== 'golden|sunset|blue|dark') fail(`${label}: The light reads ${JSON.stringify(glass.ticks)}`)
      /*
       * SIMPLE-8, 1.4 and 4.4 (the batch changed what is right here): Call today only once this phone kept two calls for
       * the event (src/components/SkyPage.tsx CALL_TILE_MIN; a fresh phone at 10:30 AM has at most now's), and Why only
       * when there is something to say why with; whether there is, is the why line's under More details, read below.
       */
      if (!Number.isFinite(glass.callsKept)) fail(`${label}: Sunset's tiles do not say how many calls were kept`)
      const wantGlass = [...(glass.tiles.includes('why') ? ['why'] : []), ...(glass.callsKept >= 2 ? ['call'] : []), 'moon', 'cams']
      if (glass.tiles.join('|') !== wantGlass.join('|')) fail(`${label}: Sunset's tiles are ${JSON.stringify(glass.tiles)}, not ${JSON.stringify(wantGlass)} (${glass.callsKept} calls kept)`)
      await ev(`document.querySelector('.tipage.spage .tipage__more')?.click()`)
      await wait(600)
      const d0 = JSON.parse(await ev(READ))
      /* The first row is the More details button itself; the moved rows follow it. */
      const d = { ...d0, rows: d0.rows.slice(1) }
      console.log(`  ${JSON.stringify(d).slice(0, 500)}`)
      if (d.seg[2]?.on !== true) fail(`${label}: Sunset did not open (${JSON.stringify(d.seg)})`)
      if (!/^(Flat|A little|Some color|Good|Fire|No call yet)$/.test(d.value ?? '')) fail(`${label}: the call reads ${JSON.stringify(d.value)}`)
      /* SIMPLE-8, 4.4: a Why tile and a why line together, or neither (nothing seen toward the sun yet); never a "…" or an empty line. */
      if (glass.tiles.includes('why') && (!d.why || d.why === '…')) fail(`${label}: a Why tile, and no reason under the call`)
      if (!glass.tiles.includes('why') && d.why !== null) fail(`${label}: no Why tile, yet a why line under the call (${JSON.stringify(d.why)})`)
      if (!d.picture) fail(`${label}: no drawn sky toward the sun`)
      if (!/^Golden \d+:\d\d [AP]M–\d+:\d\d [AP]M/.test(d.rows[0] ?? '') || !/^Color \d+:\d\d [AP]M–/.test(d.rows[1] ?? '') || !/^Blue hour \d+:\d\d [AP]M–/.test(d.rows[2] ?? '') || !/^(Moon \d+% · (up|down)|Fog (Likely|Possible))/.test(d.rows[3] ?? '')) fail(`${label}: Sunset's rows read ${JSON.stringify(d.rows)}`)
      if (!d.buttons.some((b) => /Viewfinder/.test(b))) fail(`${label}: no "Viewfinder ›"`)
      if (/\bsafe\b|all clear|clear to/i.test(k.text)) fail(`${label}: the Sky page says safe or clear`)
      noShorthand(`${label}: the Sky page`, k.text)
      await page.screenshot({ path: join(OUT, `sky-${label.replace(/\s/g, '-').toLowerCase()}.png`) })
      await page.locator('.tipage.spage .ppage__back').click()
      await wait(800)
      if (await ev(`!!document.querySelector('.spage')`)) fail(`${label}: Back left the Sky page open`)
    }
    /* -------------------------------------------------------------- Drone (Batch Flow, Section 5; board D_Drone) */
    const droneCard = await page.locator('.home [data-tile="drone"]').first().click({ timeout: 4000, noWaitAfter: true }).then(() => true, (e) => String(e?.message ?? e).split('\n').slice(0, 14).join(' | '))
    if (droneCard !== true) fail(`${label}: no Drone card on the home (a drone is in this kit) (${droneCard})`)
    await wait(4000)
    /*
     * Batch SIMPLE-2, Section 4 (board Drone_Preflight): the Drone page is the tap-in skeleton. Tabs Preflight · Wind · Airspace, opening on
     * Preflight: "N to check", ten green or amber rows (Batch SIMPLE-5, Section 3: each FAA layer its own row), "Request in an FAA app ›"
     * and "Plan a shoot ›", the foot "Not official FAA · check LAANC".
     * Tapping the Airspace row opens the Airspace tab, the Wind row the Wind tab. Wind (the old Now page with By height's grid below it
     * on one scroll) and Airspace keep their SIMPLE-1 content.
     */
    await wait(2500)
    const PF_LABELS = ['Airspace', 'LAANC', 'Special use', 'Wind 400 ft', 'Gusts', 'Battery', 'Sunset', 'TFRs', 'Remote ID', 'Kp']
    const pf = JSON.parse(await ev(`JSON.stringify((() => { const p = document.querySelector('.drpage'); if (!p) return null; const rows = [...p.querySelectorAll('.tipage__rows .tipage__row:not(.tipage__more)')]; return { tabs: [...p.querySelectorAll('.tipage__tabs [role="tab"]')].map((b) => b.textContent), on: p.querySelector('.tipage__tabs [aria-selected="true"]')?.textContent ?? null, head: p.querySelector('.tipage__value')?.textContent ?? null, sub: p.querySelector('.tipage__sub')?.textContent ?? null, labels: rows.map((r) => r.querySelector('.tipage__label')?.textContent), tones: rows.map((r) => r.querySelector('.tipage__dot--good') ? 'green' : r.querySelector('.tipage__dot--caution') ? 'amber' : null), taps: rows.filter((r) => r.tagName === 'BUTTON').map((r) => r.querySelector('.tipage__label')?.textContent), tfr: rows.find((r) => r.querySelector('.tipage__label')?.textContent === 'TFRs')?.innerText ?? null, buttons: [...p.querySelectorAll('.tipage__actions a, .tipage__actions button')].map((b) => b.textContent.trim()), laanc: p.querySelector('.tipage__actions a')?.getAttribute('href') ?? null, safety: p.querySelector('.dpage__safety')?.textContent ?? null, text: p.innerText } })())`))
    console.log(`  Drone: ${JSON.stringify(pf === null ? null : { ...pf, text: undefined })}`)
    if (pf === null) fail(`${label}: the home's Drone card opened no Drone page`)
    else {
      if (pf.tabs.join('|') !== 'Preflight|Wind|Airspace') fail(`${label}: the Drone page's tabs are ${JSON.stringify(pf.tabs)}`)
      if (pf.on !== 'Preflight') fail(`${label}: the Drone page opened on ${JSON.stringify(pf.on)}, not Preflight`)
      if (!/^\d+ to check$/.test(pf.head ?? '')) fail(`${label}: the headline reads ${JSON.stringify(pf.head)}, not "N to check"`)
      if (pf.labels.join('|') !== PF_LABELS.join('|')) fail(`${label}: the Preflight rows are ${JSON.stringify(pf.labels)}`)
      if (pf.tones.some((t) => t !== 'green' && t !== 'amber')) fail(`${label}: a Preflight row is neither green nor amber: ${JSON.stringify(pf.tones)}`)
      if (pf.tones.filter((t) => t === 'amber').length !== Number.parseInt(pf.head ?? '', 10)) fail(`${label}: "${pf.head}" with ${pf.tones.filter((t) => t === 'amber').length} amber rows`)
      if (pf.taps.join('|') !== 'Airspace|LAANC|Special use|Wind 400 ft') fail(`${label}: the rows that open a tab are ${JSON.stringify(pf.taps)}, not Airspace, LAANC, Special use and Wind 400 ft`)
      if (!/TFRs/.test(pf.tfr ?? '') || !/other NOTAMs not checked/.test(pf.tfr ?? '')) fail(`${label}: the TFR row reads ${JSON.stringify(pf.tfr)}`)
      if (/TFRs? (are|is) not checked|NOT checked/.test(pf.text)) fail(`${label}: the Drone page still says TFRs are not checked`)
      if (pf.buttons.join('|') !== 'Request in an FAA app ›|Plan a shoot ›') fail(`${label}: the Preflight buttons are ${JSON.stringify(pf.buttons)}`)
      if (!/faa\.gov/.test(pf.laanc ?? '')) fail(`${label}: Request in an FAA app goes to ${JSON.stringify(pf.laanc)}`)
      if (pf.safety !== 'Not official FAA · check LAANC') fail(`${label}: the Drone foot reads ${JSON.stringify(pf.safety)}`)
      if (/\bsafe\b|all clear|clear to fly|\blegal\b/i.test(pf.text)) fail(`${label}: Preflight says safe, clear or legal`)
      noShorthand(`${label}: Preflight`, pf.text)
      await page.screenshot({ path: join(OUT, `drone-${label.replace(/\s/g, '-').toLowerCase()}.png`) })
      /* The Airspace row opens the Airspace tab; back on Preflight, the Wind row opens the Wind tab. */
      const tabOn = () => ev(`document.querySelector('.drpage .tipage__tabs [aria-selected="true"]')?.textContent ?? null`)
      await page.locator('.drpage .tipage__row--tap:has(.tipage__label:text-is("Airspace"))').click({ timeout: 4000 }).catch(() => fail(`${label}: no tappable Airspace row`))
      await wait(1500)
      if ((await tabOn()) !== 'Airspace' || !(await ev(`!!document.querySelector('.drpage [data-drone-page="airspace"]')`))) fail(`${label}: the Airspace row did not open the Airspace tab`)
      await page.locator('.drpage .tipage__tabs [role="tab"]:has-text("Preflight")').click({ timeout: 4000 }).catch(() => fail(`${label}: no Preflight tab to go back to`))
      await wait(800)
      await page.locator('.drpage .tipage__row--tap:has(.tipage__label:text-is("Wind 400 ft"))').click({ timeout: 4000 }).catch(() => fail(`${label}: no tappable Wind row`))
      await wait(1500)
      if ((await tabOn()) !== 'Wind') fail(`${label}: the Wind row did not open the Wind tab`)
    }
    const dr = JSON.parse(await ev(`JSON.stringify((() => { const p = document.querySelector('.drpage'); if (!p) return null; const wind = p.querySelector('[data-drone-page="wind"]'); return { big: p.querySelector('.drp__big')?.textContent ?? null, limit: p.querySelector('.drp__limit')?.textContent ?? null, rows: p.querySelectorAll('[data-drone-page="wind"] [role="rowheader"]').length, segs: p.querySelectorAll('[data-drone-page="wind"] .drp__bar').length + p.querySelectorAll('[data-drone-page="wind"] .drp__today .drp__none').length, tiles: wind === null ? [] : [...wind.querySelectorAll('.drp__rowline .drp__rlabel')].map((e) => e.textContent), cards: p.querySelectorAll('[data-drone-page="wind"] .wtile, [data-drone-page="wind"] .drp__rowline').length, chip: p.querySelector('.drp__chip')?.getAttribute('data-tone') ?? null, chipText: p.querySelector('.drp__chip')?.textContent ?? null, compass: p.querySelector('.drp__compass [data-toward], .drp__compass [data-calm], .drp__compass [data-nodir]') !== null, text: p.innerText } })())`))
    console.log(`  Wind tab: ${JSON.stringify(dr === null ? null : { ...dr, text: undefined })}`)
    if (dr !== null) {
      if (!/^\d+ (kt|mph|km\/h|m\/s)$/.test(dr.big ?? '')) fail(`${label}: the Wind tab's headline reads ${JSON.stringify(dr.big)}`)
      if (!/limit|My gear/.test(dr.limit ?? '')) fail(`${label}: no drone limit line (${JSON.stringify(dr.limit)})`)
      if (dr.rows !== 5) fail(`${label}: ${dr.rows} heights in the By height grid under the wind, not gnd to 400 ft`)
      if (dr.segs < 1) fail(`${label}: no hours at 400 ft on Wind, and no words saying why`)
      /* The compass is never an empty circle: an arrow, "Calm", or a dash. */
      if (!dr.compass) fail(`${label}: the compass has no arrow, no "Calm" and no dash: an empty circle`)
      /* The Now rows are off (src/config/flags.ts DRONE_WIND_ROWS); no cards either. */
      if (dr.tiles.length !== 0 || dr.cards !== 0) fail(`${label}: the Wind page still has rows or cards: ${JSON.stringify(dr.tiles)} / ${dr.cards}`)
      /* One chip, orange only for limit or gust trouble. */
      if (dr.chip !== null && (dr.chip === 'trouble') !== /^(Over|At) your|^Gusts \d+% of your/.test(dr.chipText ?? '')) fail(`${label}: the chip is ${dr.chip} for ${JSON.stringify(dr.chipText)}`)
      if (/\bsafe\b|all clear|clear to fly/i.test(dr.text)) fail(`${label}: the Wind tab says safe or clear`)
      noShorthand(`${label}: the Drone Wind tab`, dr.text)
      await page.locator('.drpage .ppage__back').click()
      await wait(800)
    }
    /*
     * ---------------------------------------------------------- every Back, never the spot search (Batch SIMPLE-3, Section 0.4)
     * The search is a modal of the screen it was opened over (src/lib/spotPick.ts): its ×, Escape and every
     * page's Back return to that screen, and no Back finds the search again. Counted, so a run that could
     * open nothing fails (docs/failure-modes.md B).
     */
    const on = () => ev(`JSON.stringify({ picker: !!document.querySelector('.spick'), home: !!document.querySelector('.home.homep [data-tile]'), map: [...document.querySelectorAll('.pill-venue')].some((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 }) })`).then(JSON.parse)
    let backs = 0
    const expectOn = async (step, want) => {
      await wait(900)
      const o = await on()
      backs += 1
      if (o.picker) fail(`${label}: ${step}: the spot search is on screen`)
      if (want === 'home' && !o.home) fail(`${label}: ${step}: not the home (${JSON.stringify(o)})`)
      if (want === 'map' && (!o.map || o.home)) fail(`${label}: ${step}: not the map (${JSON.stringify(o)})`)
    }
    if ((await goHome(ev, wait)) !== 'home') fail(`${label}: no home for the Back paths`)
    for (const how of ['×', 'Escape']) {
      const opened = await page.locator('.homep__spot').click({ timeout: 4000 }).then(() => true, () => false)
      await wait(900)
      if (!opened || !(await on()).picker) {
        fail(`${label}: the home's spot ⌄ opened no spot search`)
        continue
      }
      if (how === '×') {
        /*
         * Batch SIMPLE-5, Section 5.1 (SIMPLE-4 S1.4: "the X can't be tapped, stuck until app kill").
         * A locator's click scrolls its target into view first, which a finger does not: it passed
         * while the × sat in the picker's own scroller and went off the top with a long list. The
         * list is filled and scrolled to its end, the × is hit at its own place on the glass, and
         * tapped there.
         */
        await page.locator('.spick__search').fill('beach').catch(() => {})
        await wait(1200)
        const SCROLLED = `(() => { const p = document.querySelector('.spick'); if (p) p.scrollTop = p.scrollHeight; const b = document.querySelector('.spick__x'); if (!p || !b) return JSON.stringify({ none: true }); const r = b.getBoundingClientRect(); const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); const f = document.querySelector('.spick__search'); const fr = f ? f.getBoundingClientRect() : null; const fh = fr ? document.elementFromPoint(fr.left + fr.width / 2, fr.top + fr.height / 2) : null; return JSON.stringify({ can: p.scrollHeight - p.clientHeight, scrolled: p.scrollTop, top: Math.round(r.top), onTop: !!h && (h === b || b.contains(h)), boxTop: fr ? Math.round(fr.top) : null, boxOnTop: !!fh && fh === f }) })()`
        let x = JSON.parse(await ev(SCROLLED))
        /*
         * SIMPLE-6, H3: typing puts the answers right under the box and Nearby steps aside, so on
         * a tall screen "beach" no longer fills it. The × is then checked against a scroll on a
         * shorter window (the keyboard's share of a phone), and the window put back.
         */
        const tall = page.viewportSize()
        if (!x.none && x.can <= 0 && tall !== null) {
          await page.setViewportSize({ width: tall.width, height: 480 })
          await wait(600)
          x = { ...JSON.parse(await ev(SCROLLED)), shortWindow: 480 }
        }
        console.log(`  spot search × with the list scrolled: ${JSON.stringify(x)}`)
        await page.screenshot({ path: join(OUT, `picker-scrolled-${label.replace(/\s/g, '-').toLowerCase()}.png`) })
        if (x.none) fail(`${label}: the spot search has no ×`)
        else if (x.can <= 0) fail(`${label}: the spot search's list did not scroll, so its × was not checked against a scroll`)
        else if (!x.onTop) fail(`${label}: with the list scrolled, the spot search's × is not on the glass to tap (its top at ${x.top} px)`)
        /* SIMPLE-8b, 1.11: the search box stays with the ×, pinned under the status bar; only the results scroll under it. */
        if (!x.none && x.can > 0 && (!x.boxOnTop || x.boxTop === null || x.boxTop < 0)) fail(`${label}: with the list scrolled, the spot search's box is not on the glass (its top at ${x.boxTop} px)`)
        const box = await page.locator('.spick__x').boundingBox()
        if (box !== null) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
        if (tall !== null && x.shortWindow !== undefined) await page.setViewportSize(tall)
      } else await page.keyboard.press('Escape')
      await expectOn(`home › spot search › ${how}`, 'home')
    }
    /*
     * Batch SIMPLE-5, B3.2/B5: the home's Map opens the last layer used (POLISH-3 1: the Wind tile
     * above is the Wind page now, so whatever layer was last), and on a layer that is the Weather map,
     * which has no place pill and no Cloud chip. Off on its bar (More › Off) is the plain map, the way
     * a person gets there.
     */
    /*
     * SIMPLE-8d-2, 1 (two maps rule): Off clears the layer in place on the Weather map, never the planner's map.
     * The plain map is then Back (the home) and the home's Map, which opens the plain map after an Off (B3.2).
     */
    const offThenPlain = async () => {
      if (!(await ev(`document.querySelector('[data-wmap-off]') !== null`))) return
      await page.locator('.topbar__back').first().click({ timeout: 4000 }).catch(() => fail(`${label}: the Weather map with Off has no Back`))
      for (let i = 0; i < 20 && !(await ev(`!!document.querySelector('.home')`)); i += 1) await wait(250)
      await page.locator('.home .hbtn--round[aria-label="Open the map"]').click({ timeout: 4000 }).catch(() => fail(`${label}: no map button on the home after Off`))
      await wait(2000)
    }
    const plainMap = async () => {
      if (!(await ev(`(() => { const l = document.querySelector('[data-weather-layer]')?.dataset.weatherLayer; return l === 'wind' || l === 'radar' || l === 'clouds' })()`))) return
      /* SIMPLE-8c: the new Weather map's Off is the last chip of its row (Wind · Rain · Clouds · Off). */
      if (await ev(`!!document.querySelector('.wmap-card')`)) {
        await page.locator('.wmap-chips [data-layer-pick="off"]').first().click({ timeout: 4000 }).catch(() => fail(`${label}: the Weather map's chip row has no Off`))
        await wait(1200)
        await offThenPlain()
        return
      }
      /* SIMPLE-8c decisions, 1: the old bar's Off is its row's last chip, not under More. */
      await page.locator('.ltl__seg [data-layer-pick="off"]').first().click({ timeout: 4000 }).catch(() => fail(`${label}: the Weather map's bar has no Off`))
      await wait(1200)
    }
    for (const tile of ['surf', 'tide', 'wind', 'sky', 'weather']) {
      const t = await page.locator(`.home [data-tile="${tile}"]`).first().click({ timeout: 4000 }).then(() => true, () => false)
      if (!t) {
        fail(`${label}: no ${tile} tile for the Back paths`)
        continue
      }
      await wait(2500)
      /* The page's own Back (a page's arrow; POLISH-3 1: Wind's too, the Wind page): the top one on screen. */
      const tapped = await ev(`(() => { const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest('[inert]') }; const b = [...document.querySelectorAll('.ppage__back, .dpage__back:not(.ppage__map), .topbar__back')].filter(vis).pop(); if (!b) return false; b.click(); return true })()`)
      if (!tapped) fail(`${label}: home › ${tile}: no Back on screen`)
      await expectOn(`home › ${tile} › Back`, 'home')
    }
    await page.locator('.home .hbtn--round[aria-label="Open the map"]').click().catch(() => fail(`${label}: no map button on the home`))
    await wait(2500)
    await plainMap()
    for (const how of ['×', 'Escape']) {
      const p2 = await page.locator('.pill-venue').first().click({ timeout: 4000 }).then(() => true, () => false)
      await wait(900)
      if (!p2 || !(await on()).picker) {
        fail(`${label}: the map's place pill opened no spot search`)
        continue
      }
      if (how === '×') await page.locator('.spick__x').click({ timeout: 4000 }).catch(() => {})
      else await page.keyboard.press('Escape')
      await expectOn(`map › spot search › ${how}`, 'map')
    }
    if ((await goHome(ev, wait)) !== 'home') fail(`${label}: the map's Back did not bring the home`)
    await expectOn('map › Back', 'home')
    if (backs < 10) fail(`${label}: only ${backs} Back paths were walked`)
    console.log(`  Back paths: ${backs} walked, the spot search on none`)
    /* The map: its Cloud chip opens the Sky page; no Sky sheet with tabs. */
    await page.locator('.home .hbtn--round[aria-label="Open the map"]').click().catch(() => fail(`${label}: no map button on the home`))
    await wait(2500)
    await plainMap()
    const chip = await page.locator('.chip2[data-chip="cloud"]').first().click({ timeout: 4000 }).then(() => true, () => false)
    if (!chip) fail(`${label}: no Cloud chip on the map`)
    await wait(3000)
    if (!(await ev(`!!document.querySelector('.spage')`))) fail(`${label}: the map's Cloud chip opened no Sky page`)
    if (await ev(`!!document.querySelector('.skyc__tabs')`)) fail(`${label}: the Sky sheet's tabs are still on the map`)
    await ctx.close()
    watchdog.note(label)
  }

  /*
   * ------------------------------------------------ Settings' exits, and Fish
   *
   * Batch SIMPLE-5, addendum 6 (field, 6 Dec, a first open on scoutngo.com):
   *
   * G2  Settings › Kit › Done landed on the planner ("Drag the pin to the
   *     exact spot · Next"). Every way out of Settings, opened from the home
   *     and from the map: its Back, the phone's Back, Camera + lenses › Done,
   *     Drone › Done, More › Back, Debug › Back, About › Back (and the phone's
   *     Back on About), What leaves my phone's and Data & credits' close,
   *     from the home's ☰ and from the /settings address (the map's top bar
   *     has no ☰). Each lands where Settings was opened from (the home; from
   *     the address, the home or the map under it; a sub-page or a drawer
   *     lands on Settings, and Settings' Back then on the origin), with no
   *     planner on screen: no Setup wizard, no shoot card, no "Drag the pin".
   *     Identified positively (docs/failure-modes.md C): the home is .home
   *     with its tiles; the map is the shell's plan with no home, no page and
   *     its canvas over 60% of the screen. Then Menu › Saved spots (the other
   *     drawer, a planner door until 6 Dec) and Menu › About, from the home.
   *
   * G3  Fish still showed in "What do you do outside?" and Settings › What I
   *     do. This phone picked Fish before it was turned off (persona fish
   *     stored): the home, the persona picker, the menu, Settings and More,
   *     Layers and its More, the Weather map's bar and its More, and the
   *     Weather, Sky, Drone, Surf and Tide pages must have no visible word
   *     "Fish" (the U.S. Fish and Wildlife Service, an agency's name on the
   *     airspace card, excepted). The home's pill must read "Pick yours".
   *
   * WebKit as an iPhone 13 in a tab. Counted: too few exits or screens looked
   * at is a failure to look.
   */
  {
    const label = 'Settings exits and Fish'
    console.log(`\n### ${label} (WebKit, iPhone 13 tab)`)
    browsers.webkit ??= await webkit.launch()
    /* SCOUTNGO_PAGES_SETTINGS_LOOK=390x664:47:34 (width x height : safe top : safe bottom) draws this block at another size, for the contact sheets (g2-sheet-*.png). */
    const [lw, lh, lt, lb] = (process.env.SCOUTNGO_PAGES_SETTINGS_LOOK ?? '390x844:0:0').split(/[x:]/).map(Number)
    const ctx = await browsers.webkit.newContext({ ...devices['iPhone 13'], viewport: { width: lw, height: lh } })
    await ctx.addInitScript(([top, bottom]) => {
      const add = () => {
        const st = document.createElement('style')
        st.textContent = `:root{--safe-top:${top}px!important;--safe-bottom:${bottom}px!important}`
        document.head.appendChild(st)
      }
      if (document.head) add()
      else document.addEventListener('DOMContentLoaded', add)
    }, [lt || 0, lb || 0])
    await ctx.addInitScript((at) => {
      try {
        if (sessionStorage.getItem('audit.g2') === null) {
          sessionStorage.setItem('audit.g2', '1')
          localStorage.setItem('scoutngo.landing.v1', 'true')
          localStorage.setItem('scoutngo.nearMe.v1', 'off')
          /* Picked before Fish was turned off. */
          localStorage.setItem('scoutngo.persona.v1', 'fish')
          localStorage.setItem('scoutngo.lastSetup.v1', JSON.stringify({ at, name: { key: 'x', name: 'Virginia Beach Fishing Pier' }, shootKind: 'sunset', platform: 'both', reachMeters: 2000 }))
        }
      } catch {
        /* about:blank */
      }
      /* A person, not a driver: the home opens on a bare front door (src/lib/briefingOpen.ts). */
      Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })
    }, PIER)
    const page = await ctx.newPage()
    await page.clock.install({ time: new Date('2026-12-06T14:17:00Z') })
    await page.clock.resume()
    const wait = (ms) => page.waitForTimeout(ms)
    const ev = (x) => page.evaluate(x)
    const shotOf = (name) => page.screenshot({ path: join(OUT, `g2-${name.replace(/\W+/g, '-').slice(0, 60)}.png`) }).catch(() => {})
    let couldNot = 0
    const tap = async (locator, what) => {
      try {
        await locator.first().click({ timeout: 6000 })
        return true
      } catch {
        fail(`${label}: could not tap ${what}`)
        couldNot += 1
        await shotOf(`could-not-${what}`)
        return false
      }
    }
    const SCREEN = `JSON.stringify((() => {
      const vis = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && !e.closest('[hidden]') && getComputedStyle(e).visibility !== 'hidden' }
      const area = (e) => { const r = e.getBoundingClientRect(); return (Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0))) / (innerWidth * innerHeight) }
      const canvases = [...document.querySelectorAll('canvas.maplibregl-canvas')].filter(vis)
      return {
        path: location.pathname,
        home: vis(document.querySelector('.home')) && !!document.querySelector('.home [data-tile]'),
        settings: vis(document.querySelector('.page.setpage')),
        settingsTitle: document.querySelector('.page.setpage .page__title')?.textContent ?? null,
        page: [...document.querySelectorAll('.page')].filter(vis).map((p) => p.getAttribute('aria-label')),
        /* PLAN A SHOOT v2, 8 (plan2-78): Kit is the Kit sheet over the screen (.kitsheet--over); Saved is still the drawer. */
        drawer: vis(document.querySelector('.drawer')) || vis(document.querySelector('.kitsheet--over .kitsheet__panel')),
        shell: document.querySelector('.shell')?.className.match(/shell--([a-z]+)/)?.[1] ?? null,
        mapShare: Math.round(canvases.reduce((a, c) => Math.max(a, area(c)), 0) * 100) / 100,
        setup: vis(document.querySelector('.mode-setup')),
        shootCard: vis(document.querySelector('.shootc')),
        dragPin: /Drag the pin/.test(document.body.innerText),
      }
    })())`
    const screen = async () => JSON.parse(await ev(SCREEN))
    const settle = async (want) => {
      let s = await screen()
      for (let i = 0; i < 20 && !want(s); i += 1) {
        await wait(250)
        s = await screen()
      }
      return s
    }
    const isMap = (s) => s.shell === 'plan' && !s.home && s.page.length === 0 && !s.drawer && s.mapShare > 0.6
    const isSettings = (s) => s.settings && s.settingsTitle === 'Settings' && !s.drawer
    const noPlanner = (step, s) => {
      if (s.setup || s.shootCard || s.dragPin) {
        fail(`${label}: ${step}: the planner is on screen (${JSON.stringify(s)})`)
        return false
      }
      return true
    }

    /* Fish: what a person can read on the screen on top, and what a screen reader says there. */
    let fishLooked = 0
    let noMore = false
    const noFish = async (where) => {
      await wait(600)
      const found = JSON.parse(await ev(`JSON.stringify((() => {
        const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden]') }
        const said = [...document.querySelectorAll('[aria-label]')].filter(vis).map((e) => e.getAttribute('aria-label'))
        const text = document.body.innerText + '\\n' + said.join('\\n')
        const hits = text.split('\\n').filter((l) => /\\bfish\\b/i.test(l.replace(/Fish and Wildlife/g, '')))
        return { chars: document.body.innerText.length, hits }
      })())`))
      fishLooked += 1
      console.log(`  Fish on ${where}: ${found.hits.length === 0 ? 'none' : JSON.stringify(found.hits)} (${found.chars} characters read)`)
      if (found.chars < 40) fail(`${label}: ${where}: only ${found.chars} characters on screen, nothing to read for Fish`)
      for (const h of found.hits) fail(`${label}: ${where} shows "${h.trim().slice(0, 80)}"`)
      if (found.hits.length > 0) await shotOf(`fish-${where}`)
    }

    const front = async () => {
      await page.goto(`${APP_ORIGIN}/`)
      for (let i = 0; i < 50; i += 1) {
        if (await ev(`!!document.querySelector('.home button[aria-label="Menu"]')`)) break
        await wait(400)
      }
      await wait(800)
    }
    const openSettings = async (from) => {
      if (from === '/settings address') {
        /* A link to /settings (src/lib/menu.ts): the app takes the address and opens Settings itself. */
        await page.goto(`${APP_ORIGIN}/settings`)
        await wait(2500)
      } else {
        await front()
        if (!(await tap(page.locator('button[aria-label="Menu"]:visible'), 'the Menu button'))) return false
        await wait(500)
        if (!(await tap(page.locator('.mrow[data-menu="settings"]'), 'Menu › Settings'))) return false
      }
      const s = await settle(isSettings)
      if (!isSettings(s)) {
        fail(`${label}: from the ${from}, Menu › Settings opened no Settings (${JSON.stringify(s)})`)
        couldNot += 1
        return false
      }
      return true
    }
    const settingsBack = () => tap(page.locator('.page.setpage .page__back:visible'), "Settings' Back")
    const row = (name) => page.locator('.page.setpage .set2__row--tap', { hasText: name })
    /* Each exit: what it does, and whether it leaves Settings up (then Settings' Back is the way out). */
    const EXITS = [
      ["Settings' Back", false, () => settingsBack()],
      ['the phone Back', false, async () => (await page.goBack().catch(() => null), true)],
      ['Camera + lenses › Done', true, async () => (await shotOf('sheet-settings'), await tap(row('Camera + lenses'), 'Settings › Camera + lenses')) && (await settle((s) => s.drawer), await shotOf('sheet-kit-over-settings'), true) && tap(page.locator('.drawer__close:visible, .kitsheet--over .kitsheet__done:visible').first(), "the Kit sheet's Done")],
      ['Drone › Done', true, async () => (await tap(page.locator('.setpage section[aria-label="My gear"] .set2__row--tap', { hasText: /Drone/i }), 'Settings › My gear › Drone')) && (await settle((s) => s.drawer)) && tap(page.locator('.drawer__close:visible, .kitsheet--over .kitsheet__done:visible').first(), "the Kit sheet's Done")],
      ['More › Back', true, async () => (await tap(row('More'), 'Settings › More')) && (await wait(600), tap(page.locator('.page.setpage .page__back:visible'), "More's Back"))],
      ['Debug › Back', true, async () => (await tap(row('Debug'), 'Settings › Debug')) && (await wait(600), tap(page.locator('.page.setpage .page__back:visible'), "Debug's Back"))],
      ['About › Back', true, async () => (await tap(row('About'), 'Settings › About')) && (await wait(800), tap(page.locator('.page.aboutpage .page__back:visible'), "About's Back"))],
      ['About › the phone Back', true, async () => (await tap(row('About'), 'Settings › About')) && (await wait(800), await page.goBack().catch(() => null), true)],
      ['What leaves my phone › Close', true, async () => (await tap(row('What leaves my phone'), 'Settings › What leaves my phone')) && (await wait(800), tap(page.locator('.page.privacy .page__close:visible, .page.privacy .page__back:visible'), 'Privacy’s close'))],
      ['Data & credits › Close', true, async () => (await tap(row('Data & credits'), 'Settings › Data & credits')) && (await wait(800), tap(page.locator('.page.credits .page__close:visible, .page.credits .page__back:visible'), 'Credits’ close'))],
    ]
    let exits = 0
    for (const from of ['home', '/settings address']) {
      const atOrigin = (s) => (from === 'home' ? s.home : s.home || isMap(s))
      for (const [exit, stays, go] of EXITS) {
        const step = `from the ${from}: Settings › ${exit}`
        if (!(await openSettings(from))) continue
        if (!(await go())) continue
        if (stays) {
          const s = await settle(isSettings)
          console.log(`  ${step}: ${JSON.stringify(s)}`)
          if (!noPlanner(step, s)) continue
          if (!isSettings(s) || s.path !== '/settings') {
            await shotOf(step)
            fail(`${label}: ${step}: not back on Settings (${JSON.stringify(s)})`)
            continue
          }
          if (!(await settingsBack())) continue
        }
        const s = await settle(atOrigin)
        exits += 1
        console.log(`  ${step}${stays ? ', then Back' : ''}: ${JSON.stringify(s)}`)
        if (!noPlanner(step, s)) {
          await shotOf(step)
          continue
        }
        if (!atOrigin(s) || s.settings) {
          await shotOf(step)
          fail(`${label}: ${step}: not on the ${from} it was opened from (${JSON.stringify(s)})`)
        }
      }
    }
    console.log(`  Settings exits: ${exits} walked`)

    /* Menu › Saved spots from the home: the drawer over the home, Done the home again. Menu › About: its Back is the home. */
    await front()
    if ((await tap(page.locator('button[aria-label="Menu"]:visible'), 'the Menu button')) && (await wait(500), await tap(page.locator('.mrow[data-menu="saved"]'), 'Menu › Saved spots'))) {
      const open = await settle((s) => s.drawer)
      if (!open.drawer) fail(`${label}: Menu › Saved spots opened no drawer (${JSON.stringify(open)})`)
      noPlanner('Menu › Saved spots', open)
      if (await tap(page.locator('.drawer__close:visible'), "the Saved drawer's Done")) {
        const s = await settle((x) => x.home)
        exits += 1
        console.log(`  home › Menu › Saved spots › Done: ${JSON.stringify(s)}`)
        if (noPlanner('home › Menu › Saved spots › Done', s) && !s.home) fail(`${label}: home › Menu › Saved spots › Done: not the home (${JSON.stringify(s)})`)
      }
    }
    await front()
    if ((await tap(page.locator('button[aria-label="Menu"]:visible'), 'the Menu button')) && (await wait(500), await tap(page.locator('.mrow[data-menu="about"]'), 'Menu › About'))) {
      await wait(1000)
      if (await tap(page.locator('.page.aboutpage .page__back:visible'), "About's Back")) {
        const s = await settle((x) => x.home)
        exits += 1
        console.log(`  home › Menu › About › Back: ${JSON.stringify(s)}`)
        if (noPlanner('home › Menu › About › Back', s) && !s.home) fail(`${label}: home › Menu › About › Back: not the home (${JSON.stringify(s)})`)
      }
    }
    if (exits < EXITS.length * 2 + 2) fail(`${label}: only ${exits} of ${EXITS.length * 2 + 2} exits were walked`)

    /* ---- G3: no Fish, on a phone that picked Fish. */
    await front()
    const pill = await ev(`document.querySelector('.home [data-persona-pill]')?.textContent?.trim() ?? null`)
    console.log(`  the home's pill, Fish picked before: ${JSON.stringify(pill)}`)
    await shotOf('sheet-home-fish-picked-before')
    if (pill !== 'Pick yours') fail(`${label}: a phone that picked Fish shows the pill ${JSON.stringify(pill)}, not "Pick yours"`)
    await noFish('the home')
    if (await tap(page.locator('.home [data-persona-pill]'), "the home's persona pill")) {
      await wait(800)
      const opts = await ev(`[...document.querySelectorAll('.actpick--persona [data-persona]')].map((b) => b.getAttribute('data-persona')).join(',')`)
      console.log(`  "What do you do outside?": ${opts}`)
      if (opts !== 'surf,shoot,drone,weather') fail(`${label}: "What do you do outside?" offers ${JSON.stringify(opts)}, not the four without Fish`)
      await noFish('"What do you do outside?"')
      await shotOf('sheet-what-do-you-do')
      /* Batch SIMPLE-6, H4: no "Not now" any more; a phone with nothing picked leaves by "Show me everything" (every tile, as it showed). */
      await tap(page.locator('.actpick__all'), 'Show me everything')
      await wait(600)
    }
    if (await tap(page.locator('button[aria-label="Menu"]:visible'), 'the Menu button')) {
      await noFish('the menu')
      if (await tap(page.locator('.mrow[data-menu="settings"]'), 'Menu › Settings')) {
        await settle(isSettings)
        await noFish('Settings')
        /* Batch SIMPLE-6, H4.6 and H1.3: the picker's four toggles, then Show on home's five tiles: no Fish in either. */
        const what = await ev(`JSON.stringify({ picks: [...document.querySelectorAll('.setpage section[aria-label="What I do"] [data-feature^="pick-"]')].map((b) => b.dataset.feature.slice(5)).join(' '), tiles: [...document.querySelectorAll('.setpage section[aria-label="What I do"] [data-feature^="home-"]')].map((b) => b.dataset.feature.slice(5)).join(' ') })`)
        console.log(`  Settings › What I do: ${what}`)
        if (what !== JSON.stringify({ picks: 'surf shoot drone weather', tiles: 'sky drone wind tide surf' })) fail(`${label}: Settings › What I do is ${what}, not the four picks and five tiles without Fish`)
        if (await tap(row('More'), 'Settings › More')) {
          await noFish('Settings › More')
          await tap(page.locator('.page.setpage .page__back:visible'), "More's Back")
        }
        await settingsBack()
      }
    }
    /* POLISH-3 1: the Wind tile is the Wind page, read with the others. */
    for (const tile of ['weather', 'sky', 'drone', 'surf', 'tide', 'wind']) {
      await front()
      await wait(TILE_HOLD_MS)
      if (!(await tap(page.locator(`.home [data-tile="${tile}"]`), `the home's ${tile} tile`))) continue
      await wait(3000)
      await noFish(`the ${tile} page`)
    }
    /* The Weather map on Wind, its bar and the bar's More: POLISH-3 1, the home's Map with Wind the last layer used (the Wind tile is the Wind page). */
    await ev(`localStorage.setItem('scoutngo.weatherMapLayer.v1', 'wind')`)
    await front()
    await wait(TILE_HOLD_MS)
    if (await tap(page.locator('.home .hbtn--round[aria-label="Open the map"]'), "the home's Map, Wind kept")) {
      await wait(3000)
      await noFish("the Weather map's bar")
      if (await ev(`!!document.querySelector('.wmap-card')`)) {
        /* SIMPLE-8c: no More on the new Weather map (its card and chip row are read above); Off is the chip row's last. One screen fewer to read. */
        noMore = true
        await tap(page.locator('.wmap-chips [data-layer-pick="off"]'), "the chip row's Off")
        await wait(1200)
        /* SIMPLE-8d-2, 1: Off clears in place on the Weather map; the plain map (its Layers) is Back, then the home's Map. */
        if (await tap(page.locator('.topbar__back'), "the Weather map's Back after Off")) {
          for (let i = 0; i < 20 && !(await ev(`!!document.querySelector('.home')`)); i += 1) await wait(250)
          if (await tap(page.locator('.home .hbtn--round[aria-label="Open the map"]'), "the home's Map after Off")) await wait(2000)
        }
      } else if (await tap(page.locator('.ltl__more'), "the bar's More")) {
        await noFish("the Weather map bar's More")
        await page.keyboard.press('Escape')
        await wait(400)
        if ((await page.locator('[data-layer-pick="off"]:visible').count()) > 0) await page.locator('[data-layer-pick="off"]:visible').first().click()
        else if (await tap(page.locator('.ltl__more'), "the bar's More")) await tap(page.locator('[data-layer-pick="off"]'), 'Off')
        await wait(1200)
      }
    }
    /* The map's Layers, and its More. */
    if (await tap(page.locator('button[aria-label="Features"]:visible'), 'the Layers button')) {
      await wait(900)
      await noFish('Layers')
      if (await tap(page.locator('.sheet .feat3__row--more'), 'Layers › More')) {
        await wait(700)
        await noFish('Layers › More')
      }
    }
    /*
     * Batch SIMPLE-6, H4.6, H1.1 and H1.3: Settings › What I do edits the home at
     * once (Settings' Back, no reload), and what it keeps survives a reload. Just
     * weather on: the picks go; Drone, then Shoot, then Tide in Show on home:
     * Drone · Wind · Sky · Tide; Shoot moved up (↑): Sky · Drone · Wind · Tide.
     * Then Just weather again: the home is the Weather page, one scroll, no tile,
     * ☰ still there. Every screen read for ads or upsells (H1.4).
     */
    const UPSELL = /\b(?:upgrade|unlock|premium)|\bads?\b/i
    const noUpsell = async (where) => {
      const text = (await ev(`document.body.innerText`)).replace(/\bno ads\b/gi, '')
      const m = text.match(UPSELL)
      if (m !== null) fail(`${label}: ${where} says ${JSON.stringify(text.slice(Math.max(0, m.index - 30), m.index + 30))} (H1.4: no ads or upsells)`)
    }
    const homeNow = async () => JSON.parse(await ev(`JSON.stringify({ tiles: [...document.querySelectorAll('.home [data-tile]')].map((t) => t.dataset.tile).join(' '), weather: !!document.querySelector('.home [data-home-weather]'), menu: !!document.querySelector('.home button[aria-label="Menu"]'), pill: document.querySelector('.home [data-persona-pill]')?.textContent ?? null })`))
    const whatTap = async (feature, what) => {
      await tap(page.locator(`.setpage [data-feature="${feature}"]`), what)
      await wait(300)
    }
    let picksWalked = 0
    if (await openSettings('home')) {
      await whatTap('pick-weather', 'Just weather')
      if ((await ev(`document.querySelector('.setpage [data-feature="pick-weather"]')?.getAttribute('aria-checked')`)) !== 'true') await whatTap('pick-weather', 'Just weather')
      await whatTap('pick-drone', 'Drone')
      /* SIMPLE-8b 1.3: Shoot brings the Tide tile itself now; no Show on home › Tide tap (it would turn it off). */
      await whatTap('pick-shoot', 'Shoot')
      await shotOf('sheet-settings-what-i-do')
      await noUpsell('Settings')
      if (await settingsBack()) {
        await wait(1200)
        const h = await homeNow()
        console.log(`  Settings › Drone, Shoot, Tide › Back: ${JSON.stringify(h)}`)
        if (h.tiles !== 'weather drone wind sky tide') fail(`${label}: after Settings, the home's tiles are "${h.tiles}", not Weather · Drone · Wind · Sky · Tide`)
        /* SIMPLE-8, 3.1 + 4.13: no "Drone first" pill (src/config/flags.ts HOME_PERSONA_PILL). */
        if (h.pill !== null) fail(`${label}: after Settings, the header still has the pill ${JSON.stringify(h.pill)}`)
        await shotOf('sheet-home-drone-weather')
        await noUpsell('the Drone home')
        picksWalked += 1
      }
    }
    if (await openSettings('home')) {
      await tap(page.locator('.setpage [data-pick-up="shoot"]'), 'Move Shoot up')
      await wait(300)
      if (await settingsBack()) {
        await wait(1200)
        const h = await homeNow()
        console.log(`  Shoot moved up › Back: ${JSON.stringify(h)}`)
        if (h.tiles !== 'weather sky tide drone wind') fail(`${label}: Shoot moved up: the tiles are "${h.tiles}", not Weather · Sky · Tide · Drone · Wind`)
        picksWalked += 1
      }
    }
    await front()
    {
      const h = await homeNow()
      console.log(`  after a reload: ${JSON.stringify(h)}`)
      if (h.tiles !== 'weather sky tide drone wind') fail(`${label}: the picks did not survive a reload ("${h.tiles}")`)
      if (await ev(`!!document.querySelector('.actpick--sheet')`)) fail(`${label}: "What do you do outside?" came back by itself after it was answered`)
      picksWalked += 1
    }
    if (await openSettings('home')) {
      await whatTap('pick-weather', 'Just weather')
      if (await settingsBack()) {
        await wait(2500)
        const h = await homeNow()
        const scroll = JSON.parse(await ev(`JSON.stringify((() => { const b = document.querySelector('.home [data-home-weather]'); return b === null ? null : { scrolls: b.scrollHeight > b.clientHeight + 20, hours: b.querySelectorAll('.wpage__hours--48 .hstrip__step').length, wtiles: [...b.querySelectorAll('.wtile')].map((t) => t.className.match(/wtile--([a-z]+)/)?.[1]).join(' ') } })())`))
        console.log(`  Just weather › Back: ${JSON.stringify(h)} ${JSON.stringify(scroll)}`)
        if (!h.weather || h.tiles !== '') fail(`${label}: Just weather: the home is not only the weather scroll (${JSON.stringify(h)})`)
        if (!h.menu) fail(`${label}: Just weather: no ☰ on the home`)
        /* SIMPLE-7 W1: the Sky Glass page's eight tiles (src/core/weatherGlass.ts GLASS_TILES); the old six behind WEATHER_GLASS. */
        /* SIMPLE-8, 3.1 + 4.3: the glass tiles with Pressure; Rain and Precipitation only once their hours are known. */
        if (scroll === null || scroll.hours !== 48 || (!/^wind feels sunset (rain )?(precip )?uv humidity pressure visibility moon$/.test(scroll.wtiles) && scroll.wtiles !== 'wind rain uv humidity pressure cloud')) fail(`${label}: Just weather: the scroll is ${JSON.stringify(scroll)}`)
        await shotOf('sheet-home-just-weather')
        await noUpsell('the Just weather home')
        picksWalked += 1
      }
    }
    console.log(`  What I do: ${picksWalked} of 4 steps walked`)
    if (picksWalked < 4) fail(`${label}: only ${picksWalked} of 4 What I do steps were walked`)
    console.log(`  Fish: ${fishLooked} screens read`)
    /* SIMPLE-8c: the new Weather map has no bar's More to read (14 screens then). POLISH-3 1: the Wind page is one more. */
    if (fishLooked < (noMore ? 14 : 15)) fail(`${label}: only ${fishLooked} screens were read for Fish (want ${noMore ? 14 : 15})`)
    if (couldNot > 0) console.log(`  ${couldNot} taps could not be made`)
    looked += 1
    await ctx.close()
    watchdog.note(label)
  }

  /*
   * Addendum 5, F5: THE FOG LINE'S DOOR. 6 Dec 2026 a tap on the fog banner
   * went through two weather pages. Here the forecast's visibility is 500 m
   * every hour, the wind eased and no rain (scripts/audit-home-fit.mjs's
   * advisory + fog look): fog possible, on the model alone. A tap on the
   * strip's fog line (or the alert sheet's fog row, when an alert shares the
   * strip) opens the ONE Weather page scrolled to its chart, the fog window
   * shaded and named "Fog possible", never "Fog now".
   */
  const { answer } = await import('./gate/fixtures.mjs')
  const { unwrapForecast } = await import('./openMeteoFake.mjs')
  for (const [label, engine, viewport, insets] of [LOOKS[1], LOOKS[2]]) {
    const name = `${label}, fog line`
    console.log(`\n### ${name}`)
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
    /* Batch SIMPLE-7, S2.1: the app asks through its forecast cache (/api/forecast?om=api.open-meteo.com/v1/forecast&...). */
    await ctx.route(/(^https:\/\/api\.open-meteo\.com\/v1\/forecast\?|\/api\/forecast\?om=api\.open-meteo\.com\/v1\/forecast&).*minutely_15=/, async (r) => {
      const a = await answer(unwrapForecast(r.request().url()))
      const body = JSON.parse(Buffer.from(a.body).toString('utf8'))
      const h = body.hourly ?? {}
      if (Array.isArray(h.visibility)) h.visibility = h.visibility.map(() => 500)
      if (Array.isArray(h.wind_speed_10m)) h.wind_speed_10m = h.wind_speed_10m.map((x) => Math.min(x ?? 0, 3))
      if (Array.isArray(h.precipitation)) h.precipitation = h.precipitation.map(() => 0)
      await r.fulfill({ status: a.status, contentType: 'application/json', body: JSON.stringify(body) })
    })
    const page = await ctx.newPage()
    await page.clock.install({ time: new Date('2026-11-02T15:30:00Z') })
    await page.clock.resume()
    const wait = (ms) => page.waitForTimeout(ms)
    const ev = (x) => page.evaluate(x)
    await page.goto(url)
    await wait(3500)
    await page.getByRole('button', { name: /^open$/i }).click({ timeout: 4000 }).catch(() => {})
    await goToStage(ev, wait, 'plan')
    await wait(2500)
    await goHome(ev, wait)
    let fogLine = null
    for (let t0 = Date.now(); Date.now() - t0 < 25_000 && fogLine === null; ) {
      fogLine = await ev(`document.querySelector('.home [data-alert-strip] .homep__stripline[data-kind="fog"]')?.textContent ?? null`)
      if (fogLine === null) await wait(250)
    }
    if (fogLine === null) {
      fail(`${name}: no fog line on the home's strip with the visibility at 500 m, so its door could not be walked`)
      await ctx.close()
      continue
    }
    console.log(`  strip: ${fogLine}`)
    await page.locator('.home [data-alert-strip]').click({ timeout: 4000 })
    await wait(700)
    if (await ev(`!!document.querySelector('[data-alert-sheet]')`)) {
      await page.locator('[data-alert-sheet] .halerts__fog').click({ timeout: 4000 }).catch(() => fail(`${name}: the alert sheet has no fog row to tap`))
    }
    await wait(5000)
    const f = JSON.parse(await ev(`JSON.stringify((() => {
      const pg = document.querySelector('.wpage')
      if (pg === null) return null
      const chart = pg.querySelector('[data-wdchart]')
      const body = pg.querySelector('.ppage__body')
      const r = chart?.getBoundingClientRect()
      const b = body.getBoundingClientRect()
      return { pages: document.querySelectorAll('.wpage').length, more: pg.querySelectorAll('.tipage__more').length, focus: chart?.dataset.focus ?? null, bands: [...pg.querySelectorAll('[data-fog-band]')].map((e) => e.dataset.fogBand), names: [...pg.querySelectorAll('.wdchart__fogword')].map((e) => e.textContent), chartTop: r === undefined ? null : Math.round(r.top - b.top), scrolled: Math.round(body.scrollTop), max: body.scrollHeight - body.clientHeight, canScroll: body.scrollHeight > body.clientHeight + 1, text: pg.innerText }
    })())`))
    console.log(`  fog door: ${JSON.stringify({ ...f, text: undefined })}`)
    if (f === null) fail(`${name}: the fog line opened no Weather page`)
    else {
      looked += 1
      if (f.pages !== 1 || f.more !== 0) fail(`${name}: the fog line did not land on the ONE Weather page (${f.pages} pages, ${f.more} "More details")`)
      if (f.focus !== 'fog') fail(`${name}: the page did not open on the fog window (focus ${JSON.stringify(f.focus)})`)
      if (f.bands.length === 0) fail(`${name}: no fog window shaded on the chart`)
      if (!f.names.includes('Fog possible')) fail(`${name}: the fog window is not named "Fog possible" (${JSON.stringify(f.names)})`)
      if (/Fog now|Fog on the beach/.test(f.text)) fail(`${name}: the page says fog now on the model alone`)
      /* Scrolled to it: the chart at the top of the page's scroll (within 24 px) when the page scrolls that far. */
      if (f.chartTop === null || f.chartTop < -2 || (f.canScroll && f.scrolled === 0 && f.chartTop > 24)) fail(`${name}: the page is not scrolled to the chart (chart ${f.chartTop} px from the body's top, scrolled ${f.scrolled})`)
      if (f.chartTop !== null && f.chartTop > 24 && f.scrolled < f.max - 1) fail(`${name}: the chart sits ${f.chartTop} px down after the scroll (scrolled ${f.scrolled} of ${f.max})`)
    }
    await page.screenshot({ path: join(OUT, `weather-fog-${label.replace(/\s/g, '-').toLowerCase()}.png`) })
    await ctx.close()
    watchdog.note(name)
  }
} finally {
  for (const b of Object.values(browsers)) await b.close()
}
watchdog.stop()
if (looked === 0) {
  console.log('=== PAGES AUDIT ABORTED: nothing was looked at ===')
  process.exit(2)
}
console.log(`  shorthand: ${shorthandRead} page texts read for g6, BKN120, avg, Tmrw`)
if (shorthandRead === 0) fail('no page text was read for shorthand (SIMPLE-8, 3.4)')
console.log(`  screenshots: ${OUT}`)
console.log(`\n=== PAGES PROBLEMS: ${problems} ===`)
process.exit(problems === 0 ? 0 : 1)
