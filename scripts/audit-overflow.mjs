/*
 * NOTHING SCROLLS SIDEWAYS: EVERY SCREEN AT 390 PX.
 *
 * Usage:  node scripts/audit-overflow.mjs   (app on :5173, Chrome on :9222)
 * Exits:  0 clean; 1 something runs past the screen's edge or scrolls
 *         sideways; 2 could not look.
 *
 * WHY. On an iPhone (390 px) on 27 Oct the Setup sheet was wider than the
 * screen: the venue name, the Date and the Window boxes ran off the right.
 * The sheet's grid columns were sized by their content, and a venue name is
 * one line that does not wrap, so a long name widened the column and every
 * box in it. Short names fit, which is why it was never seen here: this
 * audit names the venue with a long one, in the shared plan it opens and in
 * the answer to the name lookup should the app ask.
 *
 * ON EVERY SCREEN IT CAN REACH (Setup's three steps and its drawers, Plan with the sheet at
 * each height and each chip's card, Field, the menu, the 3D view):
 *
 *   page       the document is no wider than the screen
 *   sideways   no element scrolls sideways (overflow-x auto or scroll with
 *              more content than room): a row of chips that scrolls is a row
 *              whose end nobody sees. Two kinds are by design: swipe pages
 *              (data-sideways, a page at a time) and the home's hour strip
 *              (Batch SIMPLE-3, Section 2.5: data-hour-strip, snapping per
 *              hour, sideways drag only, with a "›" beside it marked
 *              data-more-hint that says there is more)
 *   past edge  no visible element reaches past the screen's left or right
 *              edge, unless something on screen clips it (the map's canvas,
 *              a name cut short with an ellipsis)
 *   3D legend  nothing from the 2D map is written over the 3D view's legend
 *
 * IT MUST HAVE LOOKED (docs/failure-modes.md, B): each screen is checked for
 * the thing that marks it, and the long name must be on the Setup sheet, cut
 * short, or the run fails rather than passing on a short one.
 */
import { connect } from './cdp.mjs'
import { goToStage, guardAudit, setSheet, startWatchdog, APP_ORIGIN, openMenu } from './preflight.mjs'
import { goHome, homeTile } from './preflight.mjs'
import { shareLink } from '../src/lib/planShare.ts'
import { CALIBRATION_VENUE } from '../src/lib/venue.ts'
import { placeKey } from '../src/core/venueName.ts'

guardAudit('overflow')
const watchdog = startWatchdog('overflow', 300_000)
const WIDTH = 390
const LONG_NAME = 'Virginia Beach Fishing Pier and Oceanfront Boardwalk at Fifteenth Street'
const PIER = { lat: 36.8435575, lon: -75.9713104 }

const venue = { ...CALIBRATION_VENUE, name: { key: placeKey(String(PIER.lat), String(PIER.lon)), name: `${LONG_NAME}, Virginia Beach` }, latitude: String(PIER.lat), longitude: String(PIER.lon), date: '2026-10-27', startTime: '07:11', endTime: '08:30' }
const link = await shareLink(`${APP_ORIGIN}/`, { id: 'vb', name: 'Overflow check', savedAt: '2026-10-27T00:00:00Z', venue, kit: { bodyIds: [], lensIds: [], droneIds: [], styleNotes: '' }, positions: [] })

const { send, ev, wait, dispose, onEvent } = await connect()
let problems = 0
const fail = (why) => {
  console.log('      PROBLEM: ' + why)
  problems += 1
}

