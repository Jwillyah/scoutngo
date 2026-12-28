/*
 * PLAN A SHOOT NEVER OPENS BY ITSELF (Batch SIMPLE-2, Section 0).
 *
 * Usage:  node scripts/audit-planner.mjs [screenshot-dir]
 *
 * After SIMPLE-1 Jwilly still saw the planner on the map. Walked in WebKit as
 * an iPhone 13 (docs/batches/simple2-decisions.md, Section 0), three paths
 * leaked it:
 *
 *   - a first run with no place started in setup; the spot picked from
 *     "Where do you go?" put the home over it, and any way off the home but
 *     its Map button (Escape, ☰ › Weather › Back) uncovered the Setup wizard;
 *   - /setup, /kit and /saved opened it from an address;
 *   - the map's sheet raised by its handle, or left up when a card closed,
 *     showed the shoot card ("0 positions · Suggest · BOTH GROUND AIR").
 *
 * This opens the map those ways and more, and at each one asserts it IS on
 * the map (the shell's plan, no home, the map's canvas over 60% of the screen
 * and the middle of the screen on the map: docs/failure-modes.md, a positive
 * identity, not the absence of a name) and that no planner is on screen: no
 * setup screen, no shoot card, no Suggest. Then it asks for the planner the
 * two ways a person can and requires it to be there, so the check is seen
 * to find it (B: a check that cannot fail).
 *
 * Exits 0 clean, 1 on a problem, 2 when it could not look (too few ways
 * examined, or the planner it asked for could not be found).
 */
import { mkdirSync } from 'node:fs'
import { fixtureClock } from './gate/fixtures.mjs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { webkit, devices } from './gate/playwright.mjs'
import { ensureApp, guardAudit, setSheet, startWatchdog, APP_ORIGIN } from './preflight.mjs'

guardAudit('planner')
const watchdog = startWatchdog('planner', 900_000)
const OUT = process.argv[2] ?? join(process.env.SCOUTNGO_OUT ?? tmpdir(), 'planner')
mkdirSync(OUT, { recursive: true })
await ensureApp()

const PIER = { lat: 36.8435575, lon: -75.9713104 }
/* POLISH-3 1: 19, the Wind tile's page and its Back one more way (the map's wind is still looked at, by the Map button). */
const WANT_WAYS = 19
let problems = 0
let looked = 0
let couldNot = 0
const fail = (why) => {
  console.log('      PROBLEM: ' + why)
  problems += 1
}

const STATE = `JSON.stringify((() => {
  const vis = (e) => {
    if (!e) return false
    const r = e.getBoundingClientRect()
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && !e.closest('[hidden]') && getComputedStyle(e).visibility !== 'hidden'
  }
  const area = (e) => {
    const r = e.getBoundingClientRect()
    return (Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0))) / (innerWidth * innerHeight)
  }
  const canvases = [...document.querySelectorAll('canvas.maplibregl-canvas')].filter(vis)
  const hit = document.elementFromPoint(innerWidth / 2, innerHeight * 0.4)
  return {
    shell: document.querySelector('.shell')?.className.match(/shell--([a-z]+)/)?.[1] ?? null,
    home: vis(document.querySelector('.home')),
    mapShare: Math.round(canvases.reduce((a, c) => Math.max(a, area(c)), 0) * 100) / 100,
    middleOnMap: !!hit?.closest('.maplibregl-map'),
    setup: vis(document.querySelector('.mode-setup')),
    shootCard: vis(document.querySelector('.shootc')),
    suggest: [...document.querySelectorAll('button')].some((b) => vis(b) && /^Suggest$/.test((b.textContent ?? '').trim())),
    card: document.querySelector('.sheet [data-card]')?.getAttribute('data-card') ?? null,
    detent: document.querySelector('.sheet')?.dataset.detent ?? null,
  }
})())`

