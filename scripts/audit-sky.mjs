/*
 * THE SKY PAGE ON THE TAP-IN SKELETON (Batch SIMPLE-2, Section 4; mockups
 * docs/mockups/simple2/Sky_Now.png, Sky_Tonight.png, Sky_Night.png,
 * Sky_Viewfinder.png), IN WEBKIT.
 *
 * Usage:  node scripts/audit-sky.mjs [screenshot-dir]
 *
 * Chic's Beach, Thu 19 Nov 2026, 10:30 AM EST, at 390 x 844, 390 x 664 (a
 * Safari tab), 412 x 915 and 390 x 844 standalone (insets 47 / 34). The
 * nearest station (KNTU) reports a broken deck at 5,500 ft twelve minutes
 * before; the models are the gate's fake Open-Meteo.
 *
 *   opens     on Sunset at 10:30 AM, the next event (src/core/skyTabs.ts skyOpenTab)
 *   tabs      Now · Sunrise · Sunset · Night (fixed, Batch SIMPLE-3 S3.1; the day in the eyebrow), each a tap
 *   Now       the cams: a big card and links, every one a link out to its
 *             owner (target _blank, noopener), no <img>, <video> or <iframe>
 *             of a cam anywhere (nothing fetched or kept by us); rows Clouds
 *             (the station and its age) · Moving · (Rare light, only when
 *             it fires, SIMPLE-7 S2.10) · Next, then More details
 *   Tonight   SIMPLE-7, S2.10 (mockup sky_A.png): the call (Flat / A little / Some color / Good / Fire and its
 *             five dots, or No call yet), the Color tonight card, The light (golden · sunset · blue · dark),
 *             the tiles Why · Call today · Moon · Cams, "Viewfinder ›"; More details opened: rows Golden ·
 *             Color · Blue hour · Moon and the drawn sky (an SVG, never an image)
 *   Sunrise   the same, the light and the rows in the morning's order
 *   Night     SIMPLE-7, S2.10 (mockup sky_night_A.png): one answer (Darkest sky / Dark sky / Moonlit sky /
 *             Bright moon) and its moon and dark line, 14 nights with FULL on the 24th, the tiles Dark nights ·
 *             Meteors · Milky Way · Full moon
 *   every tab nothing covered (header, first row, foot each on top at its
 *             centre), the foot inside the window and above the home bar,
 *             nothing under the status bar, every button 44 px, no sideways
 *             scroll, never "safe" or "clear"
 *   Viewfinder from Tonight: the compass strip, the chips Sun · Moon · Milky
 *             Way and the event's line, with the camera; refused, the
 *             compass-only view with its one line and Retry
 *
 * AND IT CAN FAIL: it counts the tabs it looked at and fails on none
 * (docs/failure-modes.md, B), and it checks the page it measured is the Sky
 * page's (.tipage.spage) before reading it (C).
 */
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { webkit, devices } from './gate/playwright.mjs'
import { ensureApp, goToStage, guardAudit, startWatchdog, APP_ORIGIN, setSheet } from './preflight.mjs'
import { shareLink } from '../src/lib/planShare.ts'
import { CALIBRATION_VENUE } from '../src/lib/venue.ts'
import { placeKey } from '../src/core/venueName.ts'
import { getPosition, getTimes } from 'suncalc'
import { OPEN_METEO, fakeAnswer } from './openMeteoFake.mjs'

guardAudit('sky page')
const watchdog = startWatchdog('sky page', 540_000)
const OUT = process.argv[2] ?? join(process.env.SCOUTNGO_OUT ?? tmpdir(), 'sky')
mkdirSync(OUT, { recursive: true })
await ensureApp()

const SPOT = { lat: 36.92, lon: -76.1 }
const NOW = new Date('2026-11-19T15:30:00Z')
const venue = { ...CALIBRATION_VENUE, name: { key: placeKey(String(SPOT.lat), String(SPOT.lon)), name: "Chic's Beach" }, latitude: String(SPOT.lat), longitude: String(SPOT.lon), date: '2026-11-19', startTime: '16:00', endTime: '17:30' }
/* Batch SIMPLE-5 G1: ids from the generic audit kit (scripts/gate/auditKit.mjs). */
const kit = { bodyIds: ['sony-a7iv'], lensIds: ['zoom-24-70-f2.8'], droneIds: [], styleNotes: '' }
const url = new URL(await shareLink(`${APP_ORIGIN}/`, { id: 'sky', name: 'Sky check', savedAt: '2026-11-19T00:00:00Z', venue, kit, positions: [] }))
const NWS = 'https://api.weather.gov'
/*
 * Batch SIMPLE-6, H12: two steps this phone "showed" earlier today for the sunset, kept as the app keeps them
 * (src/lib/skyCallSteps.ts): 8:10 AM Some color, 9:40 AM A little. Sunset's strip says those two hours and
 * now, nothing else; the Sunrise (none kept) draws no strip.
 */
const SUNSET_MS = getTimes(new Date('2026-11-19T17:00:00Z'), SPOT.lat, SPOT.lon).sunset.getTime()
const KEPT_STEPS = JSON.stringify({ [`${SPOT.lat.toFixed(3)},${SPOT.lon.toFixed(3)}|sunset|${SUNSET_MS}`]: { event: SUNSET_MS, marks: [{ at: Date.parse('2026-11-19T13:10:00Z'), step: 3 }, { at: Date.parse('2026-11-19T14:40:00Z'), step: 2 }] } })
const OBS = { properties: { rawMessage: 'KNTU 191518Z 20008KT 10SM BKN055 BKN250 15/12 A3001', timestamp: '2026-11-19T15:18:00Z' } }

