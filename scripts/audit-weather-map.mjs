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
 * in: the Map button with a layer kept from before (POLISH-3 1: the Weather and
 * Sky tiles' "map ›" are gone, and the Wind tile is the Wind page). For each it asserts the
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
 * And a morning (9:18 AM, 6 Dec: Wind opened at "Sun 5 AM"): the Map button
 * on Wind opens the bar on this minute and it stays there.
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
 *
 * SIMPLE-8c (11 Dec; boards docs/mockups/map3r.png, map3w.png, map3x.png):
 * the map is the screen. What was the chip under the search and the radar
 * legend in the sheet is now ONE card at the bottom: the big time and ONE tag
 * (green RADAR · LIVE / STATION · LIVE / SATELLITE · LIVE for real data, blue
 * FORECAST for the model's), Live · 24 h · 3 days, one slider, the scale; the
 * chip row Wind · Rain · Clouds beside ‹ back; the answer bubble on the
 * marker. Where the batch changed what is right the checks read the new card
 * (the tag in the chip's place, the scale in the legend's), and, on the Wind
 * tile's way in, every layer × every range: the card under 15% of the
 * screen's height and on the glass, its ticks not cut, nothing over the
 * bubble; the time kept across a layer switch; Play moving within the range
 * and stopping at its end; Rain RADAR on Live and FORECAST on 24 h and 3
 * days, never both.
 */
import { mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { decodePng, encodePng } from '../src/lib/png.ts'
import { nexradTileShares } from '../src/core/nexradCoverage.ts'
import { chromium, devices, webkit } from './gate/playwright.mjs'
import { ensureApp, findChrome, guardAudit, startWatchdog, APP_ORIGIN } from './preflight.mjs'
import { MAP_CONTROLS } from '../src/core/mapLabels.ts'
import { snapToFrame } from '../src/lib/goesLayer.ts'
import { GOES_FRAME_STEP_MINUTES } from '../src/core/goes.ts'
import { formatShortClock } from '../src/core/timezone.ts'
import { FIXTURE_NOW, fixtureClock } from './gate/fixtures.mjs'
import { STREET_ZOOM, viewSpanKm, LAST_LAYER_KEY } from '../src/core/weatherMapRoute.ts'

guardAudit('weather map')
const watchdog = startWatchdog('weather map', 900_000)
const OUT = process.argv[2] ?? join(process.env.SCOUTNGO_OUT ?? tmpdir(), 'weather-map')
mkdirSync(OUT, { recursive: true })
await ensureApp()

const SPOT_TZ = 'America/New_York'
const SPOT = { at: { lat: 36.8435575, lon: -75.9713104 }, name: { key: 'x', name: 'Virginia Beach Fishing Pier' }, shootKind: 'sunset', platform: 'both', reachMeters: 2000 }
const LOOKS = [
  ['tab 390x844', 'webkit', { width: 390, height: 844 }, { top: 0, bottom: 0 }],
  ['standalone 390x844', 'webkit', { width: 390, height: 844 }, { top: 47, bottom: 34 }],
  ['tab 390x664', 'webkit', { width: 390, height: 664 }, { top: 0, bottom: 0 }],
  ['android 412x915', 'chromium', { width: 412, height: 915 }, { top: 0, bottom: 0 }],
]
/*
 * The ways in: what to tap on the home, and the layer it promises. POLISH-3 1: the Weather tile's and the
 * Sky tile's "map ›" are gone (the big Map button is the home's way to the map), so Clouds is looked at
 * through the Map button with Clouds kept, as Radar already was. POLISH-3 1: the Wind tile opens the Wind
 * page now, so Wind is looked at through the Map button with Wind kept (the first entry, which also walks
 * the layer switches, the new card and the morning).
 */
const WIND_ENTRY = 'map button, wind kept'
const ENTRIES = [
  [WIND_ENTRY, '.hdock__map', 'wind', 'wind'],
  ['map button, clouds kept', '.hdock__map', 'clouds', 'clouds'],
  ['map button, radar kept', '.hdock__map', 'radar', 'radar'],
]
const CHIP = { wind: /^Wind at (ground level|400 ft)$/, radar: /^Rain radar( · \d{1,2}:\d{2}\s?[AP]M)?$/, clouds: /^Clouds( · \d{1,2}:\d{2}\s?[AP]M)?$/ }
/* SIMPLE-8c: the card's one tag, by layer. */
/* SIMPLE-8d-2, 2: days 4-7 of 7 days are "LESS SURE". */
const TAG = { wind: /^(STATION · LIVE|FORECAST|LESS SURE)$/, radar: /^(RADAR · LIVE|FORECAST|LESS SURE)$/, clouds: /^((SATELLITE|GOES-EAST|GLOBAL SATELLITE · INFRARED) · \d{1,2}:\d{2}[ap]?|(SATELLITE|GOES-EAST|GLOBAL SATELLITE · INFRARED) · LIVE|FORECAST|LESS SURE)$/ }
/*
 * SIMPLE-8d-2c, 3: THE GATE'S ONE CLOCK. This page clock was 2 Nov 20:00 while the gate's Open-Meteo stand-in
 * answers forecast_days from FIXTURE_NOW (30 Oct 11:30): eight days of it ended 6 Nov 23:00, three days short of
 * the eight the page asked for from 2 Nov, and Wind on 7 days said "No wind here". The page reads the fixtures' now.
 * tests/gateClock.test.ts holds it.
 */
const CLOCK = FIXTURE_NOW.toISOString()

let problems = 0
/* POLISH-3 3: how many pages' map icons the gate must look at: all of DOORS (set where they are listed). */
let DOOR_COUNT = 0
const looked = { entries: 0, labels: 0, legends: 0, switches: 0, backs: 0, frameTimes: 0 }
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
    now: Date.now(),
    /* SIMPLE-8c: the new screen's card, its tag and time, the scale, the chips and the bubble. */
    v3: (() => {
      const card = document.querySelector('.wmap-card')
      if (card === null) return null
      const b = (e) => { if (!e) return null; const q = e.getBoundingClientRect(); return q.width > 0 && q.height > 0 ? { l: q.left, t: q.top, r: q.right, b: q.bottom } : null }
      const tag = card.querySelector('[data-source-tag]')
      const slider = card.querySelector('.wmap-slider')?.getBoundingClientRect()
      return {
        tag: tag?.dataset.sourceTag ?? null,
        tagKind: card.dataset.tag ?? null,
        time: card.querySelector('[data-map-time]')?.textContent?.trim() ?? null,
        range: card.dataset.range ?? null,
        at: card.dataset.at ?? null,
        card: b(card),
        h: card.getBoundingClientRect().height,
        vh: innerHeight,
        vw: innerWidth,
        chips: b(document.querySelector('.wmap-chips')),
        bubble: b(document.querySelector('[data-bubble]')),
        bubbleText: document.querySelector('[data-bubble]')?.textContent?.trim() ?? null,
        scale: card.querySelector('[data-scale]')?.dataset.scale ?? null,
        scaleOn: (() => { const q = b(card.querySelector('[data-scale]')); return q !== null && q.l >= 0 && q.r <= innerWidth && q.b <= innerHeight })(),
        /* A tick's label cut: outside the card or the screen, or wider than its box shows. */
        cut: [...card.querySelectorAll('.wmap-tick, .wmap-scale__ticks > span, [data-map-time], [data-source-tag], [data-range-pick]')].filter((e) => { const q = e.getBoundingClientRect(); const c = card.getBoundingClientRect(); return q.left < c.left - 0.5 || q.right > c.right + 0.5 || q.right > innerWidth || q.left < 0 || e.scrollWidth > e.clientWidth + 1 }).map((e) => e.textContent.trim()),
        ticks: [...card.querySelectorAll('.wmap-tick:not([data-less-sure])')].map((e) => e.textContent.trim()),
        /* SIMPLE-8d-2, 2: 7 days' "less sure" under days 4-7, and where its hatch starts. */
        lessSure: card.querySelector('[data-less-sure]')?.textContent?.trim() ?? null,
        lessSureX: card.querySelector('[data-less-sure-x]')?.dataset.lessSureX ?? null,
        radarDrawn: vis('radar') !== 'none',
        rainField: document.querySelector('.map__canvas[data-rain-field], [data-rain-field]')?.getAttribute('data-rain-field') ?? null,
        slider: slider === undefined ? null : { l: slider.left, r: slider.right },
      }
    })(),
  }
})())`

/*
 * SIMPLE-8c, 5: the controls under 15% of the screen's height, the card on the
 * glass, nothing on it cut, nothing over the bubble (the card, the chips).
 */
function v3Fit(name, v) {
  looked.fits = (looked.fits ?? 0) + 1
  if (v.card === null) return fail(`${name}: no card on show`)
  /* The batch's 15% is for the phones' full heights (390 x 844, 412 x 915); in Safari's 664 px tab it must still fit and leave the bubble alone. */
  if (v.vh >= 800 && v.h / v.vh >= 0.15) fail(`${name}: the card is ${Math.round(v.h)} px, ${((v.h / v.vh) * 100).toFixed(1)}% of the screen's ${v.vh} px (under 15%)`)
  if (v.card.l < 0 || v.card.r > v.vw || v.card.b > v.vh) fail(`${name}: the card runs off the screen: ${JSON.stringify(v.card)}`)
  if (v.cut.length > 0) fail(`${name}: on the card, cut or off it: ${JSON.stringify(v.cut)}`)
  if (v.ticks.length < 4 || v.ticks.length > 5) fail(`${name}: the slider has ${v.ticks.length} labelled ticks (${JSON.stringify(v.ticks)}), not 4-5`)
  const over = (a, b) => a !== null && b !== null && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b
  if (v.bubble === null) fail(`${name}: no answer bubble on the marker`)
  else {
    if (over(v.bubble, v.card)) fail(`${name}: the card is over the bubble: ${JSON.stringify({ bubble: v.bubble, card: v.card })}`)
    if (over(v.bubble, v.chips)) fail(`${name}: the chip row is over the bubble: ${JSON.stringify({ bubble: v.bubble, chips: v.chips })}`)
  }
}