const browser = await webkit.launch()
async function context({ lastSetup = true, spots = null } = {}) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 } })
  await ctx.addInitScript(([at, lastSetup, spots]) => {
    try {
      /* Seeded once per context: a reload keeps what the app wrote since. */
      if (sessionStorage.getItem('audit.planner') === null) {
        sessionStorage.setItem('audit.planner', '1')
        localStorage.setItem('scoutngo.landing.v1', 'true')
        localStorage.setItem('scoutngo.nearMe.v1', 'off')
        localStorage.setItem('scoutngo.persona.v1', 'shoot')
        if (lastSetup) localStorage.setItem('scoutngo.lastSetup.v1', JSON.stringify({ at, name: { key: 'x', name: 'Virginia Beach Fishing Pier' }, shootKind: 'sunset', platform: 'both', reachMeters: 2000 }))
        else localStorage.removeItem('scoutngo.lastSetup.v1')
        if (spots !== null) localStorage.setItem('scoutngo.spots.v1', spots)
      }
    } catch {
      /* about:blank */
    }
    /* A person, not a driver: the home opens on a bare front door (src/lib/briefingOpen.ts). */
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })
  }, [PIER, lastSetup, spots])
  const page = await ctx.newPage()
  /* SIMPLE-8d-2e, 1: on the fixtures' day (3 PM at the coast), the day the forecast stand-in answers from; it was 19 Nov. */
  await page.clock.install({ time: fixtureClock('19:00') })
  await page.clock.resume()
  const wait = (ms) => page.waitForTimeout(ms)
  const ev = (x) => page.evaluate(x)
  const tap = async (locator, what) => {
    try {
      await locator.first().click({ timeout: 6000 })
      return true
    } catch {
      fail(`could not tap ${what}`)
      couldNot += 1
      await page.screenshot({ path: join(OUT, `could-not-${what.replace(/\W+/g, '-').slice(0, 40)}.png`) }).catch(() => {})
      return false
    }
  }
  const front = async (path = '/') => {
    await page.goto(`${APP_ORIGIN}${path}`)
    /* Up to 20 s: under the gate's load a cold WebKit draws the home late. */
    const drawn = async () => {
      for (let i = 0; i < 50; i += 1) {
        if (await ev(`!!document.querySelector('.home button[aria-label="Menu"]')`)) return true
        await wait(400)
      }
      return false
    }
    /*
     * Dry run 5 (30 Nov): the very first load of the run was still a blank
     * white page after 20 s, so the home's Map button and the sheet handle
     * could not be tapped; every later load in the same browser drew. One
     * reload, said in the log, before the taps report it.
     */
    if (!(await drawn())) {
      console.log(`  (the home did not draw in 20 s at ${path}; reloading once)`)
      await page.reload()
      await drawn()
    }
    await wait(800)
  }
  const menu = () => tap(page.locator('button[aria-label="Menu"]:visible'), 'the Menu button')
  const back = () => tap(page.locator('button[aria-label="Back"]:visible'), 'Back')
  const state = async () => JSON.parse(await ev(STATE))
  const shot = (name) => page.screenshot({ path: join(OUT, `${String(looked).padStart(2, '0')}-${name.replace(/\W+/g, '-').slice(0, 60)}.png`) })

  /* On the map, positively, and no planner on it. */
  /* sheetUp: the sheet raised over the middle of the screen, so the middle is the sheet; the shell and the canvas still say map. */
  const onMap = async (way, { sheetUp = false } = {}) => {
    let s = await state()
    for (let i = 0; i < 20 && !(s.shell === 'plan' && !s.home && s.mapShare > 0.6 && (sheetUp || s.middleOnMap)); i += 1) {
      await wait(300)
      s = await state()
    }
    await wait(900)
    s = await state()
    looked += 1
    await shot(way)
    console.log(`  ${way}: ${JSON.stringify(s)}`)
    if (s.shell !== 'plan' || s.home) fail(`${way}: not on the map (shell ${s.shell}${s.home ? ', the home over it' : ''})`)
    else if (!(s.mapShare > 0.6)) fail(`${way}: the map's canvas covers ${Math.round(s.mapShare * 100)}% of the screen, not over 60%`)
    else if (!sheetUp && !s.middleOnMap) fail(`${way}: the middle of the screen is not the map`)
    if (s.setup) fail(`${way}: the planner (the Setup wizard) is on screen`)
    if (s.shootCard || s.suggest) fail(`${way}: the planner's shoot card is on the map (${s.card} at ${s.detent})`)
    return s
  }
  return { ctx, page, wait, ev, tap, front, menu, back, state, onMap, shot }
}

/*
 * EVERY SHEET ACTION, AFTER A PLANNER SESSION (Batch SIMPLE-4, Section 1.5;
 * field, 24 Nov: "Plan a shoot still pops up from sheet actions/layers").
 *
 * Every way above looked at a phone that had never planned: nothing selected,
 * nothing armed, so the shoot card had nothing to come up for (failure mode
 * C: a check pointed at a state where the leak cannot show). The leak needed
 * a planner session first: a position placed is selected, the home spent the
 * ask but not the selection, and the next action that brought the map's own
 * card back at half (a card's ×, a chip or Light map tapped twice) showed the
 * planner. So this places a position, leaves for the home WITHOUT a reload
 * (a reload forgets the selection), comes back to the map, and then walks
 * every chip (once, twice, and its card's ×) and every button of the Layers
 * sheet and its More page (each, then its card's ×). No planner after any.
 * Counted: under MIN_SHEET_WAYS actions looked at is a failure to look.
 */
