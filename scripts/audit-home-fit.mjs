/*
 * THE HOME NEVER SCROLLS, AND NOTHING ON IT IS COVERED (Batch Polish,
 * Section 3; Batch SIMPLE-2, Section 2: the tile home, boards Home_P_*).
 *
 * Usage:  node scripts/audit-home-fit.mjs [outDir]
 * Exits:  0 clean; 1 the home scrolls, something on it runs below the screen
 *         or under the status bar or the home bar, a part is covered or its
 *         words are cut, in any look; 2 it could not look.
 *
 * The home opened as a phone opens it (the spot saved, a bare launch), the
 * gate's fixtures behind it, at 390 x 844, 390 x 664 (Safari's bars up) and
 * 412 x 915, each in a browser tab and as the home-screen app (the notch and
 * the home bar, 47 and 34 px), and at the largest text (the root font at
 * 125%) 390 x 844 and 390 x 664, tab and home-screen app, each with every persona (Surf, Shoot, Fish, Drone, Just
 * weather) and none picked. Checked, as positives (docs/failure-modes.md B, C):
 *
 *   - the parts are there: the spot (the persona pill only as "Pick yours", SIMPLE-8), the Weather tile, five
 *     tiles (Sky Drone Wind Tide Surf, src/core/homeTiles.ts HOME_ORDER), the
 *     same for every persona, the Surf one wide, the dock with
 *     Map and Menu and nothing else
 *   - nothing scrolls (the home and every box in it); SIMPLE-8c, decision 8:
 *     at the largest text the tiles are one to a row, full width, and the
 *     body under the header may scroll to them (every part in it is scrolled
 *     to and checked there); at the default text never one to a row
 *   - every part on screen, inside the safe area, and on top at its own
 *     centre (elementFromPoint is the part or inside it)
 *   - no words cut: a value, line or label wider than its box, or below its
 *     tile's foot (an hour scrolled out of the weather strip is not cut: it
 *     is off the strip's glass, and is read when on it)
 *   - Batch SIMPLE-3, Section 2.5: the weather strip holds 48 hours, shows
 *     six whole slots of one width, scrolls sideways and not up and down;
 *     once per look, a sideways wheel moves it and it lands on an hour, and
 *     a tap on an hour opens the Weather page at that hour
 *   - Addendum 6, G6: every tile with a value draws its picture (12 px or
 *     more of it on screen) in every look, the advisory + fog ones too
 *   - Addendum 6, G5: with an NWS advisory that starts later and fog
 *     possible (both from fixtures, routed in the audit), at 390 x 844 tab
 *     and home screen: one alert strip of at most two lines, the advisory
 *     with its window in amber, the fog in it and no fog card, the tiles
 *     above the fold, and a tap opens the NWS text
 */
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, devices, webkit } from './gate/playwright.mjs'
import { ensureApp, findChrome, guardAudit, startWatchdog, APP_ORIGIN } from './preflight.mjs'
import { OPEN_METEO, fakeAnswer } from './openMeteoFake.mjs'

guardAudit('home-fit')
const watchdog = startWatchdog('home-fit', 1_200_000)
const OUT = process.argv[2] ?? join(process.env.SCOUTNGO_OUT ?? tmpdir(), 'home-fit')
mkdirSync(OUT, { recursive: true })
await ensureApp()

const SPOT = { at: { lat: 36.8435575, lon: -75.9713104 }, name: { key: 'x', name: 'Virginia Beach Fishing Pier' }, shootKind: 'sunset', platform: 'both', reachMeters: 2000 }
const LOOKS = [
  ['iPhone tab 390x844', 'webkit', { width: 390, height: 844 }, { top: 0, bottom: 0 }, 1],
  ['iPhone tab with bars 390x664', 'webkit', { width: 390, height: 664 }, { top: 0, bottom: 0 }, 1],
  ['Android 412x915', 'chromium', { width: 412, height: 915 }, { top: 0, bottom: 0 }, 1],
  ['iPhone home screen 390x844', 'webkit', { width: 390, height: 844 }, { top: 47, bottom: 34 }, 1],
  ['iPhone home screen 390x664', 'webkit', { width: 390, height: 664 }, { top: 47, bottom: 34 }, 1],
  ['home screen 412x915', 'chromium', { width: 412, height: 915 }, { top: 47, bottom: 34 }, 1],
  ['iPhone tab, largest text', 'webkit', { width: 390, height: 844 }, { top: 0, bottom: 0 }, 1.25],
  /*
   * SIMPLE-8c, decision 8 (11 Dec): the home-screen app at the largest text is back, and the short tab with it.
   * Two to a row there, the Sky and Tide tiles drew no picture and their time words ran 16 px past it, and at
   * 390 x 664 the Drone tile's picture was 9 px with its time words 7 px cut. Now at the largest text the tiles
   * are one to a row, full width (src/core/homeColumns.ts), and the body under the header scrolls to them.
   */
  ['iPhone tab with bars 390x664, largest text', 'webkit', { width: 390, height: 664 }, { top: 0, bottom: 0 }, 1.25],
  ['iPhone home screen 390x844, largest text', 'webkit', { width: 390, height: 844 }, { top: 47, bottom: 34 }, 1.25],
  ['iPhone home screen 390x664, largest text', 'webkit', { width: 390, height: 664 }, { top: 47, bottom: 34 }, 1.25],
  /*
   * SIMPLE-8d-2, 5 (14 Dec, "Home on a small phone: nothing clipped"): the iPhone SE (375 x 667, a 20 px status
   * bar and no home bar as the home-screen app) and the smallest phone (320 x 568). 320 px is 20 rem, one tile
   * to a row at the default text (src/core/homeColumns.ts ONE_COLUMN_MAX_REM 21), the body scrolling to them.
   */
  ['small phone tab 375x667', 'webkit', { width: 375, height: 667 }, { top: 0, bottom: 0 }, 1],
  ['small phone home screen 375x667', 'webkit', { width: 375, height: 667 }, { top: 20, bottom: 0 }, 1],
  ['smallest phone tab 320x568', 'webkit', { width: 320, height: 568 }, { top: 0, bottom: 0 }, 1],
  ['smallest phone home screen 320x568', 'webkit', { width: 320, height: 568 }, { top: 20, bottom: 0 }, 1],
]
/* src/core/homeColumns.ts homeOneColumn, the same sum: one tile to a row when the screen is 21 rem or narrower. */
const oneColumn = (width, scale) => width / (16 * scale) <= 21
/* Batch SIMPLE-5, Section 2: five tiles under the Weather one, the same for every persona (Fish is off: src/config/flags.ts HOME_FISH_TILE). The persona is one answer (src/lib/persona.ts), null is "Not now"; the order each must draw: */
const FIVE = 'sky drone wind tide surf'
const PICKS = [
  ['Surf', 'surf', FIVE],
  ['Shoot', 'shoot', FIVE],
  ['Fish', 'fish', FIVE],
  ['Drone', 'drone', FIVE],
  ['not picked', null, FIVE],
  /* Batch SIMPLE-6, H4.3: picks kept in the new store; only the tiles picked. "Just weather" (the old key's 'weather') is the Weather page as the home: its own look below. */
  ['Drone + Weather', { picks: ['drone'], tiles: ['drone', 'wind'] }, 'drone wind'],
  ['Shoot + Surf', { picks: ['shoot', 'surf'], tiles: ['sky', 'surf', 'tide', 'wind'] }, 'sky surf tide wind'],
]
/* Two clocks on 2 Nov in the fixtures' week: mid-morning, and 3 PM with the sunset coming (a moment card more likely). */
const CLOCKS = ['2026-11-02T15:30:00Z', '2026-11-02T20:00:00Z']
/*
 * SIMPLE-8d-2c, 6.2: a full moon rising near sunset (Tue 24 Nov, 3:30 PM EST: it rises 4:38 PM ENE, 12 min
 * before the sunset), on the small phone, Surf picked, tab and home screen: the card says the full moon headline
 * (src/core/fullMoonHeadline.ts) and nothing is cut. The fixtures' forecast is the fixture week's; here
 * Open-Meteo's fake answers for this clock's days, routed in the look.
 */
const MOON_CLOCK = '2026-11-24T20:30:00Z'
let fullMoonLooks = 0

let problems = 0
let looked = 0
let moments = 0
let strips = 0
let taps = 0
/* Addendum 6, G5: the advisory + fog looks read. */
let alertLooks = 0
const swiped = new Set()
/*
 * Addendum 6, G6 (6 Dec 9:17, a fresh install: the five tiles had no mini
 * charts or arrows). The pictures were drawn and then hidden: a tile shorter
 * than its words and a picture dropped the picture (the 5.5rem container
 * rule), and the alert line with the fog card took that height at 390 x 664.
 * Every tile with a value draws its picture, 12 px or more of it on screen.
 */