/* Everything that runs past the edge or scrolls sideways, on the screen as it is now. */
const LOOK = `(() => {
  const vw = document.documentElement.clientWidth
  const out = { vw, page: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth), sideways: [], past: [] }
  const name = (e) => e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\\s+/).slice(0, 2).join('.') : '') + (e.getAttribute('aria-label') ? '[' + e.getAttribute('aria-label') + ']' : '')
  const shown = (e) => {
    if (e.closest('[inert], [aria-hidden="true"]')) return false
    for (let p = e; p; p = p.parentElement) {
      const s = getComputedStyle(p)
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false
    }
    return true
  }
  /* Clipped by an ancestor that stays on screen: the part past the edge is not drawn. */
  const clipped = (e) => {
    for (let p = e.parentElement; p; p = p.parentElement) {
      const s = getComputedStyle(p)
      if (/hidden|clip|auto|scroll/.test(s.overflowX) || /hidden|clip/.test(s.overflow)) {
        const r = p.getBoundingClientRect()
        if (r.right <= vw + 1 && r.left >= -1) return true
      }
    }
    return false
  }
  for (const e of document.querySelectorAll('body *')) {
    const r = e.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) continue
    const s = getComputedStyle(e)
    /* Swipe pages by design (Sky › Now, the colour clock): marked data-sideways, snapping a page at a time, with dots that name the pages. A row that merely scrolls is still a failure. */
    const paged = e.hasAttribute('data-sideways') && /x/.test(s.scrollSnapType) && e.scrollWidth % Math.max(1, e.clientWidth) <= 2
    const strip = e.hasAttribute('data-hour-strip') && /x/.test(s.scrollSnapType) && s.touchAction === 'pan-x' && e.parentElement?.querySelector('[data-more-hint]') != null
    if (/auto|scroll/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1 && shown(e) && !paged && !strip) out.sideways.push({ el: name(e), scroll: e.scrollWidth, room: e.clientWidth })
    if ((r.right > vw + 1 || r.left < -1) && shown(e) && !clipped(e)) out.past.push({ el: name(e), left: Math.round(r.left), right: Math.round(r.right), text: (e.textContent || '').trim().slice(0, 30) })
  }
  /* Report the outermost offender only: its children run past with it. */
  out.past = out.past.filter((x, i, all) => !all.slice(0, i).some((y) => y.left === x.left && y.right === x.right))
  return JSON.stringify(out)
})()`

let screens = 0
async function check(label, marker) {
  await wait(700)
  const there = marker === null ? true : await ev(`!!document.querySelector(${JSON.stringify(marker)})`)
  if (!there) {
    fail(`${label}: not on screen (no ${marker}), so it was not checked`)
    return
  }
  screens += 1
  const r = JSON.parse(await ev(LOOK))
  const bad = r.page > r.vw + 1 || r.sideways.length > 0 || r.past.length > 0
  console.log(`  ${bad ? 'FAIL' : 'ok  '} ${label}`)
  if (r.page > r.vw + 1) fail(`${label}: the page is ${r.page} px wide on a ${r.vw} px screen`)
  for (const x of r.sideways.slice(0, 6)) fail(`${label}: ${x.el} scrolls sideways (${x.scroll} px of content in ${x.room} px)`)
  for (const x of r.past.slice(0, 6)) fail(`${label}: ${x.el} runs past the edge (${x.left} to ${x.right} px)${x.text ? `: "${x.text}"` : ''}`)
}

