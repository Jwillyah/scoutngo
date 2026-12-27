/*
 * EVERY BOTTOM CARD AND SHEET AT A SAFARI TAB'S HEIGHT: each button can be
 * brought onto the glass and a tap there lands on it.
 *
 * Usage:  node scripts/audit-safari-tab.mjs [screenshot-dir]
 *
 * From the field test of 30 Oct: in a Safari tab Setup step 3 ("How") put
 * Back and Done out of reach. A Safari tab with its toolbars leaves about
 * 664 px of page on a 390 x 844 iPhone, and every earlier audit ran at 844.
 *
 * For each surface, in WebKit at 390 x 664: every button in it is scrolled
 * into view the way a finger would (its own scroller), and must then sit
 * inside the window with the point at its centre landing on it, not on
 * something over it. A surface with no buttons found is a failure: nothing
 * was looked at.
 */
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { webkit, devices } from './gate/playwright.mjs'
import { ensureApp, goToStage, guardAudit, startWatchdog, APP_ORIGIN, openMenu, setSheet } from './preflight.mjs'
import { homeTile } from './preflight.mjs'

/* Batch Polish, Section 2: the menu is the home's (and setup's and field's); on the map its Back goes home first (scripts/preflight.mjs openMenu). */
const menuOn = (pg) => openMenu((x) => pg.evaluate(x), (ms) => pg.waitForTimeout(ms))
import { shareLink } from '../src/lib/planShare.ts'
import { CALIBRATION_VENUE } from '../src/lib/venue.ts'
import { OPEN_METEO, fakeAnswer } from './openMeteoFake.mjs'

guardAudit('safari tab')
const watchdog = startWatchdog('safari tab', 420_000)
const OUT = process.argv[2] ?? join(process.env.SCOUTNGO_OUT ?? tmpdir(), 'safari-tab')
mkdirSync(OUT, { recursive: true })
await ensureApp()
const NOW = new Date('2026-10-30T11:30:00Z')
const venue = { ...CALIBRATION_VENUE, latitude: '36.8435575', longitude: '-75.9713104', date: '2026-10-30', startTime: '07:00', endTime: '08:00' }
const url = new URL(await shareLink(`${APP_ORIGIN}/`, { id: 'tab', name: 'Tab check', savedAt: '2026-10-29T00:00:00Z', venue, kit: { bodyIds: [], lensIds: [], droneIds: ['dji-air-3s'], styleNotes: '' }, positions: [] }))

let problems = 0
let surfaces = 0
const fail = (why) => {
  console.log('      PROBLEM: ' + why)
  problems += 1
}

/* In the page: every visible button under `sel`, brought into view, then hit-tested. */
const REACH = (sel) => `(() => {
  const root = document.querySelector(${JSON.stringify(sel)})
  if (!root) return null
  const out = []
  for (const b of root.querySelectorAll('button, [role="tab"], a[href]')) {
    const cs = getComputedStyle(b)
    if (cs.visibility === 'hidden' || cs.display === 'none' || b.closest('[hidden], details:not([open]) > :not(summary)')) continue
    if (b.getClientRects().length === 0) continue
    /*
     * BEFORE ANY SCROLL: a button not wholly on show must sit in a box a
     * finger can scroll. scrollIntoView scrolls an overflow:hidden box too,
     * which no finger can; the first version of this check passed the old
     * Setup card on exactly that (30 Oct).
     */
    let trapped = null
    const r0 = b.getBoundingClientRect()
    for (let a = b.parentElement; a !== null && a !== document.body; a = a.parentElement) {
      const cs2 = getComputedStyle(a)
      if (cs2.overflowY === 'visible' && cs2.overflowX === 'visible') continue
      const ar = a.getBoundingClientRect()
      const outside = r0.top < ar.top - 1 || r0.bottom > ar.bottom + 1
      if (outside && !/(auto|scroll)/.test(cs2.overflowY)) { trapped = (a.className?.toString?.() || a.tagName).slice(0, 40); break }
      if (/(auto|scroll)/.test(cs2.overflowY)) break
    }
    b.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    const r = b.getBoundingClientRect()
    const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2))
    const y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2))
    const hit = document.elementFromPoint(x, y)
    const name = (b.getAttribute('aria-label') || b.textContent || '').trim().slice(0, 40)
    const inside = r.top >= -1 && r.bottom <= innerHeight + 1 && r.width > 0 && r.height > 0
    const lands = hit !== null && (hit === b || b.contains(hit) || hit.contains(b))
    out.push({ name, inside: inside && trapped === null, lands, bottom: Math.round(r.bottom), trapped, over: hit && !lands ? (hit.className?.toString?.() || hit.tagName).slice(0, 40) : null })
  }
  return out
})()`