const LOOKS = [
  { key: '390x844', w: 390, h: 844, top: 0, bottom: 0 },
  { key: '390x664', w: 390, h: 664, top: 0, bottom: 0 },
  { key: '412x915', w: 412, h: 915, top: 0, bottom: 0 },
  { key: 'standalone', w: 390, h: 844, top: 47, bottom: 34 },
]
const TABS = [
  /* SIMPLE-7, S2.10: "Rare light" only when it fires (the row is left out otherwise). */
  { id: 'now', pill: /^Now$/, rows: ['Clouds', 'Moving', 'Rare light?', 'Next', 'More details'] },
  /*
   * Batch SIMPLE-3, Section 3.1: fixed pills; the day is in the eyebrow. SIMPLE-7, S2.10 (mockup sky_A.png): the event
   * tabs keep no rows of their own, only More details; the light rows (the last the Moon, or the Fog, S1.2) are in it.
   */
  { id: 'sunrise', pill: /^Sunrise$/, rows: ['More details'], more: ['Blue hour', 'Color', 'Golden', 'Moon|Fog'] },
  { id: 'sunset', pill: /^Sunset$/, rows: ['More details'], more: ['Golden', 'Color', 'Blue hour', 'Moon|Fog'] },
  /* SIMPLE-7, S2.10 (mockup sky_night_A.png): no rows; the tiles. */
  { id: 'night', pill: /^Night$/, rows: [], tiles: ['dark', 'meteors', 'milkyway', 'full'] },
]
/* The rows match, "x?" a row that may be left out. */
const rowsMatch = (want, got) => {
  const need = want.filter((r) => !r.endsWith('?') || got.includes(r.slice(0, -1))).map((r) => r.replace(/\?$/, ''))
  return got.length === need.length && need.every((r, i) => r.split('|').includes(got[i]))
}

let problems = 0
let looked = 0
const fail = (why) => {
  console.log('      PROBLEM: ' + why)
  problems += 1
}

/* In the page: what the Sky page shows, and whether each part is on top at its own centre. */
const LOOK = `(() => {
  const root = document.querySelector('.tipage.spage')
  if (!root) return null
  const onTop = (el) => {
    if (!el) return false
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) return false
    const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2))
    const y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2))
    const t = document.elementFromPoint(x, y)
    return t !== null && (el.contains(t) || t.contains(el))
  }
  const box = (el) => { const r = el?.getBoundingClientRect(); return r ? { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) } : null }
  const foot = root.querySelector('.dpage__foot')
  const small = [...root.querySelectorAll('button, a')].filter((b) => { const r = b.getBoundingClientRect(); return r.height > 0 && r.height < 43.5 && !b.closest('.dhow') }).map((b) => (b.getAttribute('aria-label') || b.textContent || '').trim().slice(0, 30) + ' ' + Math.round(b.getBoundingClientRect().height))
  const rows = [...root.querySelectorAll('.tipage__row')]
  const snow = root.querySelector('.snow')
  const links = snow ? [...snow.querySelectorAll('a')] : []
  return {
    title: root.querySelector('.ppage__title')?.textContent ?? null,
    sub: root.querySelector('.ppage__sub')?.textContent ?? null,
    tabs: [...root.querySelectorAll('.tipage__tabs [role="tab"]')].map((b) => ({ t: b.textContent, on: b.getAttribute('aria-selected') === 'true' })),
    kind: root.className,
    eyebrow: root.querySelector('.tipage__eyebrow')?.textContent ?? null,
    value: root.querySelector('.tipage__value')?.textContent ?? null,
    dots: root.querySelector('.tipage__hero [data-sky-dots]')?.textContent ?? null,
    callStrip: [...root.querySelectorAll('[data-call-strip] li')].map((li) => li.textContent.replace(/\\s+/g, ' ').trim()),
    shared: root.querySelector('.tipage__value')?.getAttribute('data-shared') ?? null,
    line: root.querySelector('.tipage__sub')?.textContent ?? null,
    labels: rows.map((r) => r.querySelector('.tipage__label')?.textContent ?? r.querySelector('.tipage__morelabel')?.textContent),
    values: rows.map((r) => r.querySelector('.tipage__val')?.textContent?.trim() ?? null),
    actions: [...root.querySelectorAll('.tipage__btn')].map((b) => b.textContent),
    picture: !!root.querySelector('svg[data-sky-picture], .skypic__none'),
    scene: root.querySelector('[data-sky-scene]') === null ? null : { layers: root.querySelectorAll('[data-sky-scene] [data-layer]').length, ground: root.querySelectorAll('[data-sky-scene] [data-ground]').length, sentence: root.querySelector('[data-scene-sentence]')?.textContent ?? '' },
    camLinks: links.length,
    camLinksOut: links.every((a) => a.target === '_blank' && /noopener/.test(a.rel) && /^https:/.test(a.href)),
    camMedia: root.querySelectorAll('.snow img, .snow video, .snow iframe, .snow picture').length,
    camText: snow?.innerText ?? null,
    strip: root.querySelectorAll('.snight__day').length,
    full: [...root.querySelectorAll('.snight__day--full .snight__num')].map((e) => e.textContent),
    moon: !!root.querySelector('.snight__moon svg'),
    tiles: [...root.querySelectorAll('[data-sky-tile]')].map((e) => e.getAttribute('data-sky-tile')),
    lightTicks: [...root.querySelectorAll('[data-light-tick]')].map((e) => e.getAttribute('data-light-tick')),
    colorCard: root.querySelector('[data-color-card]')?.getAttribute('data-color-card') ?? null,
    colorMap: !!root.querySelector('[data-color-card] .bsky__map'),
    eventCams: [...root.querySelectorAll('[data-sky-tile="cams"] [data-event-cam]')].map((a) => { const b = a.querySelector('b'); const lh = b === null ? 0 : parseFloat(getComputedStyle(b).lineHeight) || parseFloat(getComputedStyle(b).fontSize) * 1.2; return { id: a.getAttribute('data-event-cam'), lines: b === null || lh === 0 ? 0 : Math.round(b.getBoundingClientRect().height / lh), right: Math.round(a.getBoundingClientRect().right) } }),
    camTile: root.querySelector('[data-sky-tile="cams"]')?.innerText ?? null,
    how: foot?.querySelector('.dpage__link')?.textContent ?? null,
    safety: foot?.querySelector('.dpage__safety')?.textContent ?? null,
    top: { back: onTop(root.querySelector('.ppage__back')), title: onTop(root.querySelector('.ppage__title')), firstRow: rows.length === 0 || rows[0].getBoundingClientRect().bottom > innerHeight - 60 || onTop(rows[0]), foot: onTop(foot?.querySelector('.dpage__link')) },
    boxes: { back: box(root.querySelector('.ppage__back')), foot: box(foot), body: box(root.querySelector('.ppage__body')), hero: box(root.querySelector('.tipage__hero')), moon: box(root.querySelector('.snight__moon')), value: box(root.querySelector('.tipage__value')), heroSub: box(root.querySelector('.tipage__sub')) },
    small,
    text: root.innerText,
    vh: innerHeight,
    docScrolls: document.documentElement.scrollWidth > innerWidth + 1,
    bodyWide: [...root.querySelectorAll('.ppage__body *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('[data-sideways]') && !(e.ownerSVGElement != null && e.ownerSVGElement.getBoundingClientRect().right <= innerWidth + 1)).map((e) => e.className).slice(0, 3),
  }
})()`