const SET_SLIDER = (f) => {
  const el = document.querySelector('.wmap-slider__range')
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
  set.call(el, String(Math.round(f * 1000)))
  el.dispatchEvent(new Event('input', { bubbles: true }))
}
/* SIMPLE-8d-2, 1: a time on today's own date (in the spot's zone) is the clock alone; only another day carries its name. */
function todayCheck(where, t) {
  if (t.v3?.time == null || t.v3.at == null) return
  const day = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: SPOT_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms))
  const at = Date.parse(t.v3.at)
  /* The satellite's frame time is what the big time says on Clouds (bigTimeShown): read its day from the tag's frame only when it is the at. */
  const named = /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) /.test(t.v3.time)
  looked.today = (looked.today ?? 0) + 1
  if (named && day(at) === day(t.now) && !/^(SATELLITE|GOES-EAST|GLOBAL SATELLITE · INFRARED) ·/.test(t.v3.tag ?? '')) fail(`${where}: the big time says "${t.v3.time}" for today (${t.v3.at}); today is the clock alone`)
  if (!named && !/^Now /.test(t.v3.time) && day(at) !== day(t.now)) fail(`${where}: the big time says "${t.v3.time}" for another day (${t.v3.at}) without its name`)
}
/*
 * SIMPLE-8d-2, 2: 7 DAYS. The chip draws the week: 168 h on the slider, "less sure" from day 4, the
 * slider near the end tagged LESS SURE on a 3-hour slot with the day's name, the layer drawn there.
 */