let pictured = 0
/* SIMPLE-8c, 0: tiles whose time words were read for a cut. */
let ticksRead = 0
/* SIMPLE-8c, decision 8: largest-text looks read (one tile to a row). */
let largeLooks = 0
const checkPics = (name, m) => {
  const missing = (m.pics ?? []).filter((p) => !p.shown && p.value.trim() !== '' && p.value !== '—' && !/Didn't load|None here/.test(p.value))
  for (const p of missing) fail(`${name}: the ${p.k} tile says "${p.value}" and draws no picture (tile ${p.tile} px, content ${p.box} px)`)
  /*
   * Addendum 5, F6 (6 Dec 8:59 AM, Sandbridge: the Surf tile's "now" and "7p"
   * were gone). A picture under 48 px dropped its time words (the
   * hpic__ticks container rule, a548072), and the advisory and fog lines
   * left the tiles that short. The chart keeps its axis (D1): a Surf tile
   * that draws its bars shows "now" and its last hour. SIMPLE-5 D1.1: the bars are the next daylight run, so
   * the first word is "now", or the run's day and hour ("Sun 7a") when it starts tomorrow.
   */
  /* SIMPLE-8d-2, 3: on the Surf home the tile's picture is the week: seven whole days, each a 44 px target, no word cut. */
  for (const p of m.pics ?? []) if (p.k === 'surf' && (p.days ?? []).length > 0 && ((p.days ?? []).length !== 7 || p.days.some((d) => !d.whole || !d.words))) fail(`${name}: the Surf tile's week strip is not seven whole days (${JSON.stringify(p.days)})`)
  for (const p of m.pics ?? []) if (p.k === 'surf' && (p.days ?? []).length === 0 && p.shown && ((!(p.ticks ?? []).includes('now') && !/^[A-Z][a-z]{2} /.test((p.ticks ?? [])[0] ?? '')) || (p.ticks ?? []).length < 2)) fail(`${name}: the Surf tile draws its bars without its time words (shown: ${JSON.stringify(p.ticks ?? [])}; picture ${p.h} px)`)
  /* SIMPLE-8c, 0 (the Drone tile's "7p" cut at its foot, 390 x 844 home screen at the largest text): a time word shown is whole, inside its picture; a picture too short for them drops them (src/styles/home-tiles.css). */
  for (const p of m.pics ?? []) for (const w of p.cutTicks ?? []) fail(`${name}: the ${p.k} tile's time word "${w}" past its picture's edge: cut`)
  ticksRead += (m.pics ?? []).length
  if ((m.pics ?? []).length > 0 && missing.length === 0) pictured += 1
  return `pictures: ${(m.pics ?? []).map((p) => `${p.k} ${p.shown ? `${p.h}` : 'NONE'}/${p.box} px${p.k === 'surf' ? ((p.days ?? []).length > 0 ? ` [week ${p.days.filter((d) => d.whole).length}/7]` : ` [${(p.ticks ?? []).join(' ')}]`) : ''}`).join(' · ')}`
}
const fail = (why) => {
  console.log('      PROBLEM: ' + why)
  problems += 1
}

const MEASURE = (top, bottom) => `JSON.stringify((() => {
  const home = document.querySelector('.home.homep')
  if (!home) return { missing: true }
  const cls = (e) => (e.getAttribute('class') ?? e.tagName).split(' ')[0]
  const vertical = (e) => { const s = getComputedStyle(e); return /(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 1 }
  /* SIMPLE-8c, decision 8: at the largest text the tiles are one to a row and the body under the header scrolls to them; every part in it is scrolled to and looked at there. */
  const one = home.dataset.columns === 'one'
  const body = home.querySelector('.homep__body')
  const scrolls = [home, ...home.querySelectorAll('*')].filter(vertical).filter((e) => !(one && e === body)).map((e) => cls(e) + ' ' + e.scrollHeight + '/' + e.clientHeight)
  const page = document.scrollingElement
  if (page && page.scrollHeight > page.clientHeight + 1) scrolls.push('the page ' + page.scrollHeight + '/' + page.clientHeight)
  const parts = [...home.querySelectorAll('.homep__spot, .homep__pill, .hmoment, .hwtile, .htile, .homep__dock button')]
  const out = { one, bodyScrolls: body !== null && vertical(body), tileWs: [...home.querySelectorAll('.htile')].map((t) => Math.round(t.getBoundingClientRect().width)), scrolls, below: [], unsafe: [], covered: [], cut: [], tiles: [...home.querySelectorAll('.htile')].map((t) => t.dataset.tile).join(' '), surfW: Math.round(home.querySelector('.htile[data-tile="surf"]')?.getBoundingClientRect().width ?? 0), gridW: Math.round(home.querySelector('.htiles')?.getBoundingClientRect().width ?? 0), rainLine: home.querySelector('.hwtile__rainnow')?.textContent ?? null, weather: home.querySelectorAll('.hwtile').length, dock: [...home.querySelectorAll('.homep__dock button')].map((b) => b.getAttribute('aria-label')), pill: home.querySelector('.homep__pill')?.textContent ?? null, moment: home.querySelector('.hmoment')?.textContent ?? null, parts: parts.length, pics: [...home.querySelectorAll('.htile')].map((t) => { const p = t.querySelector('.htile__pic'); const d = p?.firstElementChild ?? null; const tr = t.getBoundingClientRect(); const pr = p?.getBoundingClientRect(); const dr = d?.getBoundingClientRect(); const ts = getComputedStyle(t); return { k: t.dataset.tile, tile: Math.round(tr.height), box: Math.round(t.clientHeight - parseFloat(ts.paddingTop) - parseFloat(ts.paddingBottom)), shown: p !== null && d !== null && getComputedStyle(p).display !== 'none' && pr.height >= 12 && dr.height >= 12 && dr.bottom <= tr.bottom + 1, h: Math.round(dr?.height ?? 0), value: t.querySelector('.htile__value')?.textContent ?? '', days: [...t.querySelectorAll('.hweek__day')].map((e) => { const r = e.getBoundingClientRect(); const box = pr ?? tr; return { whole: r.width > 0 && (r.height >= 44 - 0.5 || getComputedStyle(e).pointerEvents === 'none') && r.bottom <= box.bottom + 1 && r.top >= box.top - 1 && r.right <= box.right + 1 && r.left >= box.left - 1, words: [...e.querySelectorAll('span')].every((w) => w.scrollWidth <= w.clientWidth + 1), h: Math.round(r.height), box: Math.round((pr ?? tr).height) } }), ticks: [...t.querySelectorAll('.hpic__tick')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom <= (pr ?? tr).bottom + 1 && r.top >= (pr ?? tr).top - 1 }).map((e) => e.textContent.trim()), cutTicks: p === null || getComputedStyle(p).display === 'none' ? [] : [...t.querySelectorAll('.hpic__tick')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && (r.bottom > pr.bottom + 0.5 || r.top < pr.top - 0.5 || r.right > pr.right + 0.5 || r.left < pr.left - 0.5) }).map((e) => { const r = e.getBoundingClientRect(); return e.textContent.trim() + ' (' + [['foot', r.bottom - pr.bottom], ['top', pr.top - r.top], ['right', r.right - pr.right], ['left', pr.left - r.left]].filter(([, d]) => d > 0.5).map(([k, d]) => k + ' ' + Math.round(d * 10) / 10 + ' px').join(', ') + ')' }) } }) }
  for (const e of parts) {
    const inBody = one && body !== null && body.contains(e)
    if (inBody) e.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    const r = e.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) { out.below.push(cls(e) + ' has no size'); continue }
    if (r.bottom > innerHeight + 1) out.below.push(cls(e) + ' ' + Math.round(r.bottom))
    if (inBody && (r.bottom > body.getBoundingClientRect().bottom + 1 || r.top < body.getBoundingClientRect().top - 1)) out.below.push(cls(e) + (e.dataset.tile ? '[' + e.dataset.tile + ']' : '') + ' not reached by scrolling the body ' + Math.round(r.top) + '-' + Math.round(r.bottom))
    if (r.top < ${top} - 1 || r.bottom > innerHeight - ${bottom} + 1) out.unsafe.push(cls(e) + ' ' + Math.round(r.top) + '-' + Math.round(r.bottom))
    const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2))
    const y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2))
    const hit = document.elementFromPoint(x, y)
    if (hit === null || (hit !== e && !e.contains(hit))) out.covered.push(cls(e) + (e.dataset.tile ? '[' + e.dataset.tile + ']' : '') + ' under ' + (hit === null ? 'nothing' : cls(hit)))
  }
  if (one && body !== null) body.scrollTop = 0
  const strip = home.querySelector('.hwtile__hours')
  const sr = strip?.getBoundingClientRect() ?? null
  const onStrip = (r) => sr !== null && r.left >= sr.left - 1 && r.right <= sr.right + 1
  const hourSlots = strip === null ? [] : [...strip.querySelectorAll('.hwtile__h[data-slot="hour"]')]
  const allSlots = strip === null ? [] : [...strip.querySelectorAll('.hwtile__h')]
  out.strip = strip === null ? null : {
    hours: hourSlots.length,
    state: strip.dataset.stripState ?? null,
    shown: allSlots.filter((e) => onStrip(e.getBoundingClientRect())).length,
    widths: [...new Set(allSlots.map((e) => Math.round(e.getBoundingClientRect().width)))],
    scrollable: strip.scrollWidth > strip.clientWidth + 1,
    overflowY: getComputedStyle(strip).overflowY,
    touch: getComputedStyle(strip).touchAction,
    /* SIMPLE-8d-2c, 3: the Weather tile's content box, which decides five slots or six (src/styles/home-tiles.css @container hwtile). */
    tileBox: (() => { const t = strip.closest('.hwtile'); const st = getComputedStyle(t); return Math.round((t.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight)) * 10) / 10 })(),
  }
  for (const w of home.querySelectorAll('.htile__value, .htile__line, .homep__statuswords, .htile__label, .htile__tag, .hwtile__line, .hwtile__rainline, .hwtile__temp, .hwtile__hl, .hmoment__line, .hmoment__eyebrow, .homep__pill, .hwtile__at, .hwtile__t')) {
    const st = getComputedStyle(w)
    if (st.display === 'none' || st.visibility === 'hidden') continue
    const r = w.getBoundingClientRect()
    if (r.width === 0) continue
    /* An hour scrolled off the strip's glass is not on screen to be cut. */
    if (w.closest('.hwtile__hours') !== null && !onStrip(r)) continue
    const box = w.closest('.htile, .hwtile, .hmoment, .homep__head')
    const b = box?.getBoundingClientRect()
    const wide = w.scrollWidth > w.clientWidth + 1 && st.overflowX !== 'visible' ? true : (b !== undefined && r.right > b.right + 1)
    const low = b !== undefined && r.bottom > b.bottom + 1
    if (wide || low) out.cut.push(cls(w) + ' "' + (w.textContent ?? '').trim().slice(0, 30) + '"' + (wide ? ' too wide' : ' below its tile'))
  }
  return out
})())`

/*
 * SIMPLE-7b, item 2 (8 Dec, 7:56 AM: "2 ft" over "clean" at the Surf tile's
 * right edge): the window's words on their row above the drawing and inside
 * the tile, the time words under it, and no two of them on each other.
 * SIMPLE-8, 1.1 (8 Dec 3:42 PM: "3 ft" on the Surf tile's bars, "10 kt" on
 * the Drone tile's, and the Surf chart one solid block an hour before dark):
 * the one height label is ABOVE the drawing, at its left, on every bar chart,
 * and no bar is wider than a third of the drawing.
 * SIMPLE-8 (9 Dec, the 1.1 contact sheet: the Drone tile's "limit 23" on its
 * tallest bars): the limit's words are words like the others, and no word of
 * the picture (height, window, limit, time) is on a bar.
 */
const CHART_WORDS = (kind) => `JSON.stringify((() => {
  const pic = document.querySelector('.home .htile[data-tile="${kind}"] .hpic--${kind}')
  if (!pic) return null
  const vis = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' ? r : null }
  const draw = vis(pic.querySelector('.hpic__draw'))
  const box = vis(pic)
  const scales = [...pic.querySelectorAll('[data-scale]')].filter((e) => vis(e) !== null)
  const words = [...scales.map((e) => ['height "' + e.textContent + '"', vis(e)]), ...[...pic.querySelectorAll('[data-window-words]')].map((e) => ['window "' + e.textContent + '"', vis(e)]), ...[...pic.querySelectorAll('.hpic__limitt')].map((e) => ['limit "' + e.textContent + '"', vis(e)]), ...[...pic.querySelectorAll('.hpic__tick')].map((e) => ['time "' + e.textContent + '"', vis(e)])].filter(([, r]) => r !== null)
  const problems = []
  if (scales.length > 1) problems.push(scales.length + ' height labels, not one')
  for (let i = 0; i < words.length; i += 1) for (let j = i + 1; j < words.length; j += 1) {
    const [a, ra] = words[i]; const [b, rb] = words[j]
    const x = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left)
    const y = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top)
    if (x > 1 && y > 1) problems.push(a + ' on ' + b + ' (' + Math.round(x) + ' x ' + Math.round(y) + ' px)')
  }
  const sc = scales[0] ? vis(scales[0]) : null
  if (sc && draw && (sc.left - draw.left > 2 || sc.bottom > draw.top + 1)) problems.push('the height label is not above the drawing at its left (' + Math.round(sc.left - draw.left) + ' px in, ' + Math.round(sc.bottom - draw.top) + ' px into the bars)')
  const bars = [...pic.querySelectorAll('.hpic__bar')].map((e) => vis(e)).filter((r) => r !== null)
  for (const [w, r] of words) {
    const on = bars.filter((b) => Math.min(r.right, b.right) - Math.max(r.left, b.left) > 1 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 1).length
    if (on > 0) problems.push(w + ' on ' + on + ' bar' + (on === 1 ? '' : 's'))
  }
  if (draw && bars.some((r) => r.width > draw.width / 3)) problems.push('a bar ' + Math.round(Math.max(...bars.map((r) => r.width))) + ' px wide in a ' + Math.round(draw.width) + ' px drawing: a block, not hours')
  for (const e of pic.querySelectorAll('[data-window-words]')) {
    const r = vis(e)
    if (!r || !draw || !box) continue
    if (r.bottom > draw.top + 1) problems.push('the window words reach into the bars (' + Math.round(r.bottom - draw.top) + ' px)')
    if (r.left < box.left - 1 || r.right > box.right + 1) problems.push('the window words leave the tile')
  }
  return { seen: words.map(([w]) => w), bars: bars.length, problems }
})())`
const SURF_WORDS = CHART_WORDS('surf')
const DRONE_WORDS = CHART_WORDS('drone')
let surfWords = 0
let droneWords = 0
/* SIMPLE-8 (9 Dec): looks whose Drone tile showed the limit's words (the audit kit has a drone with a limit). */
let droneLimit = 0

/*
 * SIMPLE-8d-2, 5 (14 Dec: the Sky tile's bottom labels, the Surf tile's time
 * labels and the Tide tile's curve cut, the alert line running past the right
 * edge). The checks above read a word against its own picture's box; a word
 * cut by a box further out (the tile's own overflow, the picture's) or a tile
 * whose parts run past its foot passed them. Here, in every look: every word
 * and drawing of a tile against EVERY box between it and the tile that clips
 * (overflow not visible), the tile's parts against its foot (its scrollHeight
 * over its clientHeight), every word that ellipsises (scrollWidth over
 * clientWidth with overflow hidden), and on the alert strip every row and word
 * inside the strip and the screen. The drawings' heights are read too: the
 * Tide tile's curve and the Sky tile's arc are never squashed under 12 px.
 */
const CLIPS = `JSON.stringify((() => {
  const cls = (e) => (e.getAttribute('class') ?? e.tagName).split(' ')[0]
  const shown = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'
  const inner = (a) => { const r = a.getBoundingClientRect(); return { left: r.left + a.clientLeft, top: r.top + a.clientTop, right: r.left + a.clientLeft + a.clientWidth, bottom: r.top + a.clientTop + a.clientHeight } }
  const past = (r, c) => [['foot', r.bottom - c.bottom], ['top', c.top - r.top], ['right', r.right - c.right], ['left', c.left - r.left]].filter(([, d]) => d > 0.5).map(([k, d]) => k + ' ' + Math.round(d * 10) / 10 + ' px')
  const out = { clipped: [], over: [], draws: {}, strip: [], fit: [] }
  for (const t of document.querySelectorAll('.home .htile')) {
    const k = t.dataset.tile
    if (t.scrollHeight > t.clientHeight + 1) out.over.push(k + ' ' + t.scrollHeight + '/' + t.clientHeight)
    const d = t.querySelector('.htile__pic .hpic__draw')
    if (d && shown(d)) out.draws[k] = Math.round(d.getBoundingClientRect().height * 10) / 10
    if (k === 'drone' && d && shown(d)) {
      const pic = t.querySelector('.htile__pic')
      const top = pic.querySelector('.hpic__top')
      const ticks = pic.querySelector('.hpic__ticks')
      const tr = ticks && shown(ticks) ? ticks.getBoundingClientRect() : null
      out.drone = { pic: Math.round(pic.getBoundingClientRect().height * 10) / 10, scale: top !== null && shown(top), ticks: tr === null ? 0 : Math.round((tr.height + parseFloat(getComputedStyle(ticks).marginTop)) * 10) / 10 }
    }
    const fl = t.querySelector('.htile__line[data-line-fit]')
    if (fl && shown(fl)) { const lh = parseFloat(getComputedStyle(fl).lineHeight); out.fit.push({ k, form: fl.dataset.lineFit, rows: Math.round(fl.getBoundingClientRect().height / lh), text: (fl.textContent ?? '').trim() }) }
    for (const w of t.querySelectorAll('.htile__label, .htile__station, .htile__tag, .htile__value, .htile__line, .htile__chip, .htile__maphint, .htile__golden, .hpic__tick, .hpic__scale, .hpic__limitt, .hpic__note, .hpic__windowt, .hpic__band, .hpic__key, .hpic__arrowkt, .hpic__arrowat, .hpic__draw, .hpic__svg')) {
      if (!shown(w)) continue
      const r = w.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) continue
      const text = (w.textContent ?? '').trim().slice(0, 24)
      const st = getComputedStyle(w)
      if (st.overflowX !== 'visible' && w.scrollWidth > w.clientWidth + 1 && !w.matches('.hpic__draw, .hpic__svg')) out.clipped.push(k + ' ' + cls(w) + ' "' + text + '" ellipsised (' + w.scrollWidth + '/' + w.clientWidth + ')')
      for (let a = w.parentElement; a !== null; a = a.parentElement) {
        const s = getComputedStyle(a)
        if (s.overflowX !== 'visible' || s.overflowY !== 'visible') {
          const p = past(r, inner(a))
          if (p.length > 0) { out.clipped.push(k + ' ' + cls(w) + ' "' + text + '" cut by ' + cls(a) + ': ' + p.join(', ')); break }
        }
        if (a === t) break
      }
    }
  }
  const s = document.querySelector('.home [data-alert-strip]')
  if (s) {
    const sr = inner(s)
    for (const w of s.querySelectorAll('*')) {
      if (!shown(w)) continue
      const r = w.getBoundingClientRect()
      const text = (w.textContent ?? '').trim().slice(0, 30)
      const st = getComputedStyle(w)
      if (st.overflowX !== 'visible' && w.scrollWidth > w.clientWidth + 1) out.strip.push(cls(w) + ' "' + text + '" ellipsised (' + w.scrollWidth + '/' + w.clientWidth + ')')
      const p = past(r, sr)
      if (p.length > 0) out.strip.push(cls(w) + ' "' + text + '" past the strip: ' + p.join(', '))
      if (r.right > innerWidth + 0.5) out.strip.push(cls(w) + ' "' + text + '" past the right edge of the screen by ' + Math.round(r.right - innerWidth) + ' px')
    }
    const r = s.getBoundingClientRect()
    if (r.right > innerWidth + 0.5) out.strip.push('the strip past the right edge of the screen by ' + Math.round(r.right - innerWidth) + ' px')
  }
  return out
})())`
/*
 * SIMPLE-8d-2c, 3 (22 Dec, the smallest phone, 320 px): "WEATHER" ran into the strip's "Now" and "H 59° · L 59°"
 * into the first hour's "59°". Every check above reads a word against a box (its picture, its tile, the screen);
 * two words drawn over each other inside one tile passed them all. OVERLAP: in every tile, every run of text, by
 * the boxes its glyphs are laid out in (a Range over the text node, one box per line), cut to what the boxes it
 * scrolls or clips in leave on show; no two runs may cross by more than 1 px each way.
 */
const OVERLAP = `JSON.stringify((() => {
  const out = { runs: 0, over: [] }
  const shown = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden' && Number(getComputedStyle(e).opacity) > 0
  for (const t of document.querySelectorAll('.home .htile, .home .hwtile')) {
    const k = t.dataset.tile
    const runs = []
    const walk = document.createTreeWalker(t, NodeFilter.SHOW_TEXT)
    for (let n = walk.nextNode(); n !== null; n = walk.nextNode()) {
      const p = n.parentElement
      if (p === null || (n.textContent ?? '').trim() === '' || p.closest('svg') !== null || !shown(p)) continue
      /* What its clipping boxes leave of it. */
      let clip = { left: -1e9, top: -1e9, right: 1e9, bottom: 1e9 }
      for (let a = p; a !== null; a = a.parentElement) {
        const s = getComputedStyle(a)
        if (s.overflowX !== 'visible' || s.overflowY !== 'visible') {
          const r = a.getBoundingClientRect()
          clip = { left: Math.max(clip.left, r.left), top: Math.max(clip.top, r.top), right: Math.min(clip.right, r.right), bottom: Math.min(clip.bottom, r.bottom) }
        }
        if (a === t) break
      }
      const range = document.createRange()
      range.selectNodeContents(n)
      /*
       * A run's box is its font's whole height, descent included. Words with no letter that hangs below the line
       * (digits, capitals, "°", "·") draw nothing in that band: the H/L line sits 4 px up into the big number's
       * descent on purpose (src/styles/home-tiles.css .hwtile__hl), 6 px of box and no ink. The band is taken off.
       */
      const descent = /[gjpqy(),;Q]/.test(n.textContent) ? 0 : 0.22 * parseFloat(getComputedStyle(p).fontSize)
      for (const r of range.getClientRects()) {
        const b = { left: Math.max(r.left, clip.left), top: Math.max(r.top, clip.top), right: Math.min(r.right, clip.right), bottom: Math.min(r.bottom - descent, clip.bottom) }
        if (b.right - b.left > 0.5 && b.bottom - b.top > 0.5) runs.push({ text: n.textContent.trim().slice(0, 20), node: n, b })
      }
    }
    out.runs += runs.length
    for (let i = 0; i < runs.length; i += 1) for (let j = i + 1; j < runs.length; j += 1) {
      const a = runs[i]; const c = runs[j]
      if (a.node === c.node) continue
      const x = Math.min(a.b.right, c.b.right) - Math.max(a.b.left, c.b.left)
      const y = Math.min(a.b.bottom, c.b.bottom) - Math.max(a.b.top, c.b.top)
      if (x > 1 && y > 1) out.over.push(k + ' "' + a.text + '" on "' + c.text + '" (' + Math.round(x) + ' x ' + Math.round(y) + ' px)')
    }
  }
  return out
})())`
let overlapRuns = 0
const DRONE_MIN_PX = 24
/* src/styles/home-tiles.css, @container hwtile (max-width: 299.98px): under this content box the Weather tile shows five hour slots. */
const NARROW_WEATHER_BOX_PX = 300
let clipLooks = 0
const checkClips = async (page, name, one) => {
  /* OVERLAP before the scroll below: the one-to-a-row body is read where it opens, then at its foot. */
  for (const at of one ? ['top', 'foot'] : ['top']) {
    if (at === 'foot') await page.evaluate(`(() => { const b = document.querySelector('.home .homep__body'); b.scrollTop = b.scrollHeight })()`)
    const o = JSON.parse(await page.evaluate(OVERLAP))
    overlapRuns += o.runs
    for (const x of o.over) fail(`${name}: OVERLAP: ${x}`)
  }
  if (one) await page.evaluate(`document.querySelector('.home .homep__body').scrollTop = 0`)
  if (one) await page.evaluate(`(() => { const b = document.querySelector('.home .homep__body'); b.scrollTop = b.scrollHeight })()`)
  const c = JSON.parse(await page.evaluate(CLIPS))
  if (one) await page.evaluate(`document.querySelector('.home .homep__body').scrollTop = 0`)
  clipLooks += 1
  for (const x of c.clipped) fail(`${name}: clipped: ${x}`)
  for (const x of c.over) fail(`${name}: a tile's parts run past its foot: ${x}`)
  for (const x of c.strip) fail(`${name}: the alert strip: ${x}`)
  /*
   * The curve and the arc are their tiles' pictures (G6: 12 px or more of a picture on screen). Seen by this audit 21 Dec on
   * 82f36d0: at 390 x 664 with the advisory + fog strip every drawing was 6.3 px (the 19 px picture held its time
   * words over a flat line), and at 375 x 667 the Sky tile's arc 3.9 px (its line on two rows). The Tide tile's
   * curve and the Sky tile's arc are never under 12 px: their times are on the line above, so a short picture
   * drops its words under the drawing first (src/styles/home-tiles.css).
   */
  /*
   * SIMPLE-8d-2b, 5: a line with short words (the Sky tile's "· WSW" for "· look WSW", src/core/tileLineFit.ts) says
   * its whole words only where they fit one row: whole words on two rows is the rule measuring something other than
   * the line. Short words on two rows (a long trend phrase after them) are said, not failed: the 12 px check on the
   * drawing below is what holds the picture.
   */
  for (const f of c.fit) if (f.form === 'whole' && f.rows > 1) fail(`${name}: the ${f.k} tile's line "${f.text}" says its whole words on ${f.rows} rows: the fit rule passed a line that does not fit`)
  if (c.fit.length > 0) console.log(`    lines: ${c.fit.map((f) => `${f.k} ${f.form} ${f.rows} row${f.rows === 1 ? '' : 's'} "${f.text}"`).join(' · ')}`)
  for (const k of ['tide', 'sky']) if (c.draws[k] !== undefined && c.draws[k] < 12) fail(`${name}: the ${k === 'tide' ? "Tide tile's curve" : "Sky tile's arc"} is ${c.draws[k]} px tall, under 12 px: squashed flat`)
  /* SIMPLE-8d-2c, 3: the Drone tile's bars are a chart to read against its limit: 24 px or more (375 x 667, advisory + fog, drew 11.6 px under its scale row). */
  /*
   * A picture shorter than its time words and 24 px has no room for the chart whatever gives way (the time words stay,
   * F6): there the scale row must be gone and the look is said, not failed (the tile's height is what is short).
   */
  if (c.drone !== undefined && c.draws.drone !== undefined) {
    const room = c.drone.pic >= c.drone.ticks + DRONE_MIN_PX
    if (room && c.draws.drone < DRONE_MIN_PX) fail(`${name}: the Drone tile's chart is ${c.draws.drone} px tall in a ${c.drone.pic} px picture, under ${DRONE_MIN_PX} px${c.drone.scale ? ' (its scale row still shown)' : ''}`)
    else if (!room && c.drone.scale) fail(`${name}: the Drone tile's ${c.drone.pic} px picture has no room for a ${DRONE_MIN_PX} px chart and still shows its scale row`)
    else if (!room) {
      droneShort.push(`${name}: ${c.draws.drone} px chart in a ${c.drone.pic} px picture`)
      console.log(`    drone: NO ROOM for ${DRONE_MIN_PX} px: a ${c.drone.pic} px picture (time words ${c.drone.ticks} px), chart ${c.draws.drone} px, scale row gone`)
    }
    if (room) droneRoom += 1
  }
  console.log(`    drawings: ${Object.entries(c.draws).map(([k, h]) => `${k} ${h}`).join(' · ')} px`)
  /* SIMPLE-8d-2c, 3: the Tide tile names its station (src/core/tideWater.ts homeTideStation), whole in its spoken words. */
  const tide = await page.evaluate(`(() => { const t = document.querySelector('.home .htile[data-tile="tide"]'); if (!t) return null; const s = t.querySelector('.htile__station'); return { value: (t.querySelector('.htile__value')?.textContent ?? '').trim(), short: s?.textContent ?? null, full: s?.dataset.tideStation ?? null, named: t.querySelector('.htile__open')?.getAttribute('aria-label') ?? '' } })()`)
  if (tide !== null && tide.short !== null) {
    tideNamed += 1
    console.log(`    tide station: "${tide.short}" (${tide.full})`)
    if (tide.full === null || !tide.named.includes(tide.full)) fail(`${name}: the Tide tile's spoken words do not say its station's whole name ("${tide.full}"): ${tide.named}`)
  } else if (tide !== null && /^(High|Low) /.test(tide.value)) console.log(`    tide station: none named (${tide.value}; a kept table or the model's turns)`)
}
let tideNamed = 0
let droneRoom = 0
const droneShort = []

const browsers = {}
try {
  for (const [label, engine, viewport, insets, textScale] of LOOKS) {
    browsers[engine] ??= engine === 'webkit' ? await webkit.launch() : await chromium.launch({ executablePath: findChrome() })
    for (const [pickLabel, persona, order] of PICKS) {
      /* The three tab sizes see every persona; the home-screen and large-text looks the tallest two (Surf with its moment, Fish with Water). */
      if (!label.startsWith('iPhone tab ') && !label.startsWith('Android') && persona !== 'surf' && persona !== 'fish') continue
      if (label.includes('largest text') && persona === 'fish') continue
      const clocks = persona === 'surf' || persona === 'shoot' ? [...CLOCKS] : CLOCKS.slice(0, 1)
      if (label.startsWith('small phone') && persona === 'surf') clocks.push(MOON_CLOCK)
      for (const clock of clocks) {
        const name = `${label}, ${pickLabel}${clock === CLOCKS[0] ? '' : clock === MOON_CLOCK ? ', full moon 24 Nov 3:30 PM' : ', 3 PM'}`
        const ctx = await browsers[engine].newContext({ ...(engine === 'webkit' ? devices['iPhone 13'] : devices['Pixel 7']), viewport, serviceWorkers: 'block' })
        if (clock === MOON_CLOCK) await ctx.route(OPEN_METEO, (r) => r.fulfill({ json: fakeAnswer(r.request().url(), new Date(clock)) }))
        await ctx.addInitScript(([spot, top, bottom, p, scale]) => {
          /* A phone's open: the home first (src/lib/briefingOpen.ts reads webdriver as "not a person"). */
          Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })
          try {
            localStorage.setItem('scoutngo.landing.v1', 'true')
            localStorage.setItem('scoutngo.nearMe.v1', 'off')
            if (p === null) localStorage.removeItem('scoutngo.persona.v1')
            else if (typeof p === 'object') localStorage.setItem('scoutngo.homeShow.v1', JSON.stringify(p))
            else localStorage.setItem('scoutngo.persona.v1', p)
            if (!localStorage.getItem('scoutngo.lastSetup.v1')) localStorage.setItem('scoutngo.lastSetup.v1', JSON.stringify(spot))
          } catch {
            /* about:blank */
          }
          const add = () => {
            const s = document.createElement('style')
            s.textContent = `:root{--safe-top:${top}px!important;--safe-bottom:${bottom}px!important}${scale === 1 ? '' : `html{font-size:${scale * 100}%!important}`}`
            document.head.appendChild(s)
          }
          if (document.head) add()
          else document.addEventListener('DOMContentLoaded', add)
        }, [SPOT, insets.top, insets.bottom, persona, textScale])
        const page = await ctx.newPage()
        await page.clock.install({ time: new Date(clock) })
        await page.clock.resume()
        await page.goto(`${APP_ORIGIN}/`)
        let m = null
        for (let i = 0; i < 40; i += 1) {
          await page.waitForTimeout(250)
          m = JSON.parse(await page.evaluate(MEASURE(insets.top, insets.bottom)))
          if (!m.missing && m.parts > 0) break
        }
        /*
         * SIMPLE-4: wait for the strip, not a clock. On 25 Nov the gate's first
         * three looks read the strip 4 s after the home drew, before a cold
         * server's first forecast answered, and counted 0 hours. The strip now
         * says it is waiting (data-strip-state="loading", light bars); the
         * look waits up to 20 s for its hours, and a strip still waiting then
         * is a problem of its own, named as such.
         */
        const t0 = Date.now()
        let waited = 'loading'
        while (Date.now() - t0 < 20_000) {
          waited = await page.evaluate(`document.querySelector('.home .hwtile__hours')?.dataset.stripState ?? 'missing'`)
          if (waited !== 'loading') break
          await page.waitForTimeout(250)
        }
        if (waited === 'loading') fail(`${name}: the strip still waits for the forecast ${Math.round((Date.now() - t0) / 1000)} s after the home drew`)
        else if (Date.now() - t0 > 1000) console.log(`    strip: filled ${Date.now() - t0} ms after the home drew`)
        /* The forecast's answers settle the tiles' words. */
        await page.waitForTimeout(4000)
        m = JSON.parse(await page.evaluate(MEASURE(insets.top, insets.bottom)))
        watchdog.note(name)
        if (m.missing) {
          fail(`${name}: no home on screen`)
          await ctx.close()
          continue
        }
        looked += 1
        if (m.moment !== null) moments += 1
        console.log(`  ${name}: ${m.tiles}${m.moment === null ? '' : ` · moment "${m.moment.replace(/›$/, '').trim()}"`}${m.scrolls.length === 0 ? ', no scroll' : `, SCROLLS ${m.scrolls.join(', ')}`}`)
        if (m.tiles !== order) fail(`${name}: the tiles are "${m.tiles}", not "${order}"`)
        if (clock === MOON_CLOCK) {
          if (m.moment !== null && /Full moon rises 4:\d\d PM [NESW]{1,3}, \d+ min before sunset\./.test(m.moment)) fullMoonLooks += 1
          else fail(`${name}: no full moon headline on the card (${JSON.stringify(m.moment)})`)
        }
        if (m.weather !== 1) fail(`${name}: ${m.weather} Weather tiles, not 1`)
        if (order.includes('surf') && (m.surfW < m.gridW - 2 || m.gridW === 0)) fail(`${name}: the Surf tile is ${m.surfW} px in a ${m.gridW} px grid, not the wide one`)
        if (m.rainLine !== null && /\bclear\b|\bsafe\b/i.test(m.rainLine)) fail(`${name}: the rain line says clear or safe: ${m.rainLine}`)
        if (JSON.stringify(m.dock) !== JSON.stringify(['Open the map', 'Menu'])) fail(`${name}: the dock is ${JSON.stringify(m.dock)}, not Map and Menu alone`)
        /* SIMPLE-8, 3.1 + 4.13: no "Surf first" / "Weather first" pill (src/config/flags.ts HOME_PERSONA_PILL); "Pick yours" only while nothing is picked. */
        if (persona === null && (m.pill === null || m.pill.trim() !== 'Pick yours')) fail(`${name}: nothing picked, and no "Pick yours" pill (${JSON.stringify(m.pill)})`)
        if (m.pill !== null && m.pill.trim() !== 'Pick yours') fail(`${name}: the header still has the persona pill ${JSON.stringify(m.pill)}`)
        for (const x of m.scrolls) fail(`${name}: ${x} scrolls`)
        /* SIMPLE-8c, decision 8: one tile to a row, full width, at the largest text and only there. */
        if (oneColumn(viewport.width, textScale)) {
          if (textScale > 1) largeLooks += 1
          if (!m.one) fail(`${name}: at ${viewport.width} px and this text the tiles are not one to a row (data-columns unset)`)
          for (const [i, w] of m.tileWs.entries()) if (w < m.gridW - 2) fail(`${name}: one to a row, the ${m.tiles.split(' ')[i]} tile is ${w} px in a ${m.gridW} px grid, not full width`)
          console.log(`    one to a row: ${m.tileWs.join(' · ')} px in ${m.gridW}, the body ${m.bodyScrolls ? 'scrolls' : 'fits'}`)
        } else {
          if (m.one) fail(`${name}: at ${viewport.width} px and this text the tiles went one to a row`)
          if (m.bodyScrolls) fail(`${name}: at ${viewport.width} px and this text the home's body scrolls`)
        }
        for (const x of m.below) fail(`${name}: below the screen's foot: ${x}`)
        for (const x of m.unsafe) fail(`${name}: outside the safe area (${insets.top}/${insets.bottom}): ${x}`)
        for (const x of m.covered) fail(`${name}: covered: ${x}`)
        for (const x of m.cut) fail(`${name}: words cut: ${x}`)
        console.log(`    ${checkPics(name, m)}`)
        /* SIMPLE-8d-2, 3: Surf picked (alone or among the picks), a Surf tile with a size draws the week, not the hours. */
        const surfPic = (m.pics ?? []).find((p) => p.k === 'surf')
        const surfPicked = persona === 'surf' || (persona !== null && typeof persona === 'object' && persona.picks.includes('surf'))
        if (surfPicked && surfPic !== undefined && /\d/.test(surfPic.value) && (surfPic.days ?? []).length === 0) fail(`${name}: Surf is picked and the Surf tile draws no week strip`)
        if (!surfPicked && surfPic !== undefined && (surfPic.days ?? []).length > 0) fail(`${name}: Surf is not picked and the Surf tile draws the week strip`)
        await checkClips(page, name, m.one)
        /* SIMPLE-7b, item 2: the Surf tile's words never meet. */
        const sw = JSON.parse(await page.evaluate(SURF_WORDS))
        if (sw !== null) {
          surfWords += 1
          console.log(`    surf words: ${sw.seen.join(' · ')}`)
          for (const x of sw.problems) fail(`${name}: the Surf tile: ${x}`)
        }
        /* SIMPLE-8, 1.1: the Drone tile's chart, the same anatomy. */
        const dw = JSON.parse(await page.evaluate(DRONE_WORDS))
        if (dw !== null) {
          droneWords += 1
          if (dw.seen.some((w) => w.startsWith('limit '))) droneLimit += 1
          console.log(`    drone words: ${dw.seen.join(' · ')}`)
          for (const x of dw.problems) fail(`${name}: the Drone tile: ${x}`)
        }
        /* Batch SIMPLE-3, Section 2.5: the strip. */
        const s = m.strip
        if (s === null) fail(`${name}: no hourly strip on the Weather tile`)
        else {
          strips += 1
          if (s.state === 'none') fail(`${name}: the strip says the hours didn't load (the fixtures answer the forecast)`)
          else if (s.state !== 'loading' && s.hours !== 48) fail(`${name}: the strip holds ${s.hours} hours, not 48`)
          /* SIMPLE-8d-2c, 3: six slots, five where the tile's content box is under 300 px (a screen under 360 px). */
          const slotsWanted = s.tileBox < NARROW_WEATHER_BOX_PX ? 5 : 6
          if (s.shown < slotsWanted) fail(`${name}: ${s.shown} whole slots on show, not ${slotsWanted} (squashed or cut; the tile's box ${s.tileBox} px)`)
          if (s.shown > slotsWanted) fail(`${name}: ${s.shown} slots on show in a ${s.tileBox} px tile, not ${slotsWanted}: the number's words lose their column`)
          if (s.widths.length !== 1) fail(`${name}: the strip's slots are not one width (${s.widths.join(', ')} px)`)
          if (!s.scrollable) fail(`${name}: the strip does not scroll sideways`)
          if (s.overflowY !== 'hidden') fail(`${name}: the strip can scroll up and down (overflow-y ${s.overflowY})`)
          if (s.touch !== 'pan-x') fail(`${name}: the strip's touch-action is ${s.touch}, not pan-x (a vertical drag must be the page's)`)
        }
        await page.screenshot({ path: join(OUT, `${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`) })
        /* SIMPLE-8c, decision 8: the one-to-a-row tiles below the fold, the body scrolled to its foot. */
        if (m.one) {
          await page.evaluate(`(() => { const b = document.querySelector('.home .homep__body'); b.scrollTop = b.scrollHeight })()`)
          await page.waitForTimeout(400)
          await page.screenshot({ path: join(OUT, `${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-scrolled.png`) })
          await page.evaluate(`document.querySelector('.home .homep__body').scrollTop = 0`)
        }
        if (s !== null && !swiped.has(label)) {
          swiped.add(label)
          const box = await page.locator('.home .hwtile__hours').boundingBox()
          if (box !== null) {
            /* Mobile WebKit has no wheel, and a touch drag cannot be sent: the strip is scrolled by script, which still fails when it holds nothing to scroll. */
            await page.evaluate(`document.querySelector('.home .hwtile__hours').scrollBy({ left: 150, behavior: 'instant' })`)
            await page.waitForTimeout(900)
            const moved = JSON.parse(await page.evaluate(`JSON.stringify((() => { const el = document.querySelector('.home .hwtile__hours'); const w = el.querySelector('.hwtile__h').getBoundingClientRect().width; return { left: el.scrollLeft, w } })())`))
            console.log(`    strip: sideways scroll moved it ${Math.round(moved.left)} px (slot ${Math.round(moved.w)} px)`)
            if (moved.left < 1) fail(`${name}: a sideways scroll of the strip did not move it`)
            /* A tap on the 4th hour slot opens the Weather page at that hour. */
            const want = await page.evaluate(`document.querySelectorAll('.home .hwtile__h[data-slot="hour"]')[4]?.dataset.at ?? null`)
            await page.locator('.home .hwtile__h[data-slot="hour"]').nth(4).click({ timeout: 3000 }).catch(() => {})
            await page.waitForTimeout(2500)
            const got = await page.evaluate(`document.querySelector('[data-weather-at]')?.dataset.weatherAt ?? null`)
            /* SIMPLE-8 item 3: the hour is picked inside the page's strip; the header stays at now and nothing says "Back to now". */
            const head = JSON.parse(await page.evaluate(`JSON.stringify({ inStrip: document.querySelector('[data-weather-at]')?.closest('.wpage__hours') != null, headAt: document.querySelector('[data-weather-head][data-weather-at], [data-weather-head] [data-weather-at]') !== null, back: /Back to now/i.test(document.querySelector('.wpage')?.innerText ?? '') })`))
            console.log(`    tap on hour ${want}: the Weather page at ${got} (in its strip ${head.inStrip}, header at the hour ${head.headAt}, "Back to now" ${head.back})`)
            if (got === null || got !== want) fail(`${name}: a tap on an hour of the strip did not open the Weather page at it (wanted ${want}, got ${got})`)
            else if (!head.inStrip || head.headAt || head.back) fail(`${name}: the hour opened in the header, not the strip (${JSON.stringify(head)})`)
            else taps += 1
          }
        }
        await ctx.close()
      }
    }
  }

  /*
   * Batch SIMPLE-6, H1.1: JUST WEATHER. The home is the Weather page, one
   * vertical scroll between the header and the dock: the body scrolls, the
   * page itself never does, nothing is wider than the screen, the dock (Map,
   * ☰) stays on screen and inside the safe area, and no tile is drawn. Seeded
   * as an old phone would have it (scoutngo.persona.v1 'weather', the
   * migration in src/lib/persona.ts).
   */
  for (const [label, engine, viewport, insets] of LOOKS.filter(([l]) => (l.startsWith('iPhone tab ') || l.startsWith('Android') || l === 'iPhone home screen 390x844') && !l.includes('largest text'))) {
    const name = `${label}, Just weather`
    const ctx = await browsers[engine].newContext({ ...(engine === 'webkit' ? devices['iPhone 13'] : devices['Pixel 7']), viewport, serviceWorkers: 'block' })
    await ctx.addInitScript(([spot, top, bottom]) => {
      Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })
      try {
        localStorage.setItem('scoutngo.landing.v1', 'true')
        localStorage.setItem('scoutngo.nearMe.v1', 'off')
        localStorage.setItem('scoutngo.persona.v1', 'weather')
        if (!localStorage.getItem('scoutngo.lastSetup.v1')) localStorage.setItem('scoutngo.lastSetup.v1', JSON.stringify(spot))
      } catch {
        /* about:blank */
      }
      const add = () => {
        const st = document.createElement('style')
        st.textContent = `:root{--safe-top:${top}px!important;--safe-bottom:${bottom}px!important}`
        document.head.appendChild(st)
      }
      if (document.head) add()
      else document.addEventListener('DOMContentLoaded', add)
    }, [SPOT, insets.top, insets.bottom])
    const page = await ctx.newPage()
    await page.clock.install({ time: new Date(CLOCKS[0]) })
    await page.clock.resume()
    await page.goto(`${APP_ORIGIN}/`)
    let w = null
    for (let i = 0; i < 60; i += 1) {
      await page.waitForTimeout(250)
      w = JSON.parse(await page.evaluate(`JSON.stringify((() => {
        const body = document.querySelector('.home [data-home-weather]')
        if (!body) return null
        const dock = [...document.querySelectorAll('.home .homep__dock button')].map((b) => { const r = b.getBoundingClientRect(); return { label: b.getAttribute('aria-label'), top: Math.round(r.top), bottom: Math.round(r.bottom) } })
        /* Wider than the screen as a person sees it: the page or the body scrolling sideways (the radar strip's map tiles sit wider inside their clipped frame, and the 48 hours scroll sideways on purpose). */
        const wide = [document.scrollingElement, body].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => (e.getAttribute('class') ?? e.tagName).split(' ')[0])
        const last = body.lastElementChild?.getBoundingClientRect() ?? null
        const fits = last !== null && last.bottom <= body.getBoundingClientRect().bottom + 1
        return {
          tiles: document.querySelectorAll('.home [data-tile]').length,
          hours: body.querySelectorAll('.wpage__hours--48 .hstrip__step').length,
          wtiles: body.querySelectorAll('.wtile').length,
          bodyScrolls: body.scrollHeight > body.clientHeight + 1,
          pageScrolls: document.scrollingElement.scrollHeight > innerHeight + 1,
          fits,
          week: !!body.querySelector('.wweek, .wglass__week'),
          /* SIMPLE-7 W1: the Sky Glass page (src/components/WeatherGlass.tsx): eight tiles, its sky drawn. */
          glass: !!body.querySelector('[data-weather-glass]'),
          dock,
          wide,
          temp: body.querySelector('.wpage__temp, .wglass__temp')?.textContent ?? null,
        }
      })())`))
      if (w !== null && w.temp !== null && w.temp !== '…' && w.week) break
    }
    watchdog.note(name)
    if (w === null) {
      fail(`${name}: no Weather page as the home`)
      await ctx.close()
      continue
    }
    looked += 1
    await page.waitForTimeout(3000)
    console.log(`  ${name}: ${JSON.stringify(w)}`)
    if (w.tiles !== 0) fail(`${name}: ${w.tiles} tiles on a Just weather home`)
    if (w.hours !== 48) fail(`${name}: the strip holds ${w.hours} hours, not 48`)
    /* SIMPLE-8, 4.3: the glass page has ten tiles with Precipitation and Pressure (the fixtures answer every one). */
    if (w.wtiles !== (w.glass ? 10 : 6)) fail(`${name}: ${w.wtiles} weather tiles, not ${w.glass ? 10 : 6}`)
    /* One vertical scroll (H1.1): the body scrolls when the page is longer than the screen; on a tall one everything fits, the radar and the foot above the dock. */
    if (!w.bodyScrolls && !w.fits) fail(`${name}: the weather body neither scrolls nor fits: its foot is cut off`)
    if (!w.week) fail(`${name}: no 7 days on the Just weather home (the fixtures answer the models)`)
    if (w.pageScrolls) fail(`${name}: the page itself scrolls; only the body should`)
    if (JSON.stringify(w.dock.map((d) => d.label)) !== JSON.stringify(['Open the map', 'Menu'])) fail(`${name}: the dock is ${JSON.stringify(w.dock)}`)
    for (const d of w.dock) if (d.bottom > viewport.height - insets.bottom + 1 || d.top < insets.top) fail(`${name}: ${d.label} is outside the safe area (${d.top}–${d.bottom})`)
    for (const x of w.wide) fail(`${name}: wider than the screen: ${x}`)
    await page.screenshot({ path: join(OUT, `${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`) })
    await ctx.close()
  }

  /*
   * Addendum 6, G5: AN ADVISORY AND FOG, AND THE TILES STILL ON THE FIRST
   * SCREEN. 6 Dec 2026 a red "Small Craft Advisory" bar and a fog card pushed
   * the tiles off it. Here the NWS answers a Small Craft Advisory that starts
   * later (scripts/gate/fixtures.mjs nwsAlertFixture, a future onset; the
   * point's and the marine zone's) and the forecast's visibility is 500 m
   * every hour (the fixture's own answer, the visibility changed, the wind
   * eased under the storm rule's 12 kt): fog possible now. At 390 x 844, tab
   * and home screen: ONE strip, at most two lines, the advisory with its
   * window ("starts … → …") in amber (never the hazard red), the fog in the
   * same strip and no fog card; every check above still holds (nothing
   * below the screen, covered, cut or scrolling), and the first row of tiles
   * starts above the fold. A tap opens the NWS text; Done closes it.
   */
  const { answer, nwsAlertFixture } = await import('./gate/fixtures.mjs')
  const { unwrapForecast } = await import('./openMeteoFake.mjs')
  const ALERT_LOOKS = [
    ['iPhone tab 390x844, advisory + fog', { width: 390, height: 844 }, { top: 0, bottom: 0 }],
    ['iPhone home screen 390x844, advisory + fog', { width: 390, height: 844 }, { top: 47, bottom: 34 }],
    ['iPhone tab with bars 390x664, advisory + fog', { width: 390, height: 664 }, { top: 0, bottom: 0 }],
    /* SIMPLE-8d-2, 5: the small phones; the rows wrap there rather than cut (the strip may then be taller than two lines). */
    ['small phone tab 375x667, advisory + fog', { width: 375, height: 667 }, { top: 0, bottom: 0 }],
    ['smallest phone home screen 320x568, advisory + fog', { width: 320, height: 568 }, { top: 20, bottom: 0 }],
  ]
  for (const [name, viewport, insets] of ALERT_LOOKS) {
    browsers.webkit ??= await webkit.launch()
    const clock = CLOCKS[0]
    const ctx = await browsers.webkit.newContext({ ...devices['iPhone 13'], viewport, serviceWorkers: 'block' })
    await ctx.addInitScript(([spot, top, bottom]) => {
      Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })
      try {
        localStorage.setItem('scoutngo.landing.v1', 'true')
        localStorage.setItem('scoutngo.nearMe.v1', 'off')
        localStorage.setItem('scoutngo.persona.v1', 'surf')
        if (!localStorage.getItem('scoutngo.lastSetup.v1')) localStorage.setItem('scoutngo.lastSetup.v1', JSON.stringify(spot))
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
    }, [SPOT, insets.top, insets.bottom])
    /* Answered here, before the proxy: nothing leaves the machine. */
    /* SIMPLE-8d-1e: a place goes through this app's NOAA function (a POST to /api/noaa: { ask: 'alerts' }, { ask: 'zones-marine' }); the zone's alerts to weather.gov. */
    await ctx.route(/\/api\/noaa$/, (r) => {
      const ask = (r.request().postDataJSON() ?? {}).ask
      if (ask === 'alerts') return r.fulfill({ status: 200, contentType: 'application/geo+json', body: JSON.stringify(nwsAlertFixture(new Date(clock))) })
      /* SIMPLE-8d-2c, 6.1: the marine zones near the beach, one ask. */
      if (ask === 'zones-marine' || ask === 'zones-marine-near') return r.fulfill({ status: 200, contentType: 'application/geo+json', body: JSON.stringify({ features: [{ properties: { id: 'ANZ656' } }] }) })
      return r.fallback()
    })
    await ctx.route(/^https:\/\/api\.weather\.gov\/alerts\/active(\?point=|\?zone=|\/zone\/)/, (r) => r.fulfill({ status: 200, contentType: 'application/geo+json', body: JSON.stringify(nwsAlertFixture(new Date(clock))) }))
    await ctx.route(/^https:\/\/api\.weather\.gov\/zones\?type=marine/, (r) => r.fulfill({ status: 200, contentType: 'application/geo+json', body: JSON.stringify({ features: [{ properties: { id: 'ANZ656' } }] }) }))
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
    await page.clock.install({ time: new Date(clock) })
    await page.clock.resume()
    await page.goto(`${APP_ORIGIN}/`)
    /* Wait for both lines: the advisory and the fog. */
    const STRIP = `JSON.stringify((() => {
      const s = document.querySelector('.home [data-alert-strip]')
      if (!s) return null
      const r = s.getBoundingClientRect()
      const tiles = [...document.querySelectorAll('.home .htile')].map((t) => t.getBoundingClientRect())
      return { lines: [...s.querySelectorAll('.homep__stripline')].map((l) => [...l.children].map((c) => c.textContent.trim()).join(' ')), tone: s.dataset.tone, border: getComputedStyle(s).borderTopColor, top: Math.round(r.top), bottom: Math.round(r.bottom), height: Math.round(r.height), firstTileTop: tiles.length === 0 ? null : Math.round(Math.min(...tiles.map((t) => t.top))), lastTileBottom: tiles.length === 0 ? null : Math.round(Math.max(...tiles.map((t) => t.bottom))), fogCard: document.querySelector('.home .hmoment[data-moment="fog"]') !== null, inner: innerHeight, whenCut: [...s.querySelectorAll('.homep__stripwhen, .homep__stripline[data-kind="fog"] .homep__striphead')].filter((w) => w.scrollWidth > w.clientWidth + 1).map((w) => w.textContent.trim()) }
    })())`
    let s = null
    const t0 = Date.now()
    while (Date.now() - t0 < 25_000) {
      s = JSON.parse(await page.evaluate(STRIP))
      if (s !== null && s.lines.some((l) => /^Small Craft Advisory/.test(l)) && s.lines.some((l) => /^Fog/.test(l))) break
      await page.waitForTimeout(250)
    }
    await page.waitForTimeout(2000)
    s = JSON.parse(await page.evaluate(STRIP))
    const m = JSON.parse(await page.evaluate(MEASURE(insets.top, insets.bottom)))
    watchdog.note(name)
    console.log(`  ${name}: strip ${s === null ? 'MISSING' : `${s.height} px, ${s.tone}, ${JSON.stringify(s.lines)}; tiles ${s.firstTileTop}-${s.lastTileBottom} of ${s.inner}`}`)
    if (s === null) fail(`${name}: no alert strip with the advisory on the home`)
    else {
      alertLooks += 1
      if (s.lines.length > 2) fail(`${name}: the strip has ${s.lines.length} lines, more than 2`)
      if (!s.lines.some((l) => /^Small Craft Advisory · starts .+ → .+/.test(l))) fail(`${name}: no advisory line with its window ("starts … → …"): ${JSON.stringify(s.lines)}`)
      if (!s.lines.some((l) => /^Fog possible/.test(l))) fail(`${name}: the fog is not in the strip as possible (the model alone): ${JSON.stringify(s.lines)}`)
      if (s.lines.some((l) => /^Fog (now|on the beach)/.test(l))) fail(`${name}: the strip says fog now on the model alone`)
      if (s.tone !== 'amber') fail(`${name}: an upcoming advisory's strip is ${s.tone}, not amber`)
      if (/255,\s*59,\s*48/.test(s.border)) fail(`${name}: an upcoming advisory wears the hazard red (${s.border})`)
      if (s.fogCard) fail(`${name}: a fog card besides the strip (one strip, no second card)`)
      if (s.firstTileTop === null || s.firstTileTop >= s.inner - insets.bottom - 60) fail(`${name}: the tiles do not start above the fold (first tile top ${s.firstTileTop} of ${s.inner})`)
      for (const w of s.whenCut) fail(`${name}: a window on the strip is cut (the name must give way first): ${w}`)
      if (viewport.width >= 390 && s.height > 64) fail(`${name}: the strip is ${s.height} px tall, more than two lines`)
    }
    for (const x of m.scrolls ?? []) fail(`${name}: ${x} scrolls`)
    for (const x of m.below ?? []) fail(`${name}: below the screen's foot: ${x}`)
    for (const x of m.unsafe ?? []) fail(`${name}: outside the safe area (${insets.top}/${insets.bottom}): ${x}`)
    for (const x of m.covered ?? []) fail(`${name}: covered: ${x}`)
    for (const x of m.cut ?? []) fail(`${name}: words cut: ${x}`)
    console.log(`    ${checkPics(name, m)}`)
    await checkClips(page, name, m.one)
    await page.screenshot({ path: join(OUT, `${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`) })
    if (s !== null) {
      await page.locator('.home [data-alert-strip]').click({ timeout: 3000 }).catch(() => {})
      await page.waitForTimeout(600)
      /* POLISH-3 4: the sheet opens visual first (the chips the NWS text gave), and its text, cleaned, is behind "Full NWS text ›". */
      const chips = await page.evaluate(`document.querySelector('[data-alert-sheet] [data-alert-chips]')?.innerText ?? null`)
      if (chips === null || !/Wind/.test(chips)) fail(`${name}: the alert sheet did not lead with the wind chip parsed from the NWS text (${chips ?? 'no chips'})`)
      await page.locator('[data-alert-sheet] [data-alert-full] summary').first().click({ timeout: 3000 }).catch(() => {})
      await page.waitForTimeout(300)
      const sheet = await page.evaluate(`document.querySelector('[data-alert-sheet]')?.innerText ?? null`)
      if (sheet === null || !/What: North winds/.test(sheet) || /\* ?WHAT/.test(sheet)) fail(`${name}: a tap on the strip and on "Full NWS text" did not show the NWS text, cleaned (${sheet === null ? 'no sheet' : sheet.slice(0, 60)})`)
      else console.log(`    tap: the NWS text opened (${sheet.length} chars)`)
      await page.screenshot({ path: join(OUT, `${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-sheet.png`) })
      await page.locator('[data-alert-sheet] .halerts__done').click({ timeout: 3000 }).catch(() => {})
      await page.waitForTimeout(400)
      if ((await page.evaluate(`document.querySelector('[data-alert-sheet]') !== null`)) === true) fail(`${name}: Done did not close the alert sheet`)
    }
    await ctx.close()
  }
} finally {
  for (const b of Object.values(browsers)) await b.close()
}