const browser = await webkit.launch()
try {
  for (const look of LOOKS) {
    console.log(`### ${look.key}`)
    const ctx = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: look.w, height: look.h }, serviceWorkers: 'block' })
    await ctx.route(OPEN_METEO, (r) => r.fulfill({ json: fakeAnswer(r.request().url(), NOW) }))
    /* The nearest station: KNTU, twelve minutes old, broken at 5,500 ft. */
    /* SIMPLE-8d-1e: the points lookup goes through this app's NOAA function (a POST to /api/noaa, { ask: 'points' }). */
    await ctx.route(/^https:\/\/api\.weather\.gov\/|\/api\/noaa$/, (r) => {
      const u = r.request().url()
      const noaa = /\/api\/noaa$/.test(u) ? (r.request().postDataJSON() ?? {}).ask : null
      if (noaa !== null && noaa !== 'points') return r.fallback()
      if (/\/points\//.test(u) || noaa === 'points') return r.fulfill({ json: { properties: { observationStations: `${NWS}/gridpoints/AKQ/90,60/stations` } } })
      if (/\/gridpoints\/.*\/stations$/.test(u)) return r.fulfill({ json: { features: [{ properties: { stationIdentifier: 'KNTU' } }] } })
      if (/\/stations\/KNTU\/observations\/latest/.test(u)) return r.fulfill({ json: OBS })
      return r.fulfill({ status: 503, body: 'not in this audit' })
    })
    await ctx.addInitScript(
      ([top, bottom, kept]) => {
        try {
          localStorage.setItem('scoutngo.skySteps.v1', kept)
          localStorage.setItem('scoutngo.landing.v1', 'true')
          localStorage.setItem('scoutngo.activities.v1', JSON.stringify(['surf', 'fish', 'shoot']))
        } catch {
          /* about:blank */
        }
        if (top > 0) {
          const add = () => {
            const s = document.createElement('style')
            s.textContent = `:root{--safe-top:${top}px!important;--safe-bottom:${bottom}px!important}`
            document.head.appendChild(s)
          }
          if (document.head) add()
          else document.addEventListener('DOMContentLoaded', add)
        }
        /* The test camera: a still sky gradient, or a refusal (window.__cam). */
        window.__cam = 'sky'
        Object.defineProperty(MediaDevices.prototype, 'getUserMedia', {
          configurable: true,
          writable: true,
          value: async () => {
            if (window.__cam === 'refuse') throw new DOMException('denied', 'NotAllowedError')
            const c = document.createElement('canvas')
            c.width = 480
            c.height = 640
            const g = c.getContext('2d')
            const paint = () => {
              const grad = g.createLinearGradient(0, 0, 0, 640)
              grad.addColorStop(0, '#41598a')
              grad.addColorStop(0.62, '#e0a07a')
              grad.addColorStop(0.62, '#2b3640')
              grad.addColorStop(1, '#202a30')
              g.fillStyle = grad
              g.fillRect(0, 0, 480, 640)
            }
            paint()
            setInterval(paint, 100)
            return c.captureStream(10)
          },
        })
        Object.defineProperty(MediaDevices.prototype, 'enumerateDevices', { configurable: true, writable: true, value: async () => [{ kind: 'videoinput', deviceId: 'back', label: 'Back Camera' }] })
      },
      [look.top, look.bottom, KEPT_STEPS],
    )
    const page = await ctx.newPage()
    await page.clock.install({ time: NOW })
    await page.clock.resume()
    const wait = (ms) => page.waitForTimeout(ms)
    const ev = (x) => page.evaluate(x)
    await page.goto(url.href)
    await wait(3000)
    await page.getByRole('button', { name: /^open$/i }).click({ timeout: 3000 }).catch(() => {})
    await page.getByText(/^(Open the map|Open ScoutNGo)$/).click({ timeout: 3000 }).catch(() => {})
    await goToStage(ev, wait, 'plan')
    await wait(2000)
    await setSheet(ev, wait, 'peek')
    await page.locator('.chip2[data-chip="cloud"]').first().tap({ timeout: 5000 }).catch(() => {})
    let l = null
    for (let i = 0; i < 40; i += 1) {
      await wait(500)
      l = await ev(LOOK)
      if (l !== null && l.labels.length > 0 && !/^…$/.test(l.value ?? '…')) break
    }
    if (l === null) {
      fail(`${look.key}: the map's Cloud chip opened no Sky page (.tipage.spage), so nothing was looked at`)
      await ctx.close()
      continue
    }
    /* The rule (Batch SIMPLE-5, C2): the next event's tab; at 10:30 AM that is the sunset. */
    const day = getTimes(new Date('2026-11-19T17:00:00Z'), SPOT.lat, SPOT.lon)
    console.log(`  sunrise ${day.sunrise.toISOString()} sunset ${day.sunset.toISOString()}; opened on ${JSON.stringify(l.tabs.find((t) => t.on)?.t)}`)
    if (l.tabs.map((t) => t.t).join('|') !== 'Now|Sunrise|Sunset|Night') fail(`${look.key}: the tabs read ${JSON.stringify(l.tabs.map((t) => t.t))}`)
    if (l.tabs[2]?.on !== true) fail(`${look.key}: at 10:30 AM the Sky page opened on ${JSON.stringify(l.tabs.find((t) => t.on)?.t)}, not Sunset (the next event)`)

    for (const tab of TABS) {
      {
        await page.locator('.tipage.spage .tipage__tabs [role="tab"]', { hasText: tab.pill }).first().tap({ timeout: 4000 }).catch(() => fail(`${look.key}: no ${tab.id} tab to tap`))
      }
      let t = null
      for (let i = 0; i < 30; i += 1) {
        await wait(400)
        t = await ev(LOOK)
        const ready = t !== null && t.tabs.find((x) => x.on)?.t !== undefined && tab.pill.test(t.tabs.find((x) => x.on).t) && t.value !== '…' && (tab.id !== 'now' || ((t.camText === null || !/Finding the cams/.test(t.camText)) && !/asking the station/.test(t.values?.[0] ?? '')))
        if (ready) break
      }
      if (t === null || !tab.pill.test(t.tabs.find((x) => x.on)?.t ?? '')) {
        fail(`${look.key}: the ${tab.id} tab did not open`)
        continue
      }
      looked += 1
      const k = `${look.key} ${tab.id}`
      console.log(`  ${tab.id}: ${JSON.stringify({ eyebrow: t.eyebrow, value: t.value, line: t.line, rows: t.labels, values: t.values, actions: t.actions, safety: t.safety })}`)
      await page.screenshot({ path: join(OUT, `sky-${tab.id}-${look.key}.png`) })
      if (t.title !== 'Sky') fail(`${k}: the title reads ${JSON.stringify(t.title)}`)
      if (!/^Chic.s Beach · now$/.test(t.sub ?? '')) fail(`${k}: the line under the title reads ${JSON.stringify(t.sub)}`)
      if (!rowsMatch(tab.rows, t.labels)) fail(`${k}: the rows are ${JSON.stringify(t.labels)}, not ${JSON.stringify(tab.rows)}`)
      if (t.how !== 'How we got this ›') fail(`${k}: the foot's left reads ${JSON.stringify(t.how)}`)
      /* SIMPLE-5 addendum 4, E4.4: "How we got this" shows its first 5 lines; "Read all" shows the rest. Once, on Now. */
      if (tab.id === 'now') {
        await page.locator('.spage .dpage__link', { hasText: 'How we got this' }).first().click({ timeout: 4000 }).catch(() => fail(`${k}: How we got this could not be opened`))
        await wait(400)
        const short = JSON.parse(await ev(`JSON.stringify((() => { const b = document.querySelector('.dhow__body'); if (!b) return null; const lh = parseFloat(getComputedStyle(b).lineHeight); return { short: b.hasAttribute('data-short'), lines: Math.round(b.getBoundingClientRect().height / lh * 10) / 10, more: b.scrollHeight > b.clientHeight + 1, all: !!document.querySelector('.dhow__all') } })())`))
        console.log(`  How we got this: ${JSON.stringify(short)}`)
        if (short === null || !short.short || short.lines > 5.2 || !short.more || !short.all) fail(`${k}: How we got this does not show its first 5 lines with "Read all" (${JSON.stringify(short)})`)
        else {
          await page.locator('.dhow__all').click({ timeout: 4000 }).catch(() => fail(`${k}: "Read all" could not be tapped`))
          await wait(300)
          const all = JSON.parse(await ev(`JSON.stringify({ short: !!document.querySelector('.dhow__body[data-short]'), button: !!document.querySelector('.dhow__all'), text: document.querySelector('.dhow__body')?.textContent.length ?? 0 })`))
          if (all.short || all.button) fail(`${k}: "Read all" did not show the rest (${JSON.stringify(all)})`)
        }
        await page.locator('.dhow__x').click({ timeout: 4000 }).catch(() => undefined)
        await wait(300)
      }
      if (t.safety === null || t.safety.trim() === '') fail(`${k}: no safety line at the foot`)
      if (/\bsafe\b|\ball clear\b|\bclear to\b|\bclear of\b/i.test(t.text)) fail(`${k}: the page says safe or clear`)
      for (const [part, on] of Object.entries(t.top)) if (!on) fail(`${k}: the ${part} is covered`)
      for (const s of t.small) fail(`${k}: a target under 44 px: ${s}`)
      if (t.docScrolls || t.bodyWide.length > 0) fail(`${k}: something runs past the right edge ${JSON.stringify(t.bodyWide)}`)
      const b = t.boxes
      if (b.foot !== null && b.foot.bottom > t.vh - look.bottom + 1) fail(`${k}: the foot ends at ${b.foot.bottom}, under the home bar`)
      if (b.back !== null && b.back.top < look.top) fail(`${k}: the back button starts at ${b.back.top}, under the status bar`)
      if (b.body !== null && b.foot !== null && b.body.bottom > b.foot.top + 1) fail(`${k}: the body runs under the foot`)
      if (tab.id === 'now') {
        if (t.value === null || t.value === '—') fail(`${k}: Now's big value is ${JSON.stringify(t.value)} with a fresh station report`)
        /* SIMPLE-8, 3.4 leftovers (10 Dec): the station by its name, "Oceana airport", never its bare id "KNTU". */
        if (!/^Broken 5,500 ft Oceana airport · \d+ min$/.test(t.values[0] ?? '')) fail(`${k}: the Clouds row reads ${JSON.stringify(t.values[0])}, not the station's deck, by its name, and its age`)
        if (/\b(?:[KP][A-Z]{3}|\d{5})\b/.test(t.values[0] ?? '')) fail(`${k}: the Clouds row says a station's bare id: ${JSON.stringify(t.values[0])}`)
        const nextAt = t.labels.indexOf('Next')
        if (!/^(Sunset|Sunrise) \d{1,2}:\d\d [AP]M/.test(t.values[nextAt] ?? '')) fail(`${k}: the Next row reads ${JSON.stringify(t.values[nextAt])}`)
        if (t.camLinks === 0 && !/No sky cam/.test(t.camText ?? '')) fail(`${k}: no cams and no words saying so`)
        if (!t.camLinksOut) fail(`${k}: a cam opens other than as a link out to its owner`)
        if (t.camMedia !== 0) fail(`${k}: ${t.camMedia} cam picture(s) loaded by the app; every cam today is link-out only`)
        if (look.key === '390x844') {
          const before = t.camLinks
          const toggled = await page.locator('.snow__showall').first().tap({ timeout: 2000 }).then(() => true, () => false)
          if (toggled) {
            await wait(400)
            const after = await ev(LOOK)
            console.log(`  Show all: ${before} links, then ${after.camLinks}`)
            if (after.camLinks <= before) fail(`${k}: "Show all" showed no road-only cams`)
            await page.screenshot({ path: join(OUT, `sky-now-all-${look.key}.png`) })
            await page.locator('.snow__showall').first().tap()
          }
        }
      }
      if (tab.id === 'sunset' || tab.id === 'sunrise') {
        /* SIMPLE-7, S2.10: the card, The light and the four tiles on the page; then More details opened, and what moved there read. */
        if (t.colorCard === null) fail(`${k}: no Color tonight card`)
        /* SIMPLE-8, 1.4 and 4.4: the map IS the card, never the sentence it said without one. */
        if (!t.colorMap) fail(`${k}: the Color card has no map (data-color-card=${JSON.stringify(t.colorCard)})`)
        if (/read when you open it/.test(t.text)) fail(`${k}: the Color card says "the area's cloud is read when you open it"`)
        /* SIMPLE-8, 1.4: the cams facing this event's sun within 60°. At Chic's Beach the beach cams face the sea, east: the sunrise's, never the sunset's. */
        console.log(`  ${tab.id} cams: ${JSON.stringify(t.eventCams)} · ${JSON.stringify(t.camTile)}`)
        if (tab.id === 'sunrise' && t.eventCams.length === 0) fail(`${k}: no cam facing the sunrise (${JSON.stringify(t.camTile)})`)
        if (tab.id === 'sunset' && t.eventCams.length > 0) fail(`${k}: cams facing the sea offered for the sunset: ${JSON.stringify(t.eventCams.map((c) => c.id))}`)
        /* SIMPLE-8, 4.4: one line per cam (its name, the arrow), never wrapped into columns. */
        for (const c of t.eventCams) if (c.lines !== 1 || c.right > look.w) fail(`${k}: the cam ${c.id} is not one line inside the screen (${JSON.stringify(c)})`)
        /* The card and the tiles, for the contact sheet (SIMPLE-8, 1.4 and 4.4). */
        for (const [part, sel] of [['card', '[data-color-card]'], ['tiles', '[data-sky-tile="cams"]']]) {
          await page.locator(`.tipage.spage ${sel}`).first().scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {})
          await wait(300)
          await page.screenshot({ path: join(OUT, `sky-${tab.id}-${part}-${look.key}.png`) })
        }
        /*
         * SIMPLE-8, 1.4: the card's door opens Color tonight on the card's own event (the answer the card read, one
         * asking between them, src/lib/useBestSky.ts askBestSky), at 390 x 844 and installed: its line names this tab's event.
         */
        if (look.key === '390x844' || look.key === 'standalone') {
          const door = await page.locator('.tipage.spage [data-color-open]').first().tap({ timeout: 4000 }).then(() => true, () => false)
          if (!door) fail(`${k}: the Color card's door could not be tapped`)
          else {
            await wait(2500)
            const bs = JSON.parse(await ev(`JSON.stringify({ open: !!document.querySelector('.bsky'), title: document.querySelector('.bsky .ppage__title')?.textContent ?? null, sub: document.querySelector('.bsky .ppage__sub')?.textContent ?? null, pages: document.querySelectorAll('.bsky .bsky__page').length, dots: document.querySelectorAll('.bsky__dots [role=tab]').length })`))
            console.log(`  ${tab.id} card → Color tonight: ${JSON.stringify(bs)}`)
            await page.screenshot({ path: join(OUT, `bestsky-from-${tab.id}-${look.key}.png`) })
            if (!bs.open) fail(`${k}: the Color card's door opened no Color tonight`)
            else {
              if (!new RegExp(`^${tab.id} \\d+:\\d\\d [AP]M$`).test(bs.sub ?? '')) fail(`${k}: Color tonight opened from the ${tab.id} card reads ${JSON.stringify([bs.title, bs.sub])}, not the ${tab.id}`)
              if (bs.pages !== bs.dots) fail(`${k}: Color tonight has ${bs.pages} pages for ${bs.dots} dots`)
              await page.locator('.bsky .ppage__back').first().tap({ timeout: 4000 }).catch(() => fail(`${k}: no Back on Color tonight`))
              await wait(800)
              if (await ev(`!!document.querySelector('.bsky')`)) fail(`${k}: Back left Color tonight open`)
            }
          }
        }
        /*
         * SIMPLE-8d-2c 2.5 (truth 22 Dec: "Better at Ft Story 9 mi NE · Good" cut off by the footer). Scrolled to the
         * end, every line of the page, the "Better at" door included when it shows, ends inside the body, above the
         * foot, and no card is squashed shorter than its own content.
         */
        await ev(`(() => { const b = document.querySelector('.tipage.spage .ppage__body'); if (b) b.scrollTop = b.scrollHeight })()`)
        await wait(300)
        const end = JSON.parse(await ev(`JSON.stringify((() => {
          const root = document.querySelector('.tipage.spage')
          const body = root?.querySelector('.ppage__body')
          const foot = root?.querySelector('.ppage__foot')
          if (!body) return null
          const bb = body.getBoundingClientRect()
          const ft = foot ? foot.getBoundingClientRect().top : bb.bottom
          const swipe = body.querySelector('.tipage__swipe') ?? body
          const kids = [...swipe.children].filter((e) => e.getBoundingClientRect().height > 0)
          const last = kids[kids.length - 1]
          const better = root.querySelector('[data-better-at]')
          const br = better?.getBoundingClientRect() ?? null
          return {
            lastBottom: last ? Math.round(last.getBoundingClientRect().bottom) : null,
            bodyBottom: Math.round(bb.bottom),
            footTop: Math.round(ft),
            squashed: kids.filter((e) => e.scrollHeight > e.clientHeight + 1 && getComputedStyle(e).overflowY !== 'visible').map((e) => e.className),
            better: br === null ? null : { text: better.textContent, top: Math.round(br.top), bottom: Math.round(br.bottom), clipped: better.scrollHeight > better.clientHeight + 1 },
          }
        })())`))
        console.log(`  ${tab.id} at the end of the scroll: ${JSON.stringify(end)}`)
        if (end === null) fail(`${k}: no page body to scroll`)
        else {
          if (end.lastBottom !== null && end.lastBottom > Math.min(end.bodyBottom, end.footTop) + 1) fail(`${k}: the page's last line ends at ${end.lastBottom}, under the foot (${end.footTop})`)
          if (end.squashed.length > 0) fail(`${k}: cut short of their own content: ${JSON.stringify(end.squashed)}`)
          if (end.better !== null) {
            await page.locator('.tipage.spage [data-better-at]').first().scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {})
            await wait(200)
            const bt = JSON.parse(await ev(`JSON.stringify((() => { const e = document.querySelector('.tipage.spage [data-better-at]'); const f = document.querySelector('.tipage.spage .ppage__foot'); const r = e.getBoundingClientRect(); return { bottom: Math.round(r.bottom), footTop: f ? Math.round(f.getBoundingClientRect().top) : null, clipped: e.scrollHeight > e.clientHeight + 1 } })())`))
            if (bt.clipped || (bt.footTop !== null && bt.bottom > bt.footTop + 1)) fail(`${k}: "${end.better.text}" is cut off by the foot (${JSON.stringify(bt)})`)
          }
        }
        await ev(`document.querySelector('.tipage.spage .ppage__body')?.scrollTo({ top: 0 })`)
        await wait(200)
        const wantTicks = tab.id === 'sunset' ? 'golden|sunset|blue|dark' : 'blue|glow|sunrise|golden ends'
        if (t.lightTicks.join('|') !== wantTicks) fail(`${k}: The light reads ${JSON.stringify(t.lightTicks)}, not ${wantTicks}`)
        /* SIMPLE-8, 1.4: Call today only from two kept calls (the seeded two hours and now, on Sunset; none on Sunrise); the why only with something to say why with (4.4). */
        const wantTiles = [...(t.tiles.includes('why') ? ['why'] : []), ...(tab.id === 'sunset' && t.dots !== null ? ['call'] : []), 'moon', 'cams']
        if (t.tiles.join('|') !== wantTiles.join('|')) fail(`${k}: the tiles are ${JSON.stringify(t.tiles)}, not ${JSON.stringify(wantTiles)}`)
        if (t.scene !== null) fail(`${k}: the drawing is on the page; it belongs in More details`)
        const actions = t.actions
        await page.locator('.tipage.spage .tipage__more').first().tap({ timeout: 4000 }).catch(() => fail(`${k}: no More details`))
        await wait(700)
        const opened = await ev(LOOK)
        t = { ...opened, labels: opened.labels.slice(1), values: opened.values.slice(1), actions }
        if (!rowsMatch(tab.more, t.labels)) fail(`${k}: More details' rows are ${JSON.stringify(t.labels)}, not ${JSON.stringify(tab.more)}`)
        /* Batch SIMPLE-6, H12: the call on the 5-step scale, its word and five dots filled to the step (src/core/skyStep.ts). */
        if (!/^(Flat|A little|Some color|Good|Fire|No call yet)$/.test(t.value ?? '')) fail(`${k}: the call reads ${JSON.stringify(t.value)}`)
        const stepOf = { Flat: 1, 'A little': 2, 'Some color': 3, Good: 4, Fire: 5 }[t.value ?? ''] ?? null
        if (stepOf !== null && t.dots !== '●'.repeat(stepOf) + '○'.repeat(5 - stepOf)) fail(`${k}: the call reads ${JSON.stringify(t.value)} and its dots ${JSON.stringify(t.dots)}`)
        /* H12: how the call moved, only from the steps kept on the phone: the two seeded hours and now on Sunset; none on Sunrise. */
        const wantStrip = tab.id === 'sunset' && t.dots !== null ? ['8a ●●●○○', '9a ●●○○○', `now ${t.dots}`] : []
        if (JSON.stringify(t.callStrip) !== JSON.stringify(wantStrip)) fail(`${k}: the call's strip reads ${JSON.stringify(t.callStrip)}, not ${JSON.stringify(wantStrip)}`)
        /* And the app keeps what it shows: a mark for the sunset at the step on screen, made in this run (the seeded two are before NOW). */
        if (tab.id === 'sunset' && stepOf !== null) {
          const kept = await ev(`JSON.parse(localStorage.getItem('scoutngo.skySteps.v1') ?? '{}')`)
          const marks = kept[`${SPOT.lat.toFixed(3)},${SPOT.lon.toFixed(3)}|sunset|${SUNSET_MS}`]?.marks ?? []
          if (!marks.some((m) => m.at >= NOW.getTime() && m.step === stepOf)) fail(`${k}: the step shown (${stepOf}) was not kept on the phone: ${JSON.stringify(marks)}`)
        }
        if (!t.picture) fail(`${k}: no drawn sky and no words saying why`)
        /* The eyebrow says the event's day, the pill never does (S3.1). */
        if (!/^(Tonight|This morning|Tomorrow AM|Tomorrow PM|[A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2}) · (Sunset|Sunrise) \d{1,2}:\d\d [AP]M$/.test(t.eyebrow ?? '')) fail(`${k}: the eyebrow reads ${JSON.stringify(t.eyebrow)}, not the day and the event`)
        /* The scene (S3.2): drawn, with its ground along the horizon and one sentence; no "high cirrus" or km under a feet user. */
        if (t.scene === null) fail(`${k}: no sky scene ([data-sky-scene])`)
        else {
          if (t.scene.ground === 0) fail(`${k}: the scene has no water or land along the horizon`)
          /* SIMPLE-8, 4.4: no why line (and no Why tile) when nothing could say why. */
          if (!(t.scene.sentence === '' && !t.tiles.includes('why')) && !/\.$/.test(t.scene.sentence.trim())) fail(`${k}: the scene's sentence reads ${JSON.stringify(t.scene.sentence)}`)
        }
        if (/high cirrus|\d km\b/.test(t.text)) fail(`${k}: a layer named by the models' band or in km: ${JSON.stringify(/.{0,30}(high cirrus|\d km\b).{0,30}/.exec(t.text)?.[0])}`)
        if (!/^(Golden|Blue hour)/.test(t.values[0] ?? '') && !/\d:\d\d [AP]M–\d/.test(t.values[0] ?? '')) fail(`${k}: the first light row reads ${JSON.stringify(t.values[0])}`)
        if (t.labels[3] === 'Moon' && !/^\d+% · (up|down)/.test(t.values[3] ?? '')) fail(`${k}: the Moon row reads ${JSON.stringify(t.values[3])}`)
        if (t.labels[3] === 'Fog' && !/^(Likely|Possible)/.test(t.values[3] ?? '')) fail(`${k}: the Fog row reads ${JSON.stringify(t.values[3])}`)
        if (JSON.stringify(t.actions) !== JSON.stringify(['Viewfinder ›'])) fail(`${k}: the buttons are ${JSON.stringify(t.actions)}`)
        /* Closed again, so the page is as the next step expects it. */
        await page.locator('.tipage.spage .tipage__more').first().tap({ timeout: 4000 }).catch(() => {})
        await wait(400)
      }
      if (tab.id === 'night') {
        if (!/^(Darkest sky|Dark sky|Moonlit sky|Bright moon)$/.test(t.value ?? '')) fail(`${k}: Night's answer reads ${JSON.stringify(t.value)}`)
        if (!/(New moon|Full moon|Moon \d{1,3}% lit)/.test(t.line ?? '') || !/(dark after \d{1,2}:\d\d [AP]M|dark now|never fully dark tonight)/.test(t.line ?? '')) fail(`${k}: Night's line reads ${JSON.stringify(t.line)}`)
        if (t.tiles.join('|') !== tab.tiles.join('|')) fail(`${k}: Night's tiles are ${JSON.stringify(t.tiles)}`)
        if (t.strip !== 14) fail(`${k}: ${t.strip} nights in the strip, not 14`)
        if (!t.full.includes('24')) fail(`${k}: FULL is not on the 24th (${JSON.stringify(t.full)})`)
        const m = b.moon
        if (m !== null && b.value !== null && m.left < b.value.right - 2 && m.top < b.value.bottom && m.bottom > b.value.top) fail(`${k}: the moon drawing sits over the big value`)
        if (m !== null && b.heroSub !== null && m.left < b.heroSub.right - 2 && m.top < b.heroSub.bottom && m.bottom > b.heroSub.top) fail(`${k}: the moon drawing sits over the line under the value`)
      }
    }

    /* The Viewfinder, from Sunset: the camera with the guides, then refused: the compass-only view. */
    await page.locator('.tipage.spage .tipage__tabs [role="tab"]', { hasText: /^Sunset$/ }).first().tap().catch(() => {})
    await wait(600)
    const vfOpened = await page.locator('.tipage.spage .tipage__btn', { hasText: 'Viewfinder' }).first().tap({ timeout: 4000 }).then(() => true, () => false)
    if (!vfOpened) fail(`${look.key}: no Viewfinder button on Sunset`)
    else {
      await wait(800)
      await page.getByRole('button', { name: /Open the camera/ }).tap({ timeout: 4000 }).catch(() => fail(`${look.key}: the Viewfinder did not offer to open the camera`))
      await wait(800)
      /* Upright, facing the sunset. */
      const az = getPosition(day.sunset, SPOT.lat, SPOT.lon).azimuth
      await ev(`window.dispatchEvent(Object.assign(new Event('deviceorientation'), { alpha: 0, beta: 92, gamma: 0, webkitCompassHeading: ${az} }))`)
      await wait(800)
      const VF = `(() => { const v = document.querySelector('.vf'); if (!v) return null; const r = (e) => { const b = e?.getBoundingClientRect(); return b ? { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height) } : null }; return { compass: v.querySelector('.vf__cnow')?.textContent ?? null, chips: [...v.querySelectorAll('.vf__pick')].map((b) => b.textContent), head: v.querySelector('.vf__head')?.textContent ?? null, dots: v.querySelectorAll('[data-sun-dot]').length, compassOnly: !!v.querySelector('[data-compass-only]'), video: !!v.querySelector('video'), retry: [...v.querySelectorAll('button')].filter((b) => b.textContent.trim() === 'Retry').length, strip: r(v.querySelector('.vf__compass')), bar: r(v.querySelector('.vf__bar')), text: v.innerText } })()`
      const live = await ev(VF)
      console.log(`  viewfinder: ${JSON.stringify({ ...live, text: undefined })}`)
      await page.screenshot({ path: join(OUT, `vf-live-${look.key}.png`) })
      if (live === null) fail(`${look.key}: the Viewfinder did not open`)
      else {
        looked += 1
        if (!/^▼ \d{1,3}° [NESW]{1,3}$/.test(live.compass ?? '')) fail(`${look.key}: the compass strip reads ${JSON.stringify(live.compass)}`)
        if (live.chips.join('|') !== 'Sun|Moon|Milky Way') fail(`${look.key}: the chips are ${JSON.stringify(live.chips)}`)
        if (!/^(Sun sets|Sun rises|Moon rises) (right there )?at \d{1,2}:\d\d [AP]M/.test(live.head ?? '')) fail(`${look.key}: the event's line reads ${JSON.stringify(live.head)}`)
        if (live.dots === 0) fail(`${look.key}: no sun dots on the picture facing the sunset`)
        if (live.strip !== null && live.strip.top < look.top) fail(`${look.key}: the compass strip is under the status bar`)
        if (live.bar !== null && live.bar.h > look.h / 4 + 40) fail(`${look.key}: the controls take ${live.bar.h} px`)
      }
      await page.locator('button[aria-label="Close the viewfinder"]').tap().catch(() => {})
      await wait(500)
      await ev(`window.__cam = 'refuse'`)
      await page.locator('.tipage.spage .tipage__btn', { hasText: 'Viewfinder' }).first().tap({ timeout: 4000 }).catch(() => {})
      await wait(600)
      await page.getByRole('button', { name: /Open the camera/ }).tap({ timeout: 4000 }).catch(() => {})
      await wait(800)
      const refused = await ev(VF)
      console.log(`  refused: ${JSON.stringify({ ...refused, text: undefined })}`)
      await page.screenshot({ path: join(OUT, `vf-compass-${look.key}.png`) })
      if (refused === null || !refused.compassOnly) fail(`${look.key}: a refused camera is not the compass-only view`)
      else {
        if (refused.video) fail(`${look.key}: the compass-only view still has a video element`)
        if (!/Camera access was not allowed/.test(refused.text) || refused.retry !== 1) fail(`${look.key}: the refusal is not one line with Retry`)
        if (refused.compass === null) fail(`${look.key}: the compass-only view has no compass strip`)
      }
      await page.locator('button[aria-label="Close the viewfinder"]').tap().catch(() => {})
      await wait(400)
    }
    /*
     * Batch SIMPLE-4, Section 5.8: More details on Tonight is one short section on the same page (best window, the
     * colour bar, three why lines); the Sky color page is only its "Forecast details ›", with the setting on.
     */
    if (look.key === '390x844') {
      await page.locator('.tipage.spage .tipage__more').first().tap({ timeout: 4000 }).catch(() => fail('no More details on Tonight'))
      await wait(1500)
      const more = await ev(`(() => { const m = document.querySelector('.tipage.spage [data-sky-more]'); return m === null ? null : { why: [...m.querySelectorAll('.spage__morewhy li')].map((l) => l.textContent), win: m.querySelector('.spage__morewin')?.textContent ?? null, fire: !!document.querySelector('.fire'), link: !!m.querySelector('[data-forecast-details]') } })()`)
      if (more === null) fail('More details on Tonight did not open its section on the page ([data-sky-more])')
      else {
        if (more.fire) fail('More details on Tonight left the page for the Sky color page')
        if (more.why.length !== 3 || !/^Deck/.test(more.why[0]) || !/^Gap toward the sun/.test(more.why[1]) || !/^Station now/.test(more.why[2])) fail(`More details' why lines are ${JSON.stringify(more.why)}`)
        if (more.win === null || more.win === '') fail('More details has no best window line')
        if (more.link) fail('"Forecast details ›" shown with Settings › Show forecast details off')
      }
    }
    await ctx.close()
    watchdog.note(look.key)
  }
} finally {
  await browser.close()
}
watchdog.stop()
if (looked === 0) {
  console.log('=== SKY PAGE AUDIT ABORTED: nothing was looked at ===')
  process.exit(2)
}
console.log(`  looked at ${looked} tabs and viewfinders in ${LOOKS.length} sizes; screenshots: ${OUT}`)
console.log(`\n=== SKY PAGE PROBLEMS: ${problems} ===`)
process.exit(problems === 0 ? 0 : 1)