const MIN_SHEET_WAYS = 20
/* Every cone's apex (the position) projected on the probe's map: how many are off the window, and how much of the window they span. */
const FRAMED = `JSON.stringify((() => {
  const m = window.__probe?.map ?? null
  const src = m?.getSource('fov-cones')
  const data = src?.serialize?.().data ?? src?._data ?? null
  if (m === null || data === null || typeof data !== 'object') return { apexes: null }
  const pts = (data.features ?? []).map((f) => f.geometry?.coordinates?.[0]?.[0]).filter((c) => Array.isArray(c)).map((c) => m.project(c))
  const xs = pts.map((p) => p.x)
  const ys = pts.map((p) => p.y)
  const distinct = new Set(pts.map((p) => Math.round(p.x) + ',' + Math.round(p.y))).size
  const spread = pts.length < 2 ? 0 : Math.max((Math.max(...xs) - Math.min(...xs)) / innerWidth, (Math.max(...ys) - Math.min(...ys)) / innerHeight)
  return { apexes: pts.length, distinct, outside: pts.filter((p) => p.x < 0 || p.x > innerWidth || p.y < 0 || p.y > innerHeight).length, spread: Math.round(spread * 100) / 100, zoom: Math.round(m.getZoom() * 100) / 100 }
})())`
/* Leave the map for a screen of their own; the Viewfinder's way is walked above, 3D is Labs. */
const LEAVES_THE_MAP = /^(Viewfinder|3D|Open the 3D clay model)$/
async function afterPlanning(a) {
  const { page, tap, wait, ev, state, onMap, shot } = a
  console.log('\n### after the planner: a position placed, the home, then every sheet action')
  /* SIMPLE-8d-1b, 2: the card never says "0 positions" now; the count is its data-positions, which is the plan's length. */
  const count = () => ev(`Number(document.querySelector('.shootc__when')?.dataset.positions ?? NaN)`)
  const before = await count()
  if (!(await tap(page.locator('.shootc__add'), "the shoot card's +"))) return
  await wait(500)
  /* The map above the sheet: the upper third of the screen. */
  await page.mouse.click(195, 260)
  await wait(1500)
  const after = await count()
  const selectedNow = await ev(`!!document.querySelector('.shootc .frame__num')`)
  console.log(`  a position placed: ${before} → ${after} positions, ${selectedNow ? 'selected' : 'none selected'}`)
  if (!(after > before) || !selectedNow) {
    fail(`no position placed and selected (${before} → ${after}, selected ${selectedNow}): the sheet actions below would look at a phone that never planned`)
    couldNot += 1
    return
  }
  /*
   * SIMPLE-8d-1d, 2 (PLAN_CHIP_DOORS on; shoot trim, "Tapping a chip opens the weather map (or the tide page) and back
   * returns to the plan"): each plan-map chip opens its door, the on-screen Back comes back to the planner, and the
   * position just placed is still in the plan (the shoot card's data-positions, the plan's length). A tap at a time.
   */
  const DOORS = [
    ['golden', 'the sun, moon and night page', `!!document.querySelector('.mpage .skyc__swipe')`],
    ['wind', 'the Weather map on Wind', `!!document.querySelector('.windtop') && document.querySelector('.mode-plan')?.dataset.weatherLayer === 'wind'`],
    ['cloud', 'the Weather map on Clouds', `!!document.querySelector('.windtop') && document.querySelector('.mode-plan')?.dataset.weatherLayer === 'clouds'`],
    ['tide', 'the Tide page', `!!document.querySelector('.dpage, .page')`],
  ]
  for (const [chip, where, there] of DOORS) {
    await setSheet(ev, wait, 'peek').catch(() => {})
    await wait(600)
    if ((await page.locator(`.chip2[data-chip="${chip}"]`).count()) === 0) {
      if (chip === 'tide') console.log('  no tide chip here (inland): its door not walked')
      else fail(`the plan map has no ${chip} chip`)
      continue
    }
    await page.locator(`.chip2[data-chip="${chip}"]`).first().click().catch(() => {})
    await wait(1500)
    const opened = await ev(there)
    if (!opened) fail(`the plan map's ${chip} chip opened no ${where}`)
    await shot(`chipdoor-${chip}`)
    /* The on-screen Back: the page's arrow, or the Weather map's. */
    await ev(`(document.querySelector('.mpage .ppage__back, .dpage .ppage__back, .dpage__back') ?? (document.querySelector('.windtop') ? document.querySelector('.topbar__back') : null))?.click()`)
    await wait(1500)
    /*
     * SIMPLE-8d-1e 4 (Jwilly, 20 Dec): Back from a chip's Weather map is the plan framed as Done landed it, every
     * position on screen (src/core/planFrame.ts through the map's fitAll), not the Weather map's regional camera on the
     * spot. Each cone's apex is its position (src/core/geo.ts fovConePolygon); all of them inside the window, and the
     * spread of them a real part of it (on the regional camera 2 km of positions is a dot under 1% of the width).
     */
    if (chip === 'wind' || chip === 'cloud') {
      const framed = JSON.parse(await ev(FRAMED))
      looked += 1
      console.log(`  ${chip} chip › Back, the framing: ${JSON.stringify(framed)}`)
      if (framed.apexes === null) fail(`Back from the ${chip} chip's ${where}: no map or no cones to measure (probe missing)`)
      else {
        if (framed.apexes === 0) fail(`Back from the ${chip} chip's ${where}: no position's cone on the map to frame`)
        if (framed.outside > 0) fail(`Back from the ${chip} chip's ${where}: ${framed.outside} of ${framed.apexes} positions off the screen (zoom ${framed.zoom})`)
        if (framed.distinct > 1 && framed.spread < 0.25) fail(`Back from the ${chip} chip's ${where}: the positions span ${Math.round(framed.spread * 100)}% of the screen at zoom ${framed.zoom}, not framed as Done lands them`)
      }
    }
    await setSheet(ev, wait, 'half').catch(() => {})
    const kept = await count()
    const plannerUp = await ev(`!!document.querySelector('.mode-plan .shootc') && !document.querySelector('.mpage, .spage, .windtop, .home')`)
    console.log(`  ${chip} chip › ${opened ? where : 'nothing'} › Back: ${plannerUp ? 'the plan' : 'NOT the plan'}, ${kept} positions (was ${after})`)
    if (!plannerUp) fail(`Back from the ${chip} chip's ${where} did not return to the plan`)
    else if (kept !== after) fail(`Back from the ${chip} chip's ${where} came back with ${kept} positions, not ${after}`)
    await shot(`chipdoor-${chip}-back`)
  }
  /*
   * Back to the plain map, with the Layers button on it. A weather layer
   * picked from Layers (Wind) outlives a trip to the home, and the map then
   * comes back as the wind view (Map | Charts at its top, no Layers button:
   * PlanMode's uncover effect, weatherLayer 'wind'). Dry runs 4 and 5 walked
   * Layers' main page only as far as Wind for that reason. The wind view's
   * own Back (leaveWind) turns the layers off and goes home, so: up to three
   * rounds until the Layers button is on screen.
   */
  const plainMap = () => ev(`(() => { const f = document.querySelector('button[aria-label="Features"]'); const r = f?.getBoundingClientRect(); return !!r && r.width > 0 && !document.querySelector('.home') && !document.querySelector('[data-wind-tab]') })()`)
  const backToMap = async () => {
    for (let round = 0; round < 3; round += 1) {
      await page.keyboard.press('Escape')
      await wait(300)
      const b = page.locator('.topbar__back:visible')
      if ((await b.count()) > 0) {
        await b.first().click().catch(() => {})
        await wait(1000)
      }
      if (await ev(`!!document.querySelector('.home')`)) await page.keyboard.press('Escape')
      await wait(900)
      if (await plainMap()) return true
    }
    return false
  }
  /* The home, by the map's own Back (no reload), then off it: the ask is spent, the selection must go with it. */
  if (!(await tap(page.locator('.topbar__back:visible'), "the map's Back to the home"))) return
  await wait(1200)
  if (!(await ev(`!!document.querySelector('.home')`))) {
    fail("the map's Back did not bring the home")
    couldNot += 1
    return
  }
  await page.keyboard.press('Escape')
  await onMap('after the planner: the home, then Escape')

  let ways = 0
  const noPlanner = async (way) => {
    await wait(1200)
    const s = await state()
    looked += 1
    ways += 1
    console.log(`  ${way}: ${JSON.stringify(s)}`)
    if (s.setup) {
      await shot(way)
      fail(`${way}: the planner (the Setup wizard) is on screen`)
    }
    if (s.shootCard || s.suggest) {
      await shot(way)
      fail(`${way}: the planner's shoot card is on the map (${s.card} at ${s.detent})`)
    }
  }
  const cardX = async (way) => {
    const x = page.locator('button[aria-label="Back to the shoot"]:visible')
    if ((await x.count()) === 0) return
    await x.first().click().catch(() => {})
    await noPlanner(`${way} › its ×`)
  }

  /* The sheet's handle, both stops. */
  await backToMap()
  for (const stop of ['half', 'full']) {
    if (await tap(page.locator('.sheet__handle'), 'the sheet handle')) await noPlanner(`after the planner: the handle, ${stop}`)
  }

  /* Every chip: once, its card's ×, and tapped twice (a chip tapped again was the map's own card back at half). */
  await backToMap()
  const chips = JSON.parse(await ev(`JSON.stringify([...document.querySelectorAll('.chip2[data-chip]')].map((c) => c.getAttribute('data-chip')))`))
  if (chips.length === 0) {
    fail('no chips on the map to walk')
    couldNot += 1
  }
  for (const kind of chips) {
    await backToMap()
    const chip = page.locator(`.chip2[data-chip="${kind}"]`)
    if (!(await tap(chip, `the ${kind} chip`))) continue
    await noPlanner(`after the planner: the ${kind} chip`)
    await cardX(`after the planner: the ${kind} chip`)
    await backToMap()
    if (!(await tap(chip, `the ${kind} chip`))) continue
    await wait(800)
    if ((await chip.count()) > 0 && (await chip.first().isVisible())) {
      await chip.first().click().catch(() => {})
      await noPlanner(`after the planner: the ${kind} chip, tapped twice`)
    }
  }

  /* Every button of the Layers sheet, and of its More page: each, then its card's ×. */
  const features = page.locator('button[aria-label="Features"]:visible')
  for (const where of ['main', 'more']) {
    const open = async () => {
      await backToMap()
      if (!(await tap(features, 'the Features (layers) button'))) return false
      await wait(900)
      if (where === 'more') {
        if (!(await tap(page.locator('.sheet .feat3__row--more'), 'Layers › More'))) return false
        await wait(700)
      }
      return true
    }
    const scope = where === 'more' ? '.sheet .feat3[data-feat-more] button' : '.sheet .feat3:not([data-feat-more]) button'
    if (!(await open())) continue
    const labels = JSON.parse(await ev(`JSON.stringify([...document.querySelectorAll('${scope}')].map((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').trim()))`))
    if (labels.length === 0) {
      fail(`Layers${where === 'more' ? ' › More' : ''} has no buttons to walk`)
      couldNot += 1
    }
    for (let i = 0; i < labels.length; i += 1) {
      const label = labels[i]
      if (LEAVES_THE_MAP.test(label) || (where === 'more' && /^‹?\s*(Back|Map)$/.test(label)) || (where === 'main' && /^More/.test(label))) continue
      /* A Layers button that could not be reached is counted by tap(); the walk goes on to the next one. */
      if (!(await open())) continue
      const b = page.locator(scope).nth(i)
      if (!(await b.isVisible().catch(() => false))) continue
      await b.click().catch(() => {})
      const way = `after the planner: Layers${where === 'more' ? ' › More' : ''} › ${label}`
      await noPlanner(way)
      await cardX(way)
    }
  }
  /* Back to the map's plain state for what follows. */
  await backToMap()
  console.log(`  sheet actions after the planner: ${ways} looked at`)
  if (ways < MIN_SHEET_WAYS) {
    fail(`only ${ways} sheet actions were looked at after the planner (want ${MIN_SHEET_WAYS})`)
    couldNot += 1
  }
}