try {
  await send('Network.enable', {})
  /* The name lookup answers with a long name: the case that broke the sheet. */
  /* SIMPLE-8, 4.14: the lookup goes through the app's own function (api/geocode.ts), so its answer is caught there. */
  await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/geocode', requestStage: 'Request' }] })
  onEvent('Fetch.requestPaused', (p) => {
    const body = Buffer.from(JSON.stringify({ name: LONG_NAME, address: { city: 'Virginia Beach' } })).toString('base64')
    void send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 200, responseHeaders: [{ name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Content-Type', value: 'application/json' }], body })
  })
  await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: 844, deviceScaleFactor: 2, mobile: true })
  await send('Page.navigate', { url: `${APP_ORIGIN}/` })
  await wait(2500)
  await ev(`localStorage.clear(); localStorage.setItem('scoutngo.landing.v1','true'); localStorage.setItem('scoutngo.labs3d.v1','on')`)
  await send('Page.navigate', { url: 'about:blank' })
  await send('Page.navigate', { url: link })
  let opened = false
  for (let i = 0; i < 30 && !opened; i += 1) {
    await wait(500)
    opened = await ev(`(() => { const b = document.querySelector('.confirm__yes'); if (!b) return false; b.click(); return true })()`)
  }
  if (!opened) throw new Error('the shared plan was not offered')
  await wait(2500)

  console.log(`### every screen at ${WIDTH} px, the venue named "${LONG_NAME}, Virginia Beach"`)
  await goToStage(ev, wait, 'setup')
  let named = false
  for (let i = 0; i < 20 && !named; i += 1) {
    await wait(500)
    named = await ev(`(document.querySelector('.plate__name')?.textContent ?? '').includes('Oceanfront Boardwalk')`)
  }
  if (!named) fail(`the long name never reached the Setup sheet (it says "${await ev(`document.querySelector('.plate__name')?.textContent ?? 'nothing'`)}"), so the case that broke it was not checked`)
  else {
    const cut = JSON.parse(await ev(`JSON.stringify((() => { const n = document.querySelector('.plate__name'); const s = getComputedStyle(n); return { ellipsis: s.textOverflow === 'ellipsis', cut: n.scrollWidth > n.clientWidth } })())`))
    console.log(`  the long name: ${cut.cut ? 'cut short' : 'fits'}${cut.ellipsis ? ', with an ellipsis' : ', with NO ellipsis'}`)
    if (cut.cut && !cut.ellipsis) fail('the long venue name is cut off with no ellipsis')
  }
  /*
   * SETUP IS THREE STEPS (27 Oct): each one a compact card, at most about a
   * third of the screen (35%, plus a pixel), and never scrolling or clipping:
   * the card is overflow hidden, so content taller than the card would be
   * cut off silently. Measured, not assumed: content height against the
   * card's, and the card against the screen.
   */
  const CARD_MAX = Math.round(844 * 0.35) + 1
  const STEP_WORD = { 1: 'Where', 2: 'When', 3: 'How' }
  for (const step of [1, 2, 3]) {
    const at = await ev(`document.querySelector('.wiz')?.dataset.step ?? null`)
    if (at !== String(step)) {
      fail(`Setup: expected step ${step} (${STEP_WORD[step]}), the card says ${at}`)
      break
    }
    await check(`Setup, step ${step} · ${STEP_WORD[step]}`, `.wiz[data-step="${step}"]`)
    const fit = JSON.parse(await ev(`JSON.stringify((() => {
      const c = document.querySelector('.wiz')
      const r = c.getBoundingClientRect()
      const inner = [...c.children].reduce((m, e) => Math.max(m, e.getBoundingClientRect().bottom), 0)
      return { h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom), scroll: c.scrollHeight, room: c.clientHeight, contentBottom: Math.round(inner), vh: innerHeight }
    })())`))
    console.log(`  step ${step}: card ${fit.h} px of ${fit.vh} (max ${CARD_MAX}), content ${fit.scroll} px in ${fit.room}`)
    if (fit.h > CARD_MAX) fail(`Setup step ${step}: the card is ${fit.h} px, over a third of the screen (${CARD_MAX})`)
    if (fit.scroll > fit.room + 1 || fit.contentBottom > fit.bottom + 1) fail(`Setup step ${step}: ${fit.scroll} px of content in a ${fit.room} px card, cut off`)
    if (fit.bottom > fit.vh + 1 || fit.top < 0) fail(`Setup step ${step}: the card runs off the screen (${fit.top} to ${fit.bottom})`)
    if (step === 3) break
    await ev(`document.querySelector('.wiz__next')?.click()`)
    await wait(500)
  }
  /* The two drawers Setup still opens: Kit from step 3's Edit, Saved from the menu. */
  for (const [label, open] of [
    ['Kit', `document.querySelector('.wiz .kitrow__edit')?.click()`],
    ['Saved', `(() => { document.querySelector('button[aria-label="Menu"]')?.click(); return 1 })()`],
  ]) {
    await ev(open)
    if (label === 'Saved') {
      await wait(500)
      await ev(`[...document.querySelectorAll('.sidemenu__item')].find((b) => /Saved/.test(b.textContent))?.click()`)
    }
    await check(`Setup, ${label} drawer`, '.drawer .drawer__body')
    await ev(`document.querySelector('.drawer__close')?.click()`)
    await wait(500)
    if (await ev(`!!document.querySelector('.drawer .drawer__body')`)) fail(`the ${label} drawer did not close, so the next one was not reached`)
  }

  await goToStage(ev, wait, 'plan')
  await wait(2500)
  await check('Plan, map', '.chips2')
  for (const detent of ['half', 'full', 'peek']) {
    try {
      await setSheet(ev, wait, detent)
      await check(`Plan, sheet ${detent}`, '.sheet')
    } catch (error) {
      fail(`Plan: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  const chips = await ev(`[...document.querySelectorAll('.chips2 .chip2')].length`)
  for (let i = 0; i < chips; i += 1) {
    const label = await ev(`(() => { const c = document.querySelectorAll('.chips2 .chip2')[${i}]; c.click(); return c.dataset.chip ?? 'chip' })()`)
    await check(`Plan, ${label} card`, '.sheet')
  }
  /*
   * TIDES, SURF AND EXPOSURE ARE PAGES OF THEIR OWN (29 Oct): Tides from its
   * chip, the others from the menu, each Simple and Advanced where it has
   * them, and the tide explainer open. Each fits 390 x 844: nothing scrolls,
   * nothing runs below the screen. Closed after, so the map is free again.
   */
  const pageFit = `JSON.stringify((() => {
    /* Batch N: the detail pages v2 (.dpage) as well as the pages of their own (.page). */
    /* The top one: More details opens its page over the tap-in page. */
    const page = document.querySelector('.page') ?? [...document.querySelectorAll('.dpage')].pop() ?? null
    if (!page) return { missing: true }
    /*
     * A TAP-IN PAGE MAY SCROLL ITS ONE BODY (Batch SIMPLE-2, Section 1: "fits 390x664 without covering anything;
     * scrolls if it needs to"). So for .tipage the body is let scroll, and what is asserted instead is that a
     * finger can (overflow-y auto or scroll), that it is the only box that scrolls, and that at the bottom of
     * that scroll the last row (More details) is on screen, above the pinned foot and on top: nothing covered,
     * everything reachable. Every other page still fits with nothing scrolling.
     */
    /* SIMPLE-7, S2.3: the Surf page as Sky Glass (.sglass) scrolls its one body the same way, More details last. */
    const tap = page.matches('.tipage, .sglass') ? page.querySelector('.dpage__body') : null
    const scrolls = [...page.querySelectorAll('*')].filter((e) => e !== tap && (() => { const s = getComputedStyle(e); return /(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 1 })()).map((e) => e.className + ' ' + e.scrollHeight + '/' + e.clientHeight)
    let reach = null
    if (tap !== null) {
      const fingers = /(auto|scroll)/.test(getComputedStyle(tap).overflowY)
      const long = tap.scrollHeight > tap.clientHeight + 1
      tap.scrollTop = tap.scrollHeight
      /* SIMPLE-8, 4.10: the Tide page C has no rows; its last part is the source line under Next 7 days. */
      /* POLISH-3 3: the Surf page has no "More details ›"; its last part is its last card. */
      const last = page.querySelector('.tipage__more') ?? [...tap.querySelectorAll('.tipage__row')].pop() ?? tap.querySelector('[data-tide-source]') ?? [...tap.querySelectorAll('.wglass__card')].pop() ?? null
      const foot = page.querySelector('.dpage__foot')
      let lastOn = false
      let lastBottom = null
      if (last !== null) {
        const r = last.getBoundingClientRect()
        const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        lastOn = at !== null && last.contains(at)
        lastBottom = Math.round(r.bottom)
      }
      reach = { long, fingers, last: last === null ? null : last.className, lastOn, lastBottom, footTop: foot === null ? null : Math.round(foot.getBoundingClientRect().top) }
    }
    const clipped = [...page.querySelectorAll('*')].filter((e) => { if (e.closest('svg, details:not([open])')) return false; const r = e.getBoundingClientRect(); return r.height > 0 && r.bottom > innerHeight + 1 }).map((e) => e.className)
    if (tap !== null) tap.scrollTop = 0
    return { title: page.querySelector('.page__title, .dpage__tab--on, .dpage__title')?.textContent, scroll: page.scrollHeight > page.clientHeight + 1, scrolls, clipped, reach }
  })())`
  const checkPage = async (label) => {
    await wait(1500)
    const t = JSON.parse(await ev(pageFit))
    if (t.missing) {
      fail(`${label}: no page on screen, so it was not checked`)
      return
    }
    await check(label, '.page, .dpage')
    console.log(`  ${label}: ${t.scroll ? 'SCROLLS' : 'no scroll'}, scrolling boxes ${t.scrolls.length}, parts below the screen ${t.clipped.length}${t.reach === null ? '' : `, tap-in body ${t.reach.long ? 'scrolls' : 'fits'}, last row ${t.reach.last ?? 'none'} at ${t.reach.lastBottom} (foot at ${t.reach.footTop}) ${t.reach.lastOn ? 'on top' : 'NOT on top'}`}`)
    if (t.scroll) fail(`${label} scrolls`)
    if (t.reach !== null) {
      if (t.reach.last === null) fail(`${label}: a tap-in page with no rows, so nothing was looked at`)
      else {
        if (t.reach.long && !t.reach.fingers) fail(`${label}: the tap-in body runs past the screen in a box a finger cannot scroll`)
        if (!t.reach.lastOn) fail(`${label}: scrolled to the bottom, the last row (${t.reach.last}) is covered`)
        if (t.reach.footTop !== null && t.reach.lastBottom > t.reach.footTop + 1) fail(`${label}: scrolled to the bottom, the last row ends at ${t.reach.lastBottom} px, under the foot at ${t.reach.footTop} px`)
      }
    }
    for (const x of t.scrolls) fail(`${label}: ${x} scrolls`)
    if (t.clipped.length > 0) fail(`${label}: ${t.clipped.length} parts run below the screen (${t.clipped.slice(0, 3).join(', ')})`)
  }
  const tab = (name) => ev(`[...document.querySelectorAll('.page__tabs button')].find((b) => b.textContent === '${name}')?.click()`)
  await ev(`document.querySelector('.chip2[data-chip="tide"]')?.click()`)
  await checkPage('Tides, from its chip')
  if (await ev(`!!document.querySelector('.tipage--tide')`)) {
    /*
     * Batch SIMPLE-2, Section 1: the Tide page is the tap-in page. SIMPLE-5
     * addendum 3, D3: it is the ONE Tide page, with no "More details ›" (the
     * old body behind it was a second Tide page; src/config/flags.ts
     * TIDE_MORE_DETAILS). The page itself was checked above; a More details
     * on it is now the problem.
     */
    if (await ev(`!!document.querySelector('.tipage--tide .tipage__more')`)) fail('Tides: the one Tide page has a "More details ›" again (D3)')
  } else {
    await tab('Advanced')
    await checkPage('Tides, Advanced')
    await tab('Simple')
    await ev(`document.querySelector('.tides__why')?.click()`)
    await checkPage('Tides, an explainer open')
    await ev(`document.querySelector('.tides__explainer .card2__x')?.click()`)
  }
  await ev(`document.querySelector('.page__close, .page__back, .dpage__back')?.click()`)
  await wait(500)
  /*
   * Batch H: the menu is four cards and four rows; Exposure is Kit's "Try
   * your settings on a photo". Batch Flow, Section 8: Surf is its own card.
   */
  /* Batch SIMPLE-2, Sections 2 and 3: Surf is the home's Surf tile; Kit is Settings › Camera + lenses (the menu has no cards and no Kit row). */
  for (const item of ['Surf', 'Exposure']) {
    let found = false
    let door = 'the home\'s Surf tile'
    if (item === 'Surf') found = (await homeTile(ev, wait, 'surf')) === 'ok'
    else {
      door = 'Settings › Camera + lenses'
      await openMenu(ev, wait)
      await wait(600)
      found = await ev(`(() => { const b = [...document.querySelectorAll('.sidemenu__item')].find((x) => x.querySelector('.sidemenu__label')?.textContent === 'Settings'); if (!b) return false; b.click(); return true })()`)
      if (found) {
        await wait(900)
        found = await ev(`(() => { const r = [...document.querySelectorAll('.set2__row')].find((b) => b.querySelector('.set2__label')?.textContent === 'Camera + lenses'); if (!r) return false; r.click(); return true })()`)
      }
      if (found) {
        await wait(900)
        await ev(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Try your settings on a photo')?.click()`)
      }
    }
    if (!found) {
      fail(`no way to ${item}: ${door}`)
      await ev(`document.querySelector('.sidemenu__scrim')?.click()`)
      continue
    }
    await checkPage(item)
    if (item === 'Surf') {
      await tab('Advanced')
      await checkPage('Surf, Advanced')
    }
    await ev(`document.querySelector('.page__close, .page__back, .dpage__back')?.click()`)
    await wait(500)
  }
  await setSheet(ev, wait, 'peek')

  /*
   * LAYERS IS A PAGE: it opens full and fits 390 x 844 with no scrolling, the
   * Tools row and the source line included (27 Oct: it scrolled, with a caps
   * paragraph on a tile).
   */
  await ev(`(() => { const b = document.querySelector('button[aria-label="Features"]'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); return 1 })()`)
  await wait(900)
  /*
   * SETTLED FIRST. Under load the sheet was still rising to full when this
   * measured, and a body mid-animation read as one that scrolls (1 Nov,
   * gate under load: 590 of 487 px; alone: none). Waits until the sheet's
   * height holds still for three reads, then measures.
   */
  for (let i = 0, last = -1, still = 0; i < 60 && still < 3; i += 1) {
    /* At full AND still: a sheet can hold still at half for a moment before it rises (1 Nov). */
    const h = await ev(`(() => { const s = document.querySelector('.sheet'); return s?.dataset.detent === 'full' ? Math.round(s.getBoundingClientRect().height) : -1 })()`)
    still = h !== -1 && h === last ? still + 1 : 0
    last = h
    await wait(150)
  }
  await check('Plan, Features', '.feat3')
  /*
   * THE MAP SHEET, FEATURES v3 (Batch Map, Section 4): it fits one screen at
   * its top height with nothing scrolling; every control (weather tile, row,
   * tool, style option) at least 44 px tall; each section's label clear of
   * the group under it (6 px or more); no monospace and no debug words (a
   * zoom level, "native").
   */
  const layers = JSON.parse(await ev(`JSON.stringify((() => {
    const sheet = document.querySelector('.sheet')
    const f = document.querySelector('.feat3')
    if (!sheet || !f) return { missing: true }
    const scrolls = [...sheet.querySelectorAll('*')].filter((e) => { const s = getComputedStyle(e); return /(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 1 }).map((e) => ({ name: e.className, h: e.scrollHeight + '/' + e.clientHeight }))
    const short = [...f.querySelectorAll('.feat3__wtile, .feat3__row, .feat3__tcircle, .ui-seg__opt')].filter((b) => b.getBoundingClientRect().height < 43.5).map((b) => (b.textContent || '').trim().slice(0, 16) + ' ' + Math.round(b.getBoundingClientRect().height))
    const heads = [...f.querySelectorAll('.feat3__head')].map((h) => { const n = h.nextElementSibling; return n === null ? 99 : Math.round(n.getBoundingClientRect().top - h.getBoundingClientRect().bottom) })
    const mono = [...f.querySelectorAll('*')].filter((e) => /monospace|menlo|sf ?mono/i.test(getComputedStyle(e).fontFamily)).length
    const bottom = Math.max(...[...f.querySelectorAll('*')].map((e) => e.getBoundingClientRect().bottom))
    return { detent: sheet.dataset.detent, scrolls, short, heads, mono, debug: /\\bz\\d{1,2}\\b|native to/.test(f.textContent), bottom: Math.round(bottom), vh: innerHeight, tools: [...f.querySelectorAll('.feat3__tool')].some((t) => t.textContent.includes('Measure')), weather: [...f.querySelectorAll('[data-weather]')].map((w) => w.textContent.trim()) }
  })())`))
  if (layers.missing) fail('Features did not open, so it was not checked')
  else {
    console.log(`  Map sheet: ${layers.detent}, bottom ${layers.bottom} of ${layers.vh} px, label gaps ${layers.heads.join('/')} px, weather ${layers.weather.join(' · ')}, scrolling ${layers.scrolls.map((x) => x.name.split(' ')[0] + ' ' + x.h).join(', ') || 'none'}`)
    if (layers.detent !== 'full') fail(`the Map sheet opened at ${layers.detent}, not full`)
    for (const x of layers.scrolls) fail(`the Map sheet scrolls (it fits one screen): ${x.name} ${x.h}`)
    if (layers.bottom > layers.vh) fail(`the Map sheet runs off the screen: ${layers.bottom} of ${layers.vh} px`)
    for (const x of layers.short) fail(`a Map sheet control is under 44 px tall: ${x}`)
    for (const g of layers.heads) if (g < 6) fail(`a section label sits ${g} px from the group under it (6 or more)`)
    if (layers.mono > 0) fail(`${layers.mono} monospace elements in the Map sheet`)
    if (layers.debug) fail('debug words (a zoom level) in the Map sheet')
    if (!layers.tools) fail('no Measure in the Map sheet')
    /* Batch DRONE, Section 3: Tide is a layer of the one timeline bar. */
    if (JSON.stringify(layers.weather) !== JSON.stringify(['Off', 'Rain', 'Wind', 'Clouds', 'Tide'])) fail(`the weather tiles read ${JSON.stringify(layers.weather)}`)
  }
  /*
   * A NOTE WITH A CLOSE (measuring here; the waterline's is the same note):
   * inside the screen, and its × is what a tap there lands on. 27 Oct: the ×
   * sat at x 1224 on a 390 px screen and let taps through to the map.
   */
  await ev(`[...document.querySelectorAll('.feat3__tool')].find((t) => t.textContent.includes('Measure'))?.click()`)
  await wait(700)
  if (await ev(`document.querySelector('button[aria-label="Features"]')?.getAttribute('aria-pressed') === 'true'`)) {
    await ev(`document.querySelector('button[aria-label="Features"]')?.click()`)
    await wait(500)
  }
  await setSheet(ev, wait, 'peek')
  const note = JSON.parse(await ev(`JSON.stringify((() => {
    const b = document.querySelector('.tapnote__close')
    if (!b) return { missing: true }
    const n = b.closest('.tapnote').getBoundingClientRect()
    const r = b.getBoundingClientRect()
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return { left: Math.round(n.left), right: Math.round(n.right), x: Math.round(r.left + r.width / 2), vw: innerWidth, lands: hit === b || b.contains(hit) }
  })())`))
  if (note.missing) fail('Measure under Tools put up no note with a close, so the note was not checked')
  else {
    console.log(`  the measure note: ${note.left} to ${note.right} px of ${note.vw}, its × at x ${note.x}, a tap there lands on it: ${note.lands}`)
    if (note.left < 0 || note.right > note.vw) fail(`the measure note runs past the edge (${note.left} to ${note.right} px)`)
    if (!note.lands) fail(`a tap on the note's × (x ${note.x} on ${note.vw} px) does not land on it`)
    await ev(`document.querySelector('.tapnote__close')?.click()`)
    await wait(400)
    if (await ev(`!!document.querySelector('.tapnote__close')`)) fail('the note\'s × did not close it')
  }

  /* THE CALENDAR: a page of its own, the whole month on one screen with nothing below it (29 Oct). */
  /* Batch SIMPLE-2, Sections 3 and 4: the month is Menu › Calendar (the tap-in Sky page has no Calendar button). */
  await openMenu(ev, wait)
  await wait(900)
  await ev(`[...document.querySelectorAll('nav[aria-label="Stage"] .sidemenu__item, nav[aria-label="Stage"] button')].find((b) => /^Calendar/.test((b.querySelector('.sidemenu__label') ?? b).textContent.trim()))?.click()`)
  await wait(2500)
  await check('Calendar', '.cal .cal2__grid')
  {
    /* Batch Pages, Section 4 (board CalendarV2): the five legend chips are the filters, all on screen (two lines on a phone, as the board). */
    const fit = JSON.parse(await ev(`JSON.stringify((() => { const c = document.querySelector('.cal'); if (!c) return null; const last = [...c.children].reduce((m, e) => Math.max(m, e.getBoundingClientRect().bottom), 0); return { scroll: c.scrollHeight, room: c.clientHeight, last: Math.round(last), vh: innerHeight, days: c.querySelectorAll('.cal2__day').length, chips: [...c.querySelectorAll('.cal2__chip')].map((x) => { const b = x.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight && b.right <= innerWidth + 1 }) } })())`))
    if (fit === null) fail('the calendar did not open from the Sky page')
    else {
      console.log(`  the calendar: ${fit.days} days, content to ${fit.last} of ${fit.vh} px`)
      if (fit.days < 28) fail(`the calendar drew ${fit.days} days`)
      if (fit.scroll > fit.room + 1 || fit.last > fit.vh + 1) fail(`the calendar runs ${fit.last - fit.vh} px below the screen`)
      if (fit.chips.length !== 5 || fit.chips.some((x) => !x)) fail(`the calendar's five legend chips are not all on screen (${JSON.stringify(fit.chips)})`)
    }
    await ev(`document.querySelector('.cal__close')?.click()`)
    await wait(600)
  }

  /*
   * SKY › NIGHT (Batch SIMPLE-2, Section 4): the old Sun · Moon · Night page folds into the Sky page's Tonight and
   * Night tabs (src/config/flags.ts SKY_SUN_MOON_NIGHT_PAGE, off). Every tab of the Sky page, nothing past the edge.
   */
  /* Batch SIMPLE-2, Section 2: the home's Sky tile. */
  await goHome(ev, wait)
  await homeTile(ev, wait, 'sky')
  await wait(1500)
  /* By position: the fixed pills Now · Sunrise · Sunset · Night (Batch SIMPLE-3, Section 3.1; src/core/skyTabs.ts SKY_TAB_LABEL). */
  for (const [i, pill] of ['Now', 'Sunrise', 'Sunset', 'Night'].entries()) {
    const on = await ev(`(() => { const b = [...document.querySelectorAll('.tipage.spage .tipage__tabs [role="tab"]')][${i}]; b?.click(); return !!b })()`)
    if (!on) {
      fail(`the Sky page has no ${pill} tab`)
      continue
    }
    await wait(1200)
    await check(`Sky › ${pill}`, '.tipage.spage .tipage__hero')
  }
  await ev(`document.querySelector('.tipage.spage .ppage__back')?.click()`)
  await wait(800)

  await openMenu(ev, wait)
  await check('the menu', 'nav[aria-label="Stage"]')
  await ev(`document.querySelector('button[aria-label="Menu"]')?.click(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`)
  await wait(500)
  await goToStage(ev, wait, 'plan')
  const before3D = await ev(`location.pathname + location.search`)
  const threeD = await ev(`(() => { const b = document.querySelector('button[aria-label="Open the 3D clay model"]'); if (!b) return false; b.click(); return true })()`)
  if (threeD) {
    await wait(3000)
    /*
     * 5 Dec: the home's Map opened the Weather map (the last layer used), whose 3D took its address
     * away by a Back, and the Back landed on a /settings left before it: Settings opened under the
     * 3D view. The 3D view over the Weather map keeps the map's address and opens nothing else.
     */
    const after3D = await ev(`location.pathname + location.search`)
    if (/[?&]layer=/.test(before3D) && after3D !== before3D) fail(`Plan, 3D view: opening 3D over the Weather map changed the address from ${before3D} to ${after3D}`)
    if (await ev(`!!document.querySelector('.setpage')`)) fail('Plan, 3D view: Settings opened under the 3D view')
    await check('Plan, 3D view', '.clay')
    /* Nothing from the 2D map written over the 3D legend: the shadow key was, on 27 Oct. */
    const over = JSON.parse(await ev(`JSON.stringify((() => {
      const legend = document.querySelector('.clay__legend')?.getBoundingClientRect()
      if (!legend) return ['no 3D legend']
      return [...document.querySelectorAll('p, [role="status"]')].filter((e) => !e.closest('.clay') && getComputedStyle(e).visibility !== 'hidden').filter((e) => {
        const r = e.getBoundingClientRect()
        return r.width > 0 && r.height > 0 && r.left < legend.right && r.right > legend.left && r.top < legend.bottom && r.bottom > legend.top
      }).map((e) => (e.className || e.tagName) + ': ' + (e.textContent || '').trim().slice(0, 40))
    })())`))
    for (const o of over) fail(`Plan, 3D view: ${o} is drawn over the 3D legend`)
    await ev(`document.querySelector('button[aria-label="Back to the 2D map"]')?.click()`)
    await wait(800)
  } else fail('no 3D button on Plan, so the 3D view was not checked')

  await goToStage(ev, wait, 'field')
  await wait(1500)
  await check('Field', null)
} catch (error) {
  fail(`could not run: ${error instanceof Error ? error.message : String(error)}`)
} finally {
  watchdog.stop()
  await dispose()
}

console.log(`\n  ${screens} screens checked`)
if (screens < 8) fail(`only ${screens} screens were checked; the walk did not get far enough to say`)
console.log(`\n=== OVERFLOW PROBLEMS: ${problems} ===`)
process.exit(problems === 0 ? 0 : 1)