async function v3Week(page, label, name, read) {
  const wait = (ms) => page.waitForTimeout(ms)
  for (const L of ['wind', 'clouds', 'radar']) {
    await page.click(`.wmap-chips [data-layer-pick="${L}"]`)
    await page.click(`[data-range-pick="7d"]`)
    await wait(800)
    await page.evaluate(SET_SLIDER, 0.8)
    await wait(2500)
    const t = await read()
    const where = `${name}, ${L} · 7 days at day 6`
    looked.week = (looked.week ?? 0) + 1
    const span = (await page.evaluate(() => document.querySelector('.wmap-card')?.dataset.span ?? '')).split(',').map(Number)
    const at = t.v3?.at == null ? null : Date.parse(t.v3.at)
    console.log(`    ${where}: "${t.v3?.time}" ${t.v3?.tag} · span ${Math.round((span[1] - span[0]) / 3_600_000)} h · at ${t.v3?.at}`)
    if (t.v3 === null || t.v3.range !== '7d') { fail(`${where}: the 7 days chip did not take (${t.v3?.range})`); continue }
    if (span[1] - span[0] !== 168 * 3_600_000) fail(`${where}: the slider spans ${(span[1] - span[0]) / 3_600_000} h, not 168`)
    if (t.v3.tag !== 'LESS SURE') fail(`${where}: tagged "${t.v3.tag}", not LESS SURE`)
    if (at === null || at % (3 * 3_600_000) !== 0) fail(`${where}: the time ${t.v3.at} is not on a 3-hour slot`)
    if (!/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) /.test(t.v3.time ?? '')) fail(`${where}: the big time "${t.v3.time}" has no day name`)
    v3Fit(where, t.v3)
    /* The layer is drawn at day 6: the wind's canvas, the cloud field, the rain field. */
    const drawn = await page.evaluate((L) => {
      const m = window.__probe?.map ?? null
      const vis = (id) => { try { return m?.getLayer(id) ? (m.getLayoutProperty(id, 'visibility') ?? 'visible') !== 'none' : false } catch { return false } }
      if (L === 'wind') {
        /* The wind's colour field has painted pixels (SIMPLE-8d-2b: past 72 h the week asks ECMWF by date, 3-hourly). */
        const c = document.querySelector('canvas.windv3__field')
        const g = c?.getContext('2d') ?? null
        if (c == null || g === null || c.width === 0 || c.height === 0) return false
        const d = g.getImageData(0, 0, c.width, c.height).data
        for (let i = 3; i < d.length; i += 4 * 97) if (d[i] > 0) return true
        return false
      }
      if (L === 'clouds') return vis('cloud-field') || vis('cloud-field-b')
      return document.querySelector('[data-rain-field]') !== null && vis('rain-field')
    }, L)
    if (!drawn) fail(`${where}: the layer is not drawn at day 6`)
    /* SIMPLE-8d-2b, 2: wind never says "No wind here" inside the range (days 4-7 from the long-range model). */
    if (L === 'wind') {
      const said = await page.evaluate(() => /No wind here|Wind didn.t load/.exec(document.body.innerText)?.[0] ?? null)
      if (said !== null) fail(`${where}: the wind says "${said}" at day 6`)
    }
    if (L === 'clouds') {
      /* SIMPLE-8d-2, 1: the forecast crossfades between steps: a new step is a second image crossing over the first. */
      const steps = () => page.evaluate(() => Number(document.querySelector('[data-cloud-steps]')?.getAttribute('data-cloud-steps') ?? '0'))
      /* Within the first 3 h the satellite fades into the forecast, so each hour's picture differs (the fixture's grid is the same all day). */
      await page.click(`[data-range-pick="24h"]`)
      await page.evaluate(SET_SLIDER, 0.03)
      await wait(2500)
      const s0 = await steps()
      await page.evaluate(SET_SLIDER, 0.09)
      await wait(2500)
      const fade = await page.evaluate(() => {
        const m = window.__probe?.map ?? null
        const tr = (id) => { try { return m?.getPaintProperty(id, 'raster-opacity-transition')?.duration ?? null } catch { return null } }
        const op = (id) => { try { return m?.getPaintProperty(id, 'raster-opacity') ?? null } catch { return null } }
        return { a: [tr('cloud-field'), op('cloud-field')], b: [tr('cloud-field-b'), op('cloud-field-b')] }
      })
      const s1 = await steps()
      console.log(`    ${where}: cloud steps ${s0} → ${s1}, the two images ${JSON.stringify(fade)}`)
      looked.crossfades = (looked.crossfades ?? 0) + 1
      if (!(s1 > s0)) fail(`${where}: a new forecast step drew no new cloud image (${s0} → ${s1})`)
      if (!(fade.a[0] > 0 && fade.b[0] > 0) || fade.a[1] + fade.b[1] !== 1) fail(`${where}: the cloud steps do not cross over (${JSON.stringify(fade)})`)
    }
    await page.screenshot({ path: join(OUT, `${label.replace(/\W+/g, '-')}-v3-${L}-7d-day6.png`) })
  }
  await page.click(`[data-range-pick="24h"]`)
  await wait(600)
}

/*
 * SIMPLE-8d-2, 1 (two maps rule): Off clears the layer IN PLACE: the same map (its data-map-id), the same
 * zoom, the chip row with Off checked, no weather layer drawn, never the planner's place pill or sheet.
 * A chip then draws its layer again on that map at that zoom.
 */
async function v3OffInPlace(page, label, name, read) {
  const wait = (ms) => page.waitForTimeout(ms)
  await page.click(`.wmap-chips [data-layer-pick="radar"]`)
  await wait(800)
  await page.evaluate(() => window.__probe?.map?.jumpTo({ zoom: 7.3 }))
  await wait(800)
  const before = await read()
  await page.click(`.wmap-chips [data-layer-pick="off"]`)
  await wait(1500)
  const OFF = () => page.evaluate(() => {
    const m = window.__probe?.map ?? null
    const vis = (id) => { try { return m?.getLayer(id) ? (m.getLayoutProperty(id, 'visibility') ?? 'visible') !== 'none' : false } catch { return false } }
    const shown = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' }
    const layers = (m?.getStyle()?.layers ?? []).filter((l) => /^(radar|goes-sky|cloud-field|rain-field)/.test(l.id) && vis(l.id)).map((l) => l.id)
    return {
      off: document.querySelector('[data-wmap-off]') !== null,
      layer: document.querySelector('[data-weather-layer]')?.dataset.weatherLayer ?? null,
      checked: [...document.querySelectorAll('.wmap-chips [aria-checked="true"]')].map((e) => e.dataset.layerPick),
      chips: shown(document.querySelector('.wmap-chips')),
      pill: shown(document.querySelector('.pill-venue')),
      card: shown(document.querySelector('.wmap-card')),
      layers,
      zoom: m?.getZoom() ?? null,
      mapId: document.querySelector('[data-map-id]')?.dataset.mapId ?? null,
      url: location.search,
      /* The planner's sun and shadow plates, and the map's names. */
      rays: [...document.querySelectorAll('.ray-label')].filter(shown).length,
      names: document.querySelectorAll('.mlabel').length,
    }
  })
  const o = await OFF()
  looked.offs = (looked.offs ?? 0) + 1
  console.log(`    ${name}: Off in place: ${JSON.stringify(o)}`)
  const where = `${name}, Off`
  if (!o.off || o.layer !== 'off') fail(`${where}: Off left the Weather map (off ${o.off}, layer ${o.layer})`)
  if (!o.chips || JSON.stringify(o.checked) !== '["off"]') fail(`${where}: the chip row is not there with Off checked (${JSON.stringify(o.checked)}, shown ${o.chips})`)
  if (o.pill) fail(`${where}: the planner's place pill is on screen: a second map`)
  if (o.card) fail(`${where}: the time card is still on screen with no layer`)
  if (o.layers.length > 0) fail(`${where}: still drawn: ${o.layers.join(', ')}`)
  if (o.rays > 0) fail(`${where}: the planner's sun line is on the Weather map (${o.rays} plates)`)
  if (o.names === 0) fail(`${where}: the map's place names went with the layer`)
  if (o.mapId !== before.mapId) fail(`${where}: another map was built (${before.mapId} → ${o.mapId})`)
  if (o.zoom === null || Math.abs(o.zoom - 7.3) > 0.01) fail(`${where}: the zoom went from 7.3 to ${o.zoom}`)
  await page.screenshot({ path: join(OUT, `${label.replace(/\W+/g, '-')}-v3-off.png`) })
  await page.click(`.wmap-chips [data-layer-pick="clouds"]`)
  await wait(1500)
  const back = await OFF()
  if (back.off || back.layer !== 'clouds') fail(`${where}, then Clouds: the layer did not come back (${back.layer})`)
  if (back.mapId !== before.mapId || back.zoom === null || Math.abs(back.zoom - 7.3) > 0.01) fail(`${where}, then Clouds: not the same map at the same zoom (${back.mapId}, ${back.zoom})`)
  if (!/layer=clouds/.test(back.url)) fail(`${where}, then Clouds: the address says ${back.url}`)
}