const browser = await webkit.launch()
try {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 664 }, serviceWorkers: 'block' })
  await ctx.route(/^https:\/\/api\.weather\.gov|\/api\/(buoy|metar)/, (r) => r.fulfill({ status: 503, body: 'not in this audit' }))
  await ctx.route(OPEN_METEO, (r) => r.fulfill({ json: fakeAnswer(r.request().url(), NOW) }))
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('scoutngo.landing.v1', 'true')
    } catch {
      /* about:blank */
    }
  })
  /* The home page first, in a context of its own that has not seen it: it must fit 390 x 664 with nothing to scroll (30 Oct). */
  {
    const hctx = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 664 }, serviceWorkers: 'block' })
    const home = await hctx.newPage()
    await home.goto(`${APP_ORIGIN}/`)
    await home.waitForTimeout(2500)
    /* Long enough for the sample beach's values to come back from the fixtures. */
    await home.waitForTimeout(2500)
    /* Batch CORE, Section 6: the landing is board E (docs/mockups/Landing_E.png); it still fits 390 x 664 with nothing to scroll. */
    const fit = await home.evaluate(`(() => {
      const c = document.querySelector('.land')
      if (!c) return null
      const parts = [...c.querySelectorAll('.land__name, .land__head, .land__sub, .land__row, .land__color, .land__go, .land__foot, .land__more')]
      return {
        parts: parts.length,
        rows: c.querySelectorAll('.land__row').length,
        out: parts.filter((e) => { const r = e.getBoundingClientRect(); return r.top < 0 || r.bottom > innerHeight + 1 || r.right > innerWidth + 1 }).map((e) => e.className),
        scrolls: document.documentElement.scrollHeight > innerHeight + 1 || c.scrollHeight > c.clientHeight + 1,
        img: c.querySelectorAll('img').length,
        values: [...c.querySelectorAll('.land__num')].map((e) => e.textContent),
      }
    })()`)
    console.log(`  home: ${JSON.stringify(fit)}`)
    if (fit === null) fail('home: no landing on a first visit, so its fit was not looked at')
    else {
      surfaces += 1
      if (fit.parts < 12) fail(`home: only ${fit.parts} of the landing's parts are there`)
      if (fit.rows !== 5) fail(`home: ${fit.rows} example rows, not Weather, Surf, Shoot, Drone and Tide (POLISH-3b 2)`)
      if (fit.out.length > 0) fail(`home: off the 390 x 664 screen: ${fit.out.join(', ')}`)
      if (fit.scrolls) fail('home: the landing scrolls at 390 x 664')
      if (fit.img > 0) fail('home: an <img> is on the landing')
      if (fit.values.some((v) => v === '—' || v === '')) fail(`home: an example value is missing: ${JSON.stringify(fit.values)}`)
    }
    await home.screenshot({ path: join(OUT, 'tab-home.png') })
    await hctx.close()
  }
  const page = await ctx.newPage()
  await page.clock.install({ time: NOW })
  await page.clock.resume()
  const wait = (ms) => page.waitForTimeout(ms)
  const ev = (x) => page.evaluate(x)
  await page.goto(url.href)
  await wait(3000)
  await page.getByRole('button', { name: /^open$/i }).click({ timeout: 3000 }).catch(() => {})
  await page.getByText(/^(Open the map|Open ScoutNGo)$/).click({ timeout: 3000 }).catch(() => {})

  /* A sheet's body scrolls at its top stop; at half it is pulled up, which is how a finger gets to the rest. */
  const toFull = async () => {
    for (let i = 0; i < 4; i += 1) {
      if ((await ev(`document.querySelector('.sheet')?.dataset.detent ?? null`)) === 'full') return true
      await ev(`document.querySelector('.sheet__handle')?.click()`)
      await wait(600)
    }
    return false
  }
  const check = async (name, sel, shot) => {
    if (sel === '.sheet' && !(await toFull())) fail(`${name}: the sheet would not go to its top stop`)
    const rows = await ev(REACH(sel))
    if (rows === null) return fail(`${name}: "${sel}" is not on the page, so nothing was looked at`)
    surfaces += 1
    const bad = rows.filter((r) => !r.inside || !r.lands)
    console.log(`  ${name}: ${rows.length} buttons, ${bad.length} out of reach`)
    if (rows.length === 0) fail(`${name}: no buttons found in "${sel}"`)
    for (const b of bad) fail(`${name}: "${b.name}" ${b.trapped !== null ? `is cut off inside "${b.trapped}", which no finger can scroll` : b.inside ? `is under ${b.over}` : `ends at ${b.bottom} px, past the window's ${664}`}`)
    if (shot) await page.screenshot({ path: join(OUT, `${shot}.png`) })
  }

  /* Setup, steps 1 to 3. */
  await goToStage(ev, wait, 'setup')
  await wait(1500)
  for (const step of [1, 2, 3]) {
    await check(`Setup step ${step}`, '.wiz', `tab-setup-${step}`)
    if (step < 3) {
      await page.locator('.wiz__next').first().tap()
      await wait(700)
    }
  }
  await page.locator('.wiz__next').first().tap()
  await wait(1500)
  await goToStage(ev, wait, 'plan')
  await wait(2000)

  /* The plan sheet at each stop. */
  await check('Plan sheet', '.sheet', 'tab-sheet')
  /* The Tides page, from its cell; the strip steps aside while the sheet is open (Batch Polish 2, Section 1), so the sheet goes to peek first. */
  await setSheet(ev, wait, 'peek')
  /* SIMPLE-8d-1c, 2: the plan map's top strip (Sunrise · Wind · Sky · Tide, the station under it) for the contact sheet; a picture, no check. */
  await wait(800)
  await page.screenshot({ path: join(OUT, 'tab-plan-chips.png') })
  await page.locator('.chip2[data-chip="tide"]').first().tap()
  await wait(1500)
  await check('Tides page', '.page, .dpage', 'tab-tides')
  await page.keyboard.press('Escape')
  await goToStage(ev, wait, 'plan')
  await wait(800)
  /*
   * Every chip opens its page (30 Oct, docs/navigation.md). SIMPLE-8d-1d, 2 (PLAN_CHIP_DOORS on; shoot trim, "Tapping a
   * chip opens the weather map (or the tide page) and back returns to the plan"): on the plan map Sunrise opens the
   * sun, moon and night page as Golden did, and Sky the Weather map on Clouds (it was the Sky page); Back from each
   * is the plan, with the planner still up.
   */
  for (const [chip, sel, shot] of [['SUNRISE', '.mpage', 'tab-golden'], ['SKY', '.windtop', 'tab-cloud']]) {
    await setSheet(ev, wait, 'peek')
    await page.locator(`.chip2[data-chip="${chip === 'SUNRISE' ? 'golden' : 'cloud'}"]`).first().tap()
    await wait(1500)
    if (chip === 'SUNRISE' && !(await ev(`!!document.querySelector('.mpage .skyc__swipe')`))) fail(`the ${chip} chip opened no sun, moon and night page`)
    if (chip === 'SKY' && !(await ev(`!!document.querySelector('.windtop') && document.querySelector('.mode-plan')?.dataset.weatherLayer === 'clouds'`))) fail(`the ${chip} chip opened no Weather map on Clouds`)
    await check(`${chip} chip`, sel, shot)
    /* Back, the on-screen one: the page's arrow, or the Weather map's. */
    await ev(`(document.querySelector('.mpage .ppage__back') ?? (document.querySelector('.windtop') ? document.querySelector('.topbar__back') : null))?.click()`)
    await wait(1200)
    /* The plan map's first chip says Sunrise (the plain map's says Light): the planner is still up. */
    if (!(await ev(`((c) => /sunrise/i.test((c?.textContent ?? '') + (c?.getAttribute('aria-label') ?? '')))(document.querySelector('.mode-plan .chip2[data-chip="golden"]')) && !document.querySelector('.mpage') && !document.querySelector('.windtop')`))) fail(`Back from the ${chip} chip's page did not return to the plan map`)
    await goToStage(ev, wait, 'plan')
    await wait(800)
  }
  await setSheet(ev, wait, 'peek')
  /* Batch SIMPLE-2, Section 5: the Wind chip opens the map's wind; its Charts is the page (SIMPLE-8, 4.12: the one Wind page). */
  await page.locator('.chip2[data-chip="wind"]').first().tap()
  await wait(1500)
  /* SIMPLE-8c, 1.4: on the new Weather map Charts is the answer bubble's door (no Map | Charts on the map). */
  if (await ev(`!!document.querySelector('.wmap-card')`)) await page.locator('[data-bubble="wind"] .lmark__open').first().tap().catch(() => fail('the Wind chip\'s map has no answer bubble to open Charts'))
  else await page.locator('[data-wind-tab="charts"]').first().tap().catch(() => fail('the Wind chip opened no Map | Charts'))
  await wait(1500)
  await check('Wind charts', '.wcharts', 'tab-wind-charts')
  /* SIMPLE-8, 4.12: ONE Wind page; Charts has no "More details ›" (the old Wind page, a third wind page). Back from Charts is the home. */
  if (await ev(`!!document.querySelector('.wcharts .tipage__more')`)) fail('Wind › Charts has a "More details ›" again (4.12: one Wind page)')
  await page.keyboard.press('Escape')
  await goToStage(ev, wait, 'plan')
  await wait(800)
  /* Sky, from the menu. */
  await menuOn(page)
  await wait(500)
  await check('Menu', '.sidemenu__panel', 'tab-menu')
  /* Batch SIMPLE-2, Sections 2 and 3: the Sky page is the home's Sky tile (the menu has no cards); every button on it within reach in a short tab. */
  await homeTile(ev, wait, 'sky')
  await wait(1200)
  await check('Sky page', '.spage', 'tab-sky')
  watchdog.note('done')
  await ctx.close()
} finally {
  await browser.close()
}
watchdog.stop()
if (surfaces === 0) {
  console.log('=== SAFARI TAB AUDIT ABORTED: nothing was looked at ===')
  process.exit(2)
}
console.log(`  screenshots: ${OUT}`)
console.log(`\n=== SAFARI TAB PROBLEMS: ${problems} ===`)
process.exit(problems === 0 ? 0 : 1)