if (looked === 0) {
  console.log('\n=== HOME FIT AUDIT ABORTED: looked at nothing ===')
  process.exit(2)
}
if (alertLooks === 0) {
  console.log('\n=== HOME FIT AUDIT ABORTED: no advisory + fog look read its alert strip ===')
  process.exit(2)
}
if (pictured === 0) {
  console.log("\n=== HOME FIT AUDIT ABORTED: no look drew every tile's picture to read ===")
  process.exit(2)
}
if (strips === 0 || taps === 0) {
  console.log(`\n=== HOME FIT AUDIT ABORTED: ${strips} strips read, ${taps} taps opened the Weather page at an hour ===`)
  process.exit(2)
}
if (looked > 0 && surfWords === 0) fail('no look found the Surf tile\'s picture to read its words')
if (looked > 0 && ticksRead === 0) fail('no look read a tile\'s time words for a cut')
if (looked > 0 && clipLooks === 0) fail('no look read the tiles for clipping')
if (looked > 0 && droneRoom === 0) fail('no look gave the Drone tile room for its chart to measure')
if (droneShort.length > 0) console.log(`\n  Drone tile with no room for a ${DRONE_MIN_PX} px chart (the tile is short; said, not failed):\n${droneShort.map((x) => `    ${x}`).join('\n')}`)
if (looked > 0 && tideNamed === 0) fail('no look found the Tide tile naming its station')
if (looked > 0 && overlapRuns === 0) fail('OVERLAP read no runs of text in any tile: it looked at nothing')
if (looked > 0 && largeLooks === 0) fail('no look read the home at the largest text')
if (looked > 0 && droneLimit === 0) fail('no look found the Drone tile\'s limit words to check against its bars')
if (fullMoonLooks !== 2) fail(`the full moon headline was read in ${fullMoonLooks} small-phone looks, not 2`)
console.log(`    full moon headline looks: ${fullMoonLooks}`)
console.log(`\n=== HOME FIT PROBLEMS: ${problems} (${looked} looks, ${moments} with a moment card, ${strips} strips, ${taps} hour taps, ${alertLooks} advisory + fog looks, ${pictured} with every picture, ${surfWords} Surf tile words, ${droneWords} Drone tile words, ${droneLimit} with the limit, ${ticksRead} tiles' time words read, ${largeLooks} at the largest text, ${overlapRuns} runs of text read for OVERLAP) ===`)
watchdog.stop()
process.exit(problems === 0 ? 0 : 1)