async function v3Walk(page, label, name) {
  const read = async () => JSON.parse(await page.evaluate(READ(MAP_CONTROLS)))
  const wait = (ms) => page.waitForTimeout(ms)
  for (const L of ['wind', 'radar', 'clouds']) {
    await page.click(`.wmap-chips [data-layer-pick="${L}"]`)
    await wait(800)
    for (const R of ['live', '24h', '3d', '7d']) {
      await page.click(`[data-range-pick="${R}"]`)
      await wait(1500)
      const t = await read()
      looked.grid = (looked.grid ?? 0) + 1
      const where = `${name}, ${L} · ${R}`
      if (t.v3 === null) {
        fail(`${where}: no card`)
        continue
      }
      if (t.layer !== L || t.v3.range !== R) fail(`${where}: the map says ${t.layer} on ${t.v3.range}`)
      v3Fit(where, t.v3)
      if (t.v3.tag === null || !TAG[L].test(t.v3.tag)) fail(`${where}: the tag reads "${t.v3.tag}"`)
      /* Rain: Live on a scan is RADAR, 24 h and 3 days the model's FORECAST; never both (one tag). */
      if (L === 'radar' && R !== 'live' && t.v3.tag !== 'FORECAST') fail(`${where}: forecast rain tagged "${t.v3.tag}", not FORECAST`)
      if (L === 'radar' && R === 'live' && t.v3.tag !== 'RADAR · LIVE') fail(`${where}: the radar's newest scan tagged "${t.v3.tag}", not RADAR · LIVE`)
      if (L === 'radar' && R !== 'live' && t.v3.radarDrawn) fail(`${where}: the radar draws under the forecast rain`)
      if (L === 'radar' && R !== 'live' && t.v3.rainField === null) fail(`${where}: no forecast rain field drawn (the grid's rain, blue)`)
      /*
       * SIMPLE-8d-2b, 1: Rain draws rain only, no cloud glow under it (it drew the cells' cloud faint
       * white, CLOUD_UNDER_RAIN). The rain field's own image, read back: every painted pixel is the
       * forecast rain's blue (96,165,230), none white or grey; on Live, no field at all.
       */
      if (L === 'radar') {
        const glow = await page.evaluate(async () => {
          const m = window.__probe?.map ?? null
          const vis = (id) => { try { return m?.getLayer(id) ? (m.getLayoutProperty(id, 'visibility') ?? 'visible') !== 'none' : false } catch { return false } }
          const clouds = ['cloud-field', 'cloud-field-b'].filter(vis)
          const url = vis('rain-field') ? (m?.getSource('rain-field')?.url ?? null) : null
          if (typeof url !== 'string' || !url.startsWith('data:')) return { clouds, painted: 0, other: 0, drawn: false }
          const img = new Image()
          img.src = url
          await img.decode()
          const c = document.createElement('canvas')
          c.width = img.width
          c.height = img.height
          const g = c.getContext('2d')
          g.drawImage(img, 0, 0)
          const d = g.getImageData(0, 0, c.width, c.height).data
          let painted = 0, other = 0
          for (let i = 0; i < d.length; i += 4) {
            if (d[i + 3] < 8) continue
            painted += 1
            if (Math.abs(d[i] - 96) > 24 || Math.abs(d[i + 1] - 165) > 24 || Math.abs(d[i + 2] - 230) > 24) other += 1
          }
          return { clouds, painted, other, drawn: true }
        })
        looked.rainOnly = (looked.rainOnly ?? 0) + 1
        console.log(`    ${where}: the rain field ${glow.drawn ? `${glow.painted} px painted, ${glow.other} not the rain's blue` : 'not drawn'}${glow.clouds.length > 0 ? `, cloud layers on: ${glow.clouds.join(', ')}` : ''}`)
        if (glow.clouds.length > 0) fail(`${where}: the cloud field is drawn under the rain (${glow.clouds.join(', ')})`)
        if (glow.other > 0) fail(`${where}: the rain field paints ${glow.other} px that are not the rain's blue (the cloud glow under the rain)`)
        if (R === 'live' && glow.drawn) fail(`${where}: Live draws the forecast grid's field under the radar`)
      }
      /* SIMPLE-8d-2, 2: 7 days writes "less sure" from day 4 (72 of 168 h), and no other range does. */
      if (R === '7d' && (t.v3.lessSure !== 'less sure' || t.v3.lessSureX !== '0.429')) fail(`${where}: no "less sure" from day 4 (${JSON.stringify([t.v3.lessSure, t.v3.lessSureX])})`)
      if (R !== '7d' && t.v3.lessSure !== null) fail(`${where}: "less sure" on ${R}`)
      /* SIMPLE-8d-2, 1: no day name when it's today (the card said "Mon 1:00p" on a Monday). */
      todayCheck(where, t)
      await page.screenshot({ path: join(OUT, `${label.replace(/\W+/g, '-')}-v3-${L}-${R}.png`) })
    }
  }
  /*
   * SIMPLE-8d-0, 3 and 3b: Clouds › Live and Rain (Live, 24 h) at zoom 3, 6 and 9: the layer is on the map
   * (visible, not faded to nothing) at each, and a picture of each for the report.
   */
  const zoom0 = await page.evaluate(() => window.__probe?.map?.getZoom() ?? null)
  for (const [L, R, ids] of [['clouds', 'live', /^goes-sky/], ['radar', 'live', /^radar/], ['radar', '24h', /^cloud-field|^rain-field|^cloud-forecast/]]) {
    await page.click(`.wmap-chips [data-layer-pick="${L}"]`)
    await page.click(`[data-range-pick="${R}"]`)
    await wait(800)
    for (const z of [3, 6, 9]) {
      const on = await page.evaluate(({ z, src }) => {
        const m = window.__probe?.map ?? null
        if (m === null) return null
        m.jumpTo({ zoom: z })
        const re = new RegExp(src)
        const op = (l) => { try { const v = l.type === 'raster' ? m.getPaintProperty(l.id, 'raster-opacity') : 1; return typeof v === 'number' ? v : 1 } catch { return 1 } }
        return (m.getStyle()?.layers ?? []).filter((l) => re.test(l.id) && (m.getLayoutProperty(l.id, 'visibility') ?? 'visible') !== 'none' && op(l) > 0).map((l) => l.id)
      }, { z, src: ids.source })
      await wait(2000)
      looked.zooms = (looked.zooms ?? 0) + 1
      if (on === null) fail(`${name}, ${L} · ${R} at zoom ${z}: no map`)
      else if (on.length === 0) fail(`${name}, ${L} · ${R} at zoom ${z}: no ${ids.source} layer drawn`)
      await page.screenshot({ path: join(OUT, `${label.replace(/\W+/g, '-')}-v3-${L}-${R}-z${z}.png`) })
    }
  }
  if (zoom0 !== null) await page.evaluate((z) => window.__probe?.map?.jumpTo({ zoom: z }), zoom0)
  await wait(600)
  /* The time kept across a layer switch: 24 h, the slider at the middle, Clouds then Rain then Wind keep it. */
  await page.click(`.wmap-chips [data-layer-pick="wind"]`)
  await page.click(`[data-range-pick="24h"]`)
  await wait(600)
  await page.evaluate(SET_SLIDER, 0.5)
  await wait(800)
  const kept = (await read()).v3?.at ?? null
  for (const L of ['clouds', 'radar', 'wind']) {
    await page.click(`.wmap-chips [data-layer-pick="${L}"]`)
    await wait(1500)
    const t = await read()
    looked.kept = (looked.kept ?? 0) + 1
    const d = kept === null || t.v3?.at == null ? null : Math.abs(Date.parse(t.v3.at) - Date.parse(kept))
    if (d === null || d > 30 * 60_000) fail(`${name}: switched to ${L} on 24 h the time went from ${kept} to ${t.v3?.at} (kept within the half hour)`)
  }
  /* Play within the range and stops at its end: near the end, Play, and it is at the end, stopped. */
  await page.evaluate(SET_SLIDER, 0.9)
  await wait(600)
  const before = (await read()).v3
  await page.click('.wmap-card [data-play]')
  let after = before
  for (let i = 0; i < 20; i += 1) {
    await wait(500)
    after = (await read()).v3
    const playing = await page.evaluate(() => document.querySelector('.wmap-card [data-play]')?.getAttribute('aria-pressed'))
    if (playing === 'false' && after.at !== before.at) break
  }
  looked.plays = (looked.plays ?? 0) + 1
  const span = (await page.evaluate(() => document.querySelector('.wmap-card')?.dataset.span ?? '')).split(',').map(Number)
  const playing = await page.evaluate(() => document.querySelector('.wmap-card [data-play]')?.getAttribute('aria-pressed'))
  console.log(`    ${name}: Play from ${before.at} to ${after.at} (the range ends ${new Date(span[1]).toISOString()}), playing ${playing}`)
  if (Date.parse(after.at) <= Date.parse(before.at)) fail(`${name}: Play did not move the time (${before.at})`)
  if (Math.abs(Date.parse(after.at) - span[1]) > 60_000) fail(`${name}: Play stopped at ${after.at}, not the range's end ${new Date(span[1]).toISOString()}`)
  if (playing !== 'false') fail(`${name}: Play is still on at the end of the range`)
  await v3Week(page, label, name, read)
  await v3OffInPlace(page, label, name, read)
  /* Offline (5): Rain on Live keeps its last frame and says how old it is, "as of 4:10 PM", never LIVE. */
  await page.click(`.wmap-chips [data-layer-pick="radar"]`)
  await page.click(`[data-range-pick="live"]`)
  await wait(1200)
  await page.context().setOffline(true)
  /* The app calls itself offline after its own check has failed for 30 s (src/lib/connectivity.ts OFFLINE_SPAN_MS): the clock is moved on past it. */
  const readOff = () => page.evaluate(() => {
    const t = document.querySelector('.wmap-card [data-source-tag]')
    return { text: t?.textContent?.trim() ?? null, frame: document.querySelector('.wmap-card')?.dataset.radarFrame ?? null }
  })
  let off = await readOff()
  for (let i = 0; i < 12 && !/as of/.test(off.text ?? ''); i += 1) {
    await page.clock.fastForward(10_000).catch(() => undefined)
    await wait(1000)
    off = await readOff()
  }
  looked.offline = (looked.offline ?? 0) + 1
  console.log(`    ${name}: offline, the card says "${off.text}" on ${off.frame}`)
  if (!/ · as of \d{1,2}:\d{2}\s?[AP]M$/.test(off.text ?? '')) fail(`${name}: offline the card says "${off.text}", not "… · as of 2:10 PM"`)
  if (/LIVE/.test(off.text ?? '')) fail(`${name}: offline the card still says LIVE: "${off.text}"`)
  if (off.frame === null) fail(`${name}: offline no radar frame is kept on the map`)
  await page.screenshot({ path: join(OUT, `${label.replace(/\W+/g, '-')}-v3-offline.png`) })
  await page.context().setOffline(false)
  await wait(800)
}

const km = (a, b) => {
  const R = 6371
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLon = ((b.lng - a.lon) * Math.PI) / 180
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

/** The clock of every GIBS slot from the audit's start clock to the page's now: the frame the probe can have found. */
function satelliteFrameClocks(now) {
  const out = []
  for (let t = snapToFrame(new Date(CLOCK)).getTime(); t <= snapToFrame(new Date(now ?? CLOCK)).getTime(); t += GOES_FRAME_STEP_MINUTES * 60_000) out.push(formatShortClock(new Date(t), 'America/New_York'))
  return out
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
  if (s.v3 !== null) {
    /* SIMPLE-8c: the tag is the chip's job now: what the time on show is read from, in one word set, never both. */
    if (s.chip !== null) fail(`${name}: the old layer chip "${s.chip}" is still over the map`)
    if (s.v3.tag === null || !TAG[want].test(s.v3.tag)) fail(`${name}: the card's tag reads "${s.v3.tag}", not one of ${TAG[want]}`)
    /*
     * SIMPLE-8d-1e 4 (Jwilly, 20 Dec: clouds show the satellite frame's time):
     * with a satellite frame on show the big time is the frame's clock, no
     * "Now" (src/core/weatherMapV3.ts bigTimeShown). The fixture answers every
     * GIBS slot, so the frame is the newest slot at the page's clock
     * (src/lib/gibsNewest.ts, snapToFrame), computed here from the clock, not
     * read off the tag; every other layer keeps "Now 3:00p".
     */
    const frames = satelliteFrameClocks(s.now)
    if (s.v3.tag !== null && /^(SATELLITE|GOES-EAST) · \d/.test(s.v3.tag)) {
      looked.frameTimes += 1
      if (s.v3.time === null || !frames.includes(s.v3.time)) fail(`${name}: on a satellite frame the card's time reads "${s.v3.time}", not the frame's (${frames.join(' or ')})`)
      if (!frames.some((f) => s.v3.tag.replace(/^\S+ · /, '') === f)) fail(`${name}: the satellite tag "${s.v3.tag}" is not the fixture's frame (${frames.join(' or ')})`)
    } else if (s.v3.time === null || !/^(Now|Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d{1,2}:\d{2}[ap]$/.test(s.v3.time)) fail(`${name}: the card's time reads "${s.v3.time}"`)
    if (/blend|surface|ecmwf|gfs|hrrr/i.test(`${s.v3.tag} ${s.v3.bubbleText}`)) fail(`${name}: jargon on the card or the bubble: "${s.v3.tag}" / "${s.v3.bubbleText}"`)
    v3Fit(name, s.v3)
  } else {
    if (s.chip === null || !CHIP[want].test(s.chip)) fail(`${name}: the chip reads "${s.chip}", not plain words for ${want}`)
    if (s.chip !== null && /blend|surface|ecmwf|gfs|hrrr/i.test(s.chip)) fail(`${name}: jargon in the chip "${s.chip}"`)
  }
  for (const l of s.labels) {
    looked.labels += 1
    for (const k of s.controls) if (l.l < k.r && k.l < l.r && l.top < k.b && k.t < l.b) fail(`${name}: the label "${l.t}" sits under ${k.n}`)
  }
  if (want === 'radar' && s.v3 !== null) {
    /* SIMPLE-8c: the scale on the card in the legend's place: the radar's colours on Live, the forecast's blue otherwise. */
    looked.legends += 1
    if (s.v3.scale !== (s.v3.range === 'live' ? 'radar' : 'forecast-rain')) fail(`${name}: on ${s.v3.range} the rain scale is ${s.v3.scale}`)
    if (!s.v3.scaleOn) fail(`${name}: the rain scale runs off the screen`)
  } else if (want === 'radar') {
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
        /* The home, once per look, for the contact sheet. */
        if (entry === WIND_ENTRY) await page.screenshot({ path: join(OUT, `${label.replace(/\W+/g, '-')}-home.png`) })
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

        if (entry === WIND_ENTRY) {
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
        /*
         * SIMPLE-8c, 5: EVERY LAYER × EVERY RANGE on the one card; the time kept
         * across a layer switch; Play within the range, stopping at its end.
         */
        if (entry === WIND_ENTRY && s.v3 !== null) await v3Walk(page, label, name)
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
   * A morning, away from the default afternoon window: the Map button on
   * Wind (POLISH-3 1: the Wind tile is the Wind page) opens the bar on this
   * minute, and it is still there once everything has come in.
   */
  {
    /* SIMPLE-8d-2e, 1: on the fixtures' day (Fri 30 Oct, EDT), the day the forecast stand-in answers from; it was Sun 6 Dec 14:18Z. */
    const MORNING = fixtureClock('13:18').toISOString()
    const WANT = 'Fri 9:18 AM'
    const WANT_V3 = 'Now 9:18a'
    const name = 'tab 390x844, map button on wind at 9:18 AM'
    watchdog.note(name)
    const ctx = await browsers.webkit.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, serviceWorkers: 'block', timezoneId: 'America/New_York' })
    await ctx.addInitScript(([spot, key]) => {
      Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })
      try {
        localStorage.setItem('scoutngo.landing.v1', 'true')
        localStorage.setItem('scoutngo.nearMe.v1', 'off')
        localStorage.setItem('scoutngo.persona.v1', 'shoot')
        if (!localStorage.getItem('scoutngo.lastSetup.v1')) localStorage.setItem('scoutngo.lastSetup.v1', JSON.stringify(spot))
        /* POLISH-3 1: in by the Map button with Wind kept, as ENTRIES[0]. */
        if (sessionStorage.getItem('wmap-kept') === null) {
          localStorage.setItem(key, 'wind')
          sessionStorage.setItem('wmap-kept', '1')
        }
      } catch {
        /* about:blank */
      }
    }, [SPOT, LAST_LAYER_KEY])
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
        /* SIMPLE-8c: on the new card the time is "Now 9:18a". */
        const t = await page.evaluate(() => ({ time: document.querySelector('.ltl__time')?.textContent?.trim() ?? null, v3: document.querySelector('.wmap-card [data-map-time]')?.textContent?.trim() ?? null, url: location.search }))
        console.log(`    ${name}, +${wait} ms: the bar reads "${t.v3 ?? t.time}" · ${t.url}`)
        looked.mornings = (looked.mornings ?? 0) + 1
        if (t.v3 !== null ? t.v3 !== WANT_V3 : t.time !== WANT) fail(`${name}: the bar reads "${t.v3 ?? t.time}", not now (${t.v3 !== null ? WANT_V3 : WANT})`)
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
      /* POLISH-3 3: the surf page's door was the hidden detail page's map icon (src/config/flags.ts SURF_DETAIL_PAGE off); the Surf page has no map icon. */
      ['sky color', ['.home [data-tile="sky"]', 'NOW_TAB', '.tipage__more'], '.mpage', 'clouds'],
      /* F5: one Weather page, opened by the tile itself (no "More details ›" on it). */
      ['weather page', ['.home [data-tile="weather"] .hwtile__temp'], '.wpage', 'radar'],
    ]
    DOOR_COUNT = DOORS.length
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
    /* SIMPLE-8d-2e, 1: on the fixtures' day (5:20 PM EDT, daylight), the day the forecast stand-in answers from; it was 6 Dec 21:20Z. Every time below is this clock's, as on 6 Dec: the newest scan 10 min before it, the radar composite's last scan 50 min before. */
    const H8_CLOCK = fixtureClock('21:20')
    const NEWEST = (H8_CLOCK.getTime() - 10 * 60_000) / 1000
    const COMPOSITE = new Date(H8_CLOCK.getTime() - 50 * 60_000).toISOString()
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
    /* In by the Map button with Radar the layer kept (written when this ran on 6 Dec, past the forecast's fixture days, with no Weather tile rain line to tap; the Map button is still the way in). */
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
    await ctx.route(/^https:\/\/mesonet\.agron\.iastate\.edu\/data\/gis\/images\/4326\/USCOMP\/n0q_0\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ meta: { product: 'N0Q', site: 'USCOMP', valid: COMPOSITE.replace('.000', '') } }) }))
    await ctx.route(/^https:\/\/api\.librewxr\.net\/public\/weather-maps\.json/, (r) => {
      const past = Array.from({ length: 12 }, (_, i) => ({ time: NEWEST - (11 - i) * 600, path: `/v2/radar/${NEWEST - (11 - i) * 600}` }))
      const nowcast = Array.from({ length: 6 }, (_, i) => ({ time: NEWEST + (i + 1) * 600, path: `/v2/radar/${NEWEST + (i + 1) * 600}` }))
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version: '2.0', generated: NEWEST + 600, host: 'https://api.librewxr.net', radar: { past, nowcast }, satellite: { infrared: [] } }) })
    })
    await ctx.route(/^https:\/\/api\.librewxr\.net\/v2\/radar\//, async (r) => {
      const m = /\/256\/(\d+)\/(\d+)\/(\d+)\/0\//.exec(r.request().url())
      return m === null ? r.fulfill({ status: 404, body: '' }) : r.fulfill({ status: 200, contentType: 'image/png', body: await estimateOnly(Number(m[1]), Number(m[2]), Number(m[3])) })
    })
    let page = await ctx.newPage()
    try {
      await page.clock.install({ time: H8_CLOCK })
      await page.clock.resume()
      await page.goto(`${APP_ORIGIN}/`)
      await page.waitForSelector('.home.homep', { timeout: 20_000 })
      await page.evaluate(() => history.replaceState(null, '', '/?probe=1'))
      await page.locator('.hdock__map').filter({ visible: true }).first().click({ timeout: 20_000 })
      await page.waitForSelector('.sheet__peek [data-radar-frames], .wmap-card[data-radar-frames]', { timeout: 20_000 })
      /* SIMPLE-8c: the frames are on the one card now; its slider is time, snapped to the frames. */
      const V3 = await page.evaluate(() => document.querySelector('.wmap-card') !== null)
      /* Iowa State's stale time arrives late, as it did: give it the time to. */
      await page.waitForTimeout(3000)
      const idle = () => page.evaluate(() => new Promise((r) => { const m = window.__probe?.map; if (!m) return r(false); if (m.loaded() && m.areTilesLoaded()) return r(true); const t = setTimeout(() => r(false), 10000); m.once('idle', () => { clearTimeout(t); r(true) }) }))
      const opened = await page.evaluate((v3) => {
        const card = document.querySelector('.wmap-card')
        const stops = (card?.dataset.radarStops ?? '').split(',').filter(Boolean).map(Number)
        const span = (card?.dataset.span ?? '0,1').split(',').map(Number)
        return v3
          ? {
              frame: card.dataset.radarFrame ?? null,
              words: `${card.querySelector('[data-map-time]')?.textContent ?? ''} ${card.querySelector('[data-source-tag]')?.dataset.sourceTag ?? ''}`,
              index: stops.indexOf(Date.parse(card.dataset.radarFrame ?? '')),
              tiles: window.__probe?.map?.getSource('radar')?.tiles?.[0] ?? null,
              chip: card.querySelector('[data-map-time]')?.textContent?.trim() ?? null,
              n: Number(card.dataset.radarFrames ?? 0),
              estimateKey: false,
              stops,
              span,
            }
          : {
              frame: document.querySelector('.sheet__peek [data-radar-frame]')?.getAttribute('data-radar-frame') ?? null,
              words: document.querySelector('.sheet__peek [data-radar-frame]')?.textContent ?? null,
              index: Number(document.querySelector('.sheet__peek .rslide__range')?.value ?? -1),
              tiles: window.__probe?.map?.getSource('radar')?.tiles?.[0] ?? null,
              chip: document.querySelector('[data-layer-source]')?.textContent?.trim() ?? null,
              n: Number(document.querySelector('.sheet__peek [data-radar-frames]')?.getAttribute('data-radar-frames') ?? 0),
              estimateKey: document.querySelector('[data-legend-estimate]') !== null,
            }
      }, V3)
      console.log(`    ${name}: opened on ${opened.frame} "${opened.words}" (frame ${opened.index} of ${opened.n}) · tiles …${String(opened.tiles).slice(-42)} · chip "${opened.chip}"`)
      if (opened.frame !== new Date(NEWEST * 1000).toISOString()) fail(`${name}: the radar opened on ${opened.frame}, not the newest scan ${new Date(NEWEST * 1000).toISOString()}`)
      if (!(V3 ? /^Now 5:10p RADAR · LIVE$/ : /radar, latest/).test(opened.words ?? '')) fail(`${name}: the slider reads "${opened.words}", not ${V3 ? '"Now 5:10p RADAR · LIVE"' : '"radar, latest"'}`)
      if (!String(opened.tiles).includes(`/v2/radar/${NEWEST}/`)) fail(`${name}: the map draws ${opened.tiles}, not the newest scan's tiles (the slider and the map disagree)`)
      if (!(V3 ? /5:10p/ : /5:10\s?PM/).test(opened.chip ?? '')) fail(`${name}: the ${V3 ? 'card' : 'chip'} reads "${opened.chip}", not the newest scan's time (5:10 PM EDT, H8_CLOCK less 10 min)`)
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
      const step = (i) =>
        V3
          ? page.evaluate(SET_SLIDER, (opened.stops[i] - opened.span[0]) / (opened.span[1] - opened.span[0]))
          : page.evaluate((k) => { const el = document.querySelector('.sheet__peek .rslide__range'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, String(k)); el.dispatchEvent(new Event('input', { bubbles: true })) }, i)
      let worst = { inside: 0, frame: null }
      for (let i = 0; i < opened.n; i += 1) {
        await step(i)
        await idle()
        await page.waitForTimeout(300)
        const f = await page.evaluate(() => document.querySelector('.sheet__peek [data-radar-frame], .wmap-card[data-radar-frame]')?.getAttribute('data-radar-frame') ?? null)
        if (V3 && f !== new Date(opened.stops[i]).toISOString()) fail(`${name}: the slider at frame ${i} shows ${f}, not ${new Date(opened.stops[i]).toISOString()}`)
        const d = await added()
        looked.dryFrames = (looked.dryFrames ?? 0) + 1
        if (d.sat !== 'none') fail(`${name}: on ${f} the satellite's infrared picture is drawn under the radar`)
        if (d.inside > worst.inside) worst = { inside: d.inside, frame: f }
        if (f === COMPOSITE) await page.screenshot({ path: join(OUT, 'tab-390x844-radar-dry-3-30.png') })
      }
      console.log(`    ${name}: ${looked.dryFrames ?? 0} frames, most radar pixels within 100 mi of the pier ${worst.inside}${worst.frame ? ` (${worst.frame})` : ''}`)
      if ((looked.dryFrames ?? 0) < opened.n || opened.n === 0) fail(`${name}: could not look: ${looked.dryFrames ?? 0} of ${opened.n} frames looked at`)
      if (worst.inside > 0) fail(`${name}: on a dry afternoon the radar drew ${worst.inside} px within 100 mi of Virginia Beach (frame ${worst.frame})`)
      /*
       * Could it see rain at all? The estimate on, back on the newest scan. SIMPLE-8c: the new card has
       * no ⋯ (the estimate's switch was the old bar's; kept with it behind the flag), so the phone's own
       * setting is turned on and the map opened again.
       */
      if (V3) {
        await page.evaluate(() => localStorage.setItem('scoutngo.rainEstimate.v1', 'on'))
        /* A new tab (this one resumes the planner it left, the session's own), the phone's storage shared: in by the Map button, Radar kept. */
        await page.close()
        page = await ctx.newPage()
        await page.clock.install({ time: H8_CLOCK })
        await page.clock.resume()
        await page.goto(`${APP_ORIGIN}/`)
        await page.waitForSelector('.home.homep', { timeout: 20_000 })
        await page.evaluate(() => history.replaceState(null, '', '/?probe=1'))
        await page.locator('.hdock__map').filter({ visible: true }).first().click({ timeout: 20_000 })
        await page.waitForSelector('.wmap-card[data-radar-frames]', { timeout: 20_000 }).catch(async (e) => {
          await page.screenshot({ path: join(OUT, 'tab-390x844-radar-estimate-frames-failed.png') })
          throw e
        })
        await page.waitForTimeout(3000)
        await page.evaluate((vb) => window.__probe.map.jumpTo({ center: [vb.lon, vb.lat], zoom: 5.6 }), VB)
      } else {
        await page.locator('.sheet__peek [data-layer-chips="radar"] .ltl__more').first().click({ timeout: 4000 })
        await page.locator('[data-rain-estimate]').first().click({ timeout: 4000 })
      }
      await step(opened.index)
      await idle()
      await page.waitForTimeout(500)
      const on = await added()
      const key = await page.evaluate(() => document.querySelector('[data-legend-estimate]') !== null)
      console.log(`    ${name}: estimate on: ${on.outside} px past radar's reach, ${on.inside} px within 100 mi (radius ${on.r} px); legend key ${key}`)
      await page.screenshot({ path: join(OUT, 'tab-390x844-radar-estimate-on.png') })
      if (on.outside < 300) fail(`${name}: could not look: with the estimate on, only ${on.outside} px of rain on the glass past radar's reach`)
      if (!key && !V3) fail(`${name}: the estimate is on but the legend has no "satellite est." key`)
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
/* POLISH-3 3: every door in DOORS, however many (the Surf page's went with the hidden detail page). */
if ((looked.doors ?? 0) < Math.max(3, DOOR_COUNT)) fail(`only ${looked.doors ?? 0} of ${DOOR_COUNT} pages' map icons were looked at (E3)`)
if (looked.entries < LOOKS.length * ENTRIES.length) fail(`only ${looked.entries} of ${LOOKS.length * ENTRIES.length} ways in were looked at`)
if (looked.labels === 0) fail('no map label was on screen in any look: nothing was checked against the controls')
if (looked.legends === 0) fail('no radar legend was looked at')
if ((looked.dry ?? 0) < 1) fail('the dry afternoon under radar (H8) was not looked at')
/* SIMPLE-8c, 5: the new card's walk (each look's Wind way in, the Map button on Wind: 9 layer × range, 3 switches, Play, offline). */
if ((looked.grid ?? 0) < LOOKS.length * 9) fail(`only ${looked.grid ?? 0} of ${LOOKS.length * 9} layer × range looks on the new card`)
if ((looked.kept ?? 0) < LOOKS.length * 3 || (looked.plays ?? 0) < LOOKS.length || (looked.offline ?? 0) < LOOKS.length) fail(`the new card's time kept / Play / offline looked at ${looked.kept ?? 0} / ${looked.plays ?? 0} / ${looked.offline ?? 0} times`)
console.log(`\n=== WEATHER MAP PROBLEMS: ${problems} ===`)
process.exit(problems === 0 ? 0 : 1)