try {
  console.log('\n### a returning phone: the home, then the map')
  {
    const a = await context()
    const { page, front, menu, back, tap, onMap, wait, state, ev } = a
    await front()
    if (await tap(page.getByRole('button', { name: /^open the map$/i }), "the home's Map button")) await onMap("home's Map button")

    /* The sheet raised by its handle, at both stops above the time bar. */
    if (await tap(page.locator('.sheet__handle'), 'the sheet handle')) {
      await wait(800)
      await onMap('map, sheet raised by its handle', { sheetUp: true })
      if (await tap(page.locator('.sheet__handle'), 'the sheet handle')) {
        await wait(800)
        await onMap('map, sheet raised to the top', { sheetUp: true })
      }
    }
    /* A card closed with the sheet up: it used to fall back to the shoot card. */
    if ((await state()).detent === 'peek') await tap(page.locator('.sheet__handle'), 'the sheet handle')
    await wait(600)
    /* The raised sheet's own card has a × only when it is a card (the map's); the old shoot card had none, and that was already looked at above. */
    const x = page.locator('button[aria-label="Back to the shoot"]:visible')
    if ((await x.count()) > 0 && (await tap(x, "the sheet card's ×"))) await onMap("map, a card's × with the sheet up")
    else console.log("  (no card × on the raised sheet: the ways above already looked at it)")

    await front()
    await page.keyboard.press('Escape')
    await onMap('home, Escape')

    /* Batch SIMPLE-2, Sections 2 and 3: the pages are the home's tiles (the menu has no cards); Back is the home, and off the home is the map. */
    /* SIMPLE-5, Section 2: Fish is off the home (HOME_FISH_TILE). POLISH-3 1: Wind opens the Wind page, as Surf and Tide; the wind view (the home's Map with Wind kept) is walked on its own below. */
    for (const tile of ['weather', 'drone', 'sky']) {
      await front()
      if (await tap(page.locator(`.home [data-tile="${tile}"]`), `the home's ${tile} tile`)) {
        await wait(1200)
        if (await back()) {
          await wait(600)
          if (await ev(`!!document.querySelector('.home')`)) await page.keyboard.press('Escape')
          await onMap(`home › ${tile} › Back, then off the home`)
        }
      }
    }
    for (const tile of ['surf', 'tide', 'wind']) {
      await front()
      if (await tap(page.locator(`.home [data-tile="${tile}"]`), `the home's ${tile} tile`)) {
        await wait(1500)
        if (tile === 'wind' && !(await ev(`!!document.querySelector('.dpage--wind')`))) fail("the home's Wind tile did not open the Wind page (.dpage--wind)")
        if (await back()) {
          await wait(600)
          if (await ev(`!!document.querySelector('.home')`)) await page.keyboard.press('Escape')
          await onMap(`home › ${tile} › Back, then off the home`)
        }
      }
    }
    /* The map's wind, through the map's own door (POLISH-3 1): the home's Map with Wind the last layer used; never the planner. */
    await ev(`localStorage.setItem('scoutngo.weatherMapLayer.v1', 'wind')`)
    await front()
    if (await tap(page.getByRole('button', { name: /^open the map$/i }), "the home's Map button, Wind kept")) {
      await wait(1500)
      await onMap("home › Map, Wind kept (the map's wind layer)")
      /* Batch SIMPLE-2, Section 5: Map | Charts at its top only switches the view: Charts, then Map, and never the planner. */
      /* SIMPLE-8c, 1.4: on the new Weather map Charts is the answer bubble's door (no Map | Charts on the map). */
      const v3 = await ev(`!!document.querySelector('.wmap-card')`)
      if (await tap(page.locator(v3 ? '[data-bubble="wind"] .lmark__open' : '[data-wind-tab="charts"]'), 'Wind › Charts')) {
        await wait(1500)
        const c = await state()
        const charts = await ev(`!!document.querySelector('.wcharts')`)
        console.log(`  Wind › Charts: ${charts ? 'the Charts page' : 'no Charts page'} ${JSON.stringify(c)}`)
        if (!charts) fail('Wind › Charts opened no Charts page')
        if (c.setup || c.shootCard || c.suggest) fail(`Wind › Charts: the planner is on screen (${c.card} at ${c.detent})`)
        if (await tap(page.locator('.wcharts [role="tab"]', { hasText: 'Map' }), 'Wind › Charts › Map')) {
          await wait(1200)
          await onMap('Wind › Charts › Map')
        }
      }
    }
    /*
     * Out of the wind view (its Back is the home), then the home's Map. Batch
     * SIMPLE-5, B3.2: Map opens the last layer used, so that is the Weather
     * map on Wind (never the planner); Off on its bar is the plain map, with
     * its place pill, for the next way.
     */
    if (await tap(page.locator('.topbar__back'), "the wind view's Back")) {
      await wait(1200)
      if (await tap(page.getByRole('button', { name: /^open the map$/i }), "the home's Map button")) {
        await onMap("wind's Back, then the home's Map")
        if (await ev(`!!document.querySelector('.wmap-card')`)) {
          /* SIMPLE-8c: the new Weather map's Off is its chip row's last. */
          if (await tap(page.locator('.wmap-chips [data-layer-pick="off"]'), "the chip row's Off")) {
            await wait(800)
            /* SIMPLE-8d-2, 1: Off clears in place on the Weather map; the plain map is Back, then the home's Map. */
            if (await tap(page.locator('.topbar__back'), "the Weather map's Back after Off")) {
              for (let i = 0; i < 20 && !(await ev(`!!document.querySelector('.home')`)); i += 1) await wait(250)
              if (await tap(page.getByRole('button', { name: /^open the map$/i }), "the home's Map button after Off")) await wait(1500)
            }
          }
        } else if (await tap(page.locator('.ltl__seg [data-layer-pick="off"]'), "the bar's Off chip")) await wait(800)
      }
    }

    /* A search pick, from the map's place pill. */
    if (await tap(page.locator('button.pill-venue'), 'the place pill')) {
      await wait(800)
      await page.locator('.spick__search').fill('Croatan')
      await wait(1500)
      if (await tap(page.locator('.spick button', { hasText: 'Croatan' }), 'the Croatan result')) {
        await wait(1500)
        if (await ev(`!!document.querySelector('.home')`)) await page.keyboard.press('Escape')
        await onMap('search pick, then off the home')
      }
    }

    /* Addresses, and a reload on the map. */
    for (const path of ['/?from=link', '/#x', '/setup', '/kit', '/saved']) {
      await page.goto(`${APP_ORIGIN}${path}`)
      await wait(2500)
      await onMap(`the address ${path}`)
    }
    await page.goto(`${APP_ORIGIN}/?from=link`)
    await wait(2000)
    await page.reload()
    await wait(2500)
    await onMap('reload on the map')

    /* The Viewfinder, closed, then off the home. */
    await front()
    if ((await menu()) && (await tap(page.locator('nav[aria-label="Stage"] .mrow', { hasText: 'Viewfinder' }), 'Menu › Viewfinder'))) {
      await wait(1500)
      await tap(page.locator('button[aria-label="Close the viewfinder"], .vf button:has-text("Not now"), .vf button:has-text("Close")'), 'close the Viewfinder')
      await wait(800)
      if (await ev(`!!document.querySelector('.home')`)) await page.keyboard.press('Escape')
      await onMap('Viewfinder closed, then off the home')
    }

    /* The drone's 3D flight plan, its card closed, back to 2D. */
    await front()
    if (await tap(page.locator('.home [data-tile="drone"]').first(), "the home's Drone card")) {
      await wait(1500)
      /* Plan the flight sits under Preflight (Settings › Labs on: scripts/gate/playwright.mjs). */
      await tap(page.locator('button[role="tab"]', { hasText: /^Preflight$/ }), "the Drone page's Preflight tab")
      await wait(800)
      if (await tap(page.locator('button.drp__fly'), "the Drone page's Plan the flight")) {
        await wait(3000)
        /* It flies. Out the way a pilot goes: Land, Land again to confirm, the Preflight card's ×, back to 2D (each when it is there). */
        if (await tap(page.locator('button.fly__land'), "Fly's Land")) {
          await wait(500)
          await tap(page.locator('.fly__confirm button', { hasText: /^Land$/ }), "Fly's Land, confirmed")
          await wait(2000)
          for (const out of [page.locator('button[aria-label="Back to the shoot"]:visible'), page.locator('button[aria-label="Back to the 2D map"]:visible, button:has-text("Back to 2D"):visible')]) {
            if ((await out.count()) > 0) {
              await out.first().click()
              await wait(1500)
            }
          }
          await onMap('Drone › Plan the flight (Fly) › Land › out')
        }
      }
    }

    /* The planner, asked for: it must be there, and the home over it spends it. */
    console.log('\n### asked for: Menu › Plan a shoot')
    await front()
    /* ?probe=1 before the map is built: the map on window.__probe, so Back from a chip's Weather map can be measured (SIMPLE-8d-1e 4; the weather-map audit's way). */
    await page.evaluate(() => history.replaceState(null, '', '/?probe=1'))
    if (await menu()) {
      await wait(500)
      if (await tap(page.locator('.mrow', { hasText: 'Plan a shoot' }), 'Menu › Plan a shoot')) {
        await wait(1500)
        /* Batch SIMPLE-3, Section 4: Plan a shoot is the Day sheet; the planner is its "Add positions ›", asked for by that tap. */
        if (await page.evaluate(() => !!document.querySelector('.dsheet'))) {
          await tap(page.locator('.dsheet [data-add-positions]'), 'Add positions ›')
          await wait(1500)
        }
        /*
         * PLAN A SHOOT v2 (plan2-12, PLAN_SHOOT_V2): "Add positions ›" is Pick the shot. A moment picked and "Plan this ›"
         * (the kit sheet, asked once on a phone with no lens, closed with Not now) is the map with the planner up, no
         * wizard between: the shoot card is the planner here.
         */
        const v2 = await ev(`!!document.querySelector('[data-pick-shot]')`)
        if (v2) {
          await a.shot('asked, Pick the shot')
          if (!(await tap(page.locator('[data-pick-shot] [data-moment]').first(), 'the first suggested moment'))) {
            console.log('=== PLANNER AUDIT ABORTED: Pick the shot listed no moment, so the planner could not be asked for ===')
            process.exit(2)
          }
          await wait(400)
          await tap(page.locator('[data-plan-it]'), 'Plan this ›')
          await wait(1000)
          if (await ev(`!!document.querySelector('[data-kit-sheet]')`)) {
            await tap(page.locator('[data-kit-sheet] .kitsheet__done'), "the kit sheet's Not now")
            await wait(1500)
          }
          /* PLAN A SHOOT v2, 3 (plan2-34): "Plan this ›" is the plan's page; "Open on the big map ›" is the map with the planner up. */
          for (let i = 0; i < 20 && !(await ev(`!!document.querySelector('[data-plan-page] [data-plan-map]')`)); i += 1) await wait(300)
          await a.shot('asked, the plan')
          await tap(page.locator('[data-plan-page] [data-plan-map]'), 'Open on the big map ›')
          await wait(1500)
        }
        const s = await state()
        looked += 1
        await a.shot('asked, Menu › Plan a shoot')
        console.log(`  Menu › Plan a shoot: ${JSON.stringify(s)}`)
        if (v2 && s.setup) fail('a moment picked on Pick the shot opened the old wizard, not the plan map')
        if (!v2 && !s.setup) {
          console.log('=== PLANNER AUDIT ABORTED: Menu › Plan a shoot did not open the planner, so this audit cannot tell a planner from none ===')
          process.exit(2)
        }
        if (v2 || (await tap(page.getByRole('button', { name: /^same as last time$/i }), "the planner's Same as last time"))) {
          await wait(1200)
          if ((await state()).detent === 'peek') await tap(page.locator('.sheet__handle'), 'the sheet handle')
          await wait(800)
          const asked = await state()
          looked += 1
          await a.shot('asked, the shoot card after setup')
          console.log(`  asked, after Same as last time: ${JSON.stringify(asked)}`)
          if (!asked.shootCard) {
            console.log("=== PLANNER AUDIT ABORTED: the planner's shoot card is not on the map after it was asked for, so its absence elsewhere proves nothing ===")
            process.exit(2)
          }
          await afterPlanning(a)
          /* The home over the planner, then off it: the map, the ask spent. */
          await front()
          await page.keyboard.press('Escape')
          await onMap('asked, then the home, then Escape')
        }
      }
    }
    await a.ctx.close()
  }

  console.log('\n### an old phone: the landing seen, no last setup kept, a spot saved')
  {
    const spots = JSON.stringify([{ id: 's1', name: 'Croatan', venue: { name: null, latitude: '36.8170', longitude: '-75.9730', date: fixtureClock('19:00').toISOString().slice(0, 10), startTime: '16:00', endTime: '17:30', eventDescription: '', desiredOutcome: '', laanc: false, laancCeilingFeet: '', subjectAcrossMeters: '' }, positions: [], marks: [] }])
    const a = await context({ lastSetup: false, spots })
    const { page, tap, wait, ev, back, onMap } = a
    await page.goto(`${APP_ORIGIN}/`)
    await wait(2500)
    if (await ev(`!!document.querySelector('.spick__search')`)) {
      await page.locator('.spick__search').fill('Croatan')
      await wait(1500)
      if (await tap(page.locator('.spick button', { hasText: 'Croatan' }), 'the Croatan spot')) {
        await wait(1500)
        await page.keyboard.press('Escape')
        await onMap('first run, a spot picked, then Escape')
        /* To the home: the map's Back; the old build left the Setup wizard here instead, whose own Menu goes on below. */
        const toHome = page.locator('.topbar__back:visible')
        if ((await toHome.count()) > 0) await toHome.first().click()
        await wait(1200)
        if (await tap(page.locator('.home [data-tile="weather"]'), "the home's Weather tile")) {
          await wait(1200)
          if (await back()) {
            await wait(600)
            if (await ev(`!!document.querySelector('.home')`)) await page.keyboard.press('Escape')
            await onMap('first run › home › Weather › Back, then off the home')
          }
        }
      }
    } else {
      fail('no "Where do you go?" picker on a first run with no place')
      couldNot += 1
    }
    await a.ctx.close()
  }
  watchdog.note('planner')
} finally {
  await browser.close()
}
watchdog.stop()
if (looked < WANT_WAYS || couldNot > 0) {
  console.log(`=== PLANNER AUDIT ABORTED: ${couldNot} taps that could not be made (${looked} ways looked at, ${WANT_WAYS} wanted) ===`)
  process.exit(2)
}
console.log(`  screenshots: ${OUT}`)
console.log(`\n=== PLANNER PROBLEMS: ${problems} ===`)
process.exit(problems === 0 ? 0 : 1)
