/*
 * THE HOME (Batch SIMPLE-2, Section 2: the tile home, boards Home_P_*), ON
 * AN IPHONE AND AN ANDROID PHONE, AS A BROWSER TAB AND FROM THE HOME SCREEN.
 *
 * Usage:  node scripts/audit-briefing.mjs [screenshot-dir]
 *
 * The Virginia Beach pier at 6:11 AM EST on 2 Nov, a drone in the kit, every
 * weather host answered by the gate's fixtures. A shared plan's link lands
 * on the map, never the home; the map's "Back to the home" opens it.
 *
 *   fits      390 x 844 (WebKit, tab and home screen), 412 x 915 (Chromium,
 *             tab and installed), 390 x 664 (a short Safari tab): nothing
 *             scrolled, nothing below the screen or off its side
 *   weather   a temperature with H and L under it, the sky in a word, the strip's 48 hours
 *   tiles     five (Batch SIMPLE-5: Sky · Drone · Wind · Tide · Surf, Surf the
 *             wide one, no Fish, no Water, the same for every persona), each a label, a
 *             value (or a dash), one line and ›; their pictures live: the
 *             wind's arrows point the way the Wind tile's words say, the
 *             tide is a curve when there is a turn, the sky's art is warm
 *             only for a call of Some color or better (H12; the old Likely or Possible)
 *   dock      Map and Menu, nothing else; Menu opens the menu
 *   words     never "safe", never "clear to", never a red ground
 *   first run SIMPLE-8b 1.12, in this order: "What do you do outside?" (the
 *             four without Fish, HOME_FISH_TILE, addendum 6 G3; a tap on Drone
 *             is a toggle, Done keeps it), then "Where do you go outside?" with
 *             its box focused, then the home; each ‹ goes one step back (where ›
 *             the picker › the landing, SIMPLE-6 H2), in a tab and in the
 *             installed app; "Use my location once" opens the home at once, no
 *             list step, and the home's spot ⌄ leads with Nearby (H3); no picker
 *             over the home; "Tap any tile for the full picture" a tip over the
 *             top with its ×, moving no tile, gone in 6 s and never again
 *             The fresh profile (its own context, through the landing): the five
 *             tiles' pictures drawn within 10 s of the pick (Addendum 6, G6).
 */
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, webkit, devices } from './gate/playwright.mjs'
import { ensureApp, findChrome, goHome, goToStage, guardAudit, startWatchdog, APP_ORIGIN } from './preflight.mjs'
import { shareLink } from '../src/lib/planShare.ts'
import { CALIBRATION_VENUE } from '../src/lib/venue.ts'
import { placeKey } from '../src/core/venueName.ts'

guardAudit('briefing')
const watchdog = startWatchdog('briefing', 420_000)
const OUT = process.argv[2] ?? join(process.env.SCOUTNGO_OUT ?? tmpdir(), 'briefing')
mkdirSync(OUT, { recursive: true })

const PIER = { lat: 36.8435575, lon: -75.9713104 }
await ensureApp()
const venue = { ...CALIBRATION_VENUE, name: { key: placeKey(String(PIER.lat), String(PIER.lon)), name: 'Virginia Beach Fishing Pier' }, latitude: String(PIER.lat), longitude: String(PIER.lon), date: '2026-11-02', startTime: '06:00', endTime: '08:00' }
const url = await shareLink(`${APP_ORIGIN}/`, { id: 'brief', name: 'Briefing check', savedAt: '2026-10-29T00:00:00Z', venue, kit: { bodyIds: [], lensIds: [], droneIds: ['dji-air-3s'], styleNotes: '' }, positions: [] })

let problems = 0
let looked = 0
const fail = (why) => {
  console.log('      PROBLEM: ' + why)
  problems += 1
}

/** The home as drawn: what runs off the screen or its side, whether anything scrolls, its text, and each part's words. */
const READ = `JSON.stringify((() => {
  const home = document.querySelector('.home.homep')
  if (!home) return { missing: true }
  const r = home.getBoundingClientRect()
  const cls = (e) => String(e.getAttribute('class') ?? e.tagName).split(' ')[0]
  const vis = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 }
  const out = [...home.querySelectorAll('*')].filter((e) => vis(e) && !e.closest('.lsky') && e.getBoundingClientRect().bottom > innerHeight + 1).map((e) => cls(e) + ' ' + Math.round(e.getBoundingClientRect().bottom)).slice(0, 4)
  /* Batch SIMPLE-3, Section 2.5: an hour scrolled out of the weather strip is clipped by the strip, not off the side. */
  const side = [...home.querySelectorAll('*')].filter((e) => vis(e) && !e.closest('.lsky') && !e.closest('.hwtile__hours') && (e.getBoundingClientRect().right > r.right + 1 || e.getBoundingClientRect().left < r.left - 1)).map(cls).slice(0, 4)
  const scrolls = [home, ...home.querySelectorAll('*')].some((e) => /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1)
  const tiles = [...home.querySelectorAll('.htile')].map((t) => ({ kind: t.dataset.tile, label: t.querySelector('.htile__label')?.textContent ?? '', value: t.querySelector('.htile__value')?.textContent ?? '', line: t.querySelector('.htile__line')?.textContent ?? null, chev: !!t.querySelector('.htile__chev, .htile__maphint'), w: Math.round(t.getBoundingClientRect().width), arrows: [...t.querySelectorAll('[data-arrow-deg]')].map((g) => Number(g.dataset.arrowDeg)), curve: t.querySelector('[data-tide-curve]')?.dataset.tideCurve ?? null, sky: t.querySelector('[data-sky-art]')?.dataset.skyArt ?? null, tag: t.querySelector('.htile__tag')?.textContent ?? null }))
  const w = home.querySelector('.hwtile')
  const tileBox = home.querySelector('.htiles')?.getBoundingClientRect()
  return { out, side, scrolls, text: home.innerText, gridW: tileBox ? Math.round(tileBox.width) : 0, weatherTiles: home.querySelectorAll('.hwtile').length, fishTiles: home.querySelectorAll('[data-tile="fish"], [data-tile="water"]').length, tiles, temp: w?.querySelector('.hwtile__temp')?.textContent ?? '', cond: w?.querySelector('.hwtile__line')?.textContent ?? '', hl: w?.querySelector('[data-hl]')?.textContent ?? '', hours: w?.querySelectorAll('.hwtile__h[data-slot="hour"]').length ?? 0, dock: [...home.querySelectorAll('.homep__dock button')].map((b) => b.getAttribute('aria-label')), moment: home.querySelector('.hmoment')?.innerText ?? null }
})())`

const POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']

const LOOKS = [
  ['iPhone tab', 'webkit', { width: 390, height: 844 }, { top: 0, bottom: 0 }, true],
  ['iPhone home screen', 'webkit', { width: 390, height: 844 }, { top: 47, bottom: 34 }, true],
  ['Android tab', 'chromium', { width: 412, height: 915 }, { top: 0, bottom: 0 }, true],
  ['Android installed', 'chromium', { width: 412, height: 915 }, { top: 24, bottom: 0 }, true],
  /* Batch N C5: the short Safari tab must fit too. */
  ['short tab', 'webkit', { width: 390, height: 664 }, { top: 0, bottom: 0 }, true],
]
const browsers = {}
try {
  for (const [label, engine, viewport, insets, mustFit] of LOOKS) {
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
    await page.clock.install({ time: new Date('2026-11-02T11:11:00Z') })
    await page.clock.resume()
    const wait = (ms) => page.waitForTimeout(ms)
    const ev = (x) => page.evaluate(x)
    await page.goto(url)
    await wait(3500)
    await page.getByRole('button', { name: /^open$/i }).click({ timeout: 4000 }).catch(() => {})
    await goToStage(ev, wait, 'plan')
    await wait(2500)
    if (await ev(`!!document.querySelector('.home')`)) fail(`${label}: the home opened by itself on a shared plan's link`)
    const went = await goHome(ev, wait)
    await wait(6000)
    if (went !== 'home' || !(await ev(`!!document.querySelector('.home.homep')`))) {
      fail(`${label}: the map's Back to the home opened no home (${went})`)
      await ctx.close()
      continue
    }
    looked += 1
    const h = JSON.parse(await ev(READ))
    console.log(`  home: ${h.tiles.map((t) => `${t.kind} "${t.value}"`).join(' · ')}${h.moment === null ? '' : ` · moment ${JSON.stringify(h.moment)}`}, ${h.out.length === 0 && !h.scrolls ? 'fits' : `DOES NOT FIT ${JSON.stringify(h.out)}${h.scrolls ? ' (scrolls)' : ''}`}`)
    if (mustFit && h.scrolls) fail(`${label}: the home scrolls`)
    if (mustFit) for (const o of h.out) fail(`${label}: ${o} runs off the screen`)
    for (const o of h.side) fail(`${label}: ${o} runs off the side`)
    if (/\bsafe\b|clear to fly|all clear/i.test(h.text)) fail(`${label}: says safe or clear: ${JSON.stringify(h.text.slice(0, 120))}`)
    if (!/^-?\d+°$/.test(h.temp)) fail(`${label}: the big temperature reads ${JSON.stringify(h.temp)}`)
    /* SIMPLE-8, 4.9: the line is the sky in one word; the high and low sit under the temperature, "H 53° · L 45°". */
    if (!/^\S/.test(h.cond.trim()) || /^— /.test(h.cond) || / · H-?\d+°/.test(h.cond)) fail(`${label}: no sky word alone on the line under the temperature (${JSON.stringify(h.cond)})`)
    if (!/^H -?\d+° · L -?\d+°$/.test(h.hl.trim())) fail(`${label}: no "H 53° · L 45°" under the temperature (${JSON.stringify(h.hl)})`)
    if (h.hours !== 48) fail(`${label}: ${h.hours} hours on the Weather tile's strip, not 48 (Batch SIMPLE-3, Section 2.5)`)
    /* The five tiles (src/core/homeTiles.ts HOME_ORDER; Fish is off behind src/config/flags.ts HOME_FISH_TILE): Weather wide above, Sky + Drone, Wind + Tide, Surf wide. */
    if (h.tiles.map((t) => t.kind).join(' ') !== 'sky drone wind tide surf') fail(`${label}: the tiles are ${JSON.stringify(h.tiles.map((t) => t.kind))}, not sky drone wind tide surf`)
    if (h.weatherTiles !== 1) fail(`${label}: ${h.weatherTiles} Weather tiles, not 1`)
    if (h.fishTiles !== 0) fail(`${label}: a Fish or Water tile is on the home (${h.fishTiles})`)
    const surfT = h.tiles.find((t) => t.kind === 'surf')
    const halves = h.tiles.filter((t) => t.kind !== 'surf')
    if (surfT === undefined || surfT.w < h.gridW - 2) fail(`${label}: the Surf tile is ${surfT?.w} px in a ${h.gridW} px grid, not the wide one`)
    for (const t of halves) if (t.w > h.gridW / 2) fail(`${label}: the ${t.kind} tile is ${t.w} px wide in a ${h.gridW} px grid, not a half`)
    if (surfT !== undefined) console.log(`  surf tile (wide): "${surfT.value}" · "${surfT.line}"`)
    for (const t of h.tiles) {
      /* Batch SIMPLE-5, B3.2: on Wind and Sky the tile's › is its "map ›" / "clouds map ›" hint (src/components/TileHome.tsx MapHintTag). */
      if (t.label.trim() === '' || t.value.trim() === '' || !t.chev) fail(`${label}: the ${t.kind} tile has no label, value or › (${JSON.stringify(t)})`)
    }
    /* The live pictures, against the tile's own words. */
    const wind = h.tiles.find((t) => t.kind === 'wind')
    const from = /\b(N|NNE|NE|ENE|E|ESE|SE|SSE|S|SSW|SW|WSW|W|WNW|NW|NNW)$/.exec(wind?.value ?? '')?.[1] ?? null
    if (from !== null) {
      if ((wind?.arrows.length ?? 0) === 0) fail(`${label}: the Wind tile says ${wind?.value} and draws no arrow`)
      else {
        const goes = (POINTS.indexOf(from) * 22.5 + 180) % 360
        const off = Math.abs((((wind.arrows[0] - goes) % 360) + 540) % 360 - 180)
        console.log(`  wind "${wind.value}": first arrow ${wind.arrows[0]}°, the words say it goes ${goes}°`)
        if (off > 12) fail(`${label}: the Wind tile's first arrow points ${wind.arrows[0]}°, its words (${wind.value}) say ${goes}°`)
      }
    }
    /* Batch SIMPLE-5, Section 2.3: the Wind tile names the side at a beach, in the five words. */
    if (from !== null && wind !== undefined) {
      const words = /\b(offshore|cross-offshore|cross-shore|cross-onshore|onshore)\b/.exec(wind.line ?? '')?.[1] ?? null
      console.log(`  wind side: ${JSON.stringify(wind.line)} -> ${words}`)
      if (words === null) fail(`${label}: the Wind tile (${JSON.stringify(wind.line)}) names no side at the pier`)
    }
    const tide = h.tiles.find((t) => t.kind === 'tide')
    if (tide !== undefined && /^(High|Low) /.test(tide.value) && tide.curve !== 'strip') fail(`${label}: the Tide tile says ${tide.value} and draws no curve`)
    const sky = h.tiles.find((t) => t.kind === 'sky')
    /* Batch SIMPLE-6, H12: lit art for a call of Some color or better (a Maybe or a Go), the step's five dots beside the label. */
    if (sky !== undefined && sky.sky !== null && (sky.sky === 'lit') !== /^(Some color|Good|Fire)$/.test(sky.value.trim())) fail(`${label}: the Sky tile says ${sky.value} and its art is ${sky.sky}`)
    const skyStepOf = sky === undefined ? null : ({ Flat: 1, 'A little': 2, 'Some color': 3, Good: 4, Fire: 5 }[sky.value.trim()] ?? null)
    if (skyStepOf !== null && sky.tag !== '●'.repeat(skyStepOf) + '○'.repeat(5 - skyStepOf)) fail(`${label}: the Sky tile says ${sky.value} and its dots ${JSON.stringify(sky.tag)}`)
    if (JSON.stringify(h.dock) !== JSON.stringify(['Open the map', 'Menu'])) fail(`${label}: the dock is ${JSON.stringify(h.dock)}, not Map and Menu alone`)
    await page.screenshot({ path: join(OUT, `home-${label.replace(/\s/g, '-').toLowerCase()}.png`) })
    const ground = await ev(`getComputedStyle(document.querySelector('.home')).backgroundImage`)
    if (/255,\s*59,\s*48|#ff3b30/i.test(ground)) fail(`${label}: the ground is the hazard red`)
    await page.locator('.home .homep__dock button[aria-label="Menu"]').click()
    await wait(700)
    const menu = await ev(`(() => { const m = document.querySelector('.menu'); return m !== null && getComputedStyle(m).visibility !== 'hidden' && m.getBoundingClientRect().width > 0 })()`)
    if (!menu) fail(`${label}: Menu opened no menu`)
    await page.keyboard.press('Escape')
    await wait(500)

    /*
     * FIRST RUN, NO SETUP (Batch I, Section 1; Batch SIMPLE-2, Section 2): a
     * bare launch with no spot asks where, its box focused; the location once
     * offers known spots near it; one tap opens the home for that spot, and
     * "What do you do outside?" over it, one tap.
     */
    if (label === 'short tab') {
      /*
       * Addendum 6, G6: a FRESH profile (a context of its own: no storage, no
       * cache, nothing kept from the looks above), through the landing's one
       * button, as a new install opens it.
       */
      const ctx = await browsers[engine].newContext({ ...devices['iPhone 13'], viewport })
      await ctx.grantPermissions(['geolocation'])
      await ctx.setGeolocation({ latitude: 36.8441, longitude: -75.9752 })
      const page = await ctx.newPage()
      await page.clock.install({ time: new Date('2026-11-02T14:17:00Z') })
      await page.clock.resume()
      const wait = (ms) => page.waitForTimeout(ms)
      const ev = (x) => page.evaluate(x)
      await page.goto(`${APP_ORIGIN}/`)
      await wait(2500)
      await page.locator('.land__go').click({ timeout: 5000 }).catch(() => fail('a fresh install showed no landing with its Open button'))
      await wait(1500)
      /*
       * SIMPLE-8b 1.12: "What do you do outside?" FIRST (10 Dec: "gone on a fresh install"), the where
       * page not yet up. Batch SIMPLE-6, H4: pick all that apply. Toggles with a check, Done off until
       * one is on, a quiet "Show me everything", no "Not now"; the four without Fish (addendum 6, G3).
       */
      const firstPage = JSON.parse(await ev(`JSON.stringify({ question: document.querySelector('.actpick--persona .actpick__title')?.textContent ?? null, choices: [...document.querySelectorAll('.actpick--persona [data-persona]')].map((b) => b.dataset.persona).join(' '), where: !!document.querySelector('.spick'), back: (() => { const b = document.querySelector('.actpick__back'); if (!b) return null; const r = b.getBoundingClientRect(); const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { left: Math.round(r.left), w: Math.round(r.width), onTop: !!h && (h === b || b.contains(h)) } })() })`))
      console.log(`  first run, Open: ${JSON.stringify(firstPage)}`)
      await page.screenshot({ path: join(OUT, 'first-run-1-what.png') })
      if (firstPage.question !== 'What do you do outside?') fail(`a fresh install's Open did not ask "What do you do outside?" first (${JSON.stringify(firstPage.question)})`)
      if (firstPage.where) fail('a fresh install showed "Where do you go outside?" before "What do you do outside?"')
      if (firstPage.choices !== 'surf shoot drone weather') fail(`the choices are "${firstPage.choices}", not Surf · Shoot · Drone · Just weather`)
      if (firstPage.back === null || !firstPage.back.onTop || firstPage.back.w < 44 || firstPage.back.left > 40) fail(`the first run's picker has no 44 px ‹ on top at the top left: ${JSON.stringify(firstPage.back)}`)
      const before = JSON.parse(await ev(`JSON.stringify({ done: document.querySelector('.actpick--persona .actpick__done')?.disabled ?? null, all: document.querySelector('.actpick--persona .actpick__all')?.textContent ?? null, later: [...document.querySelectorAll('.actpick--persona button')].some((b) => /not now/i.test(b.textContent)) })`))
      console.log(`  before a pick: ${JSON.stringify(before)}`)
      if (before.done !== true) fail(`Done is not off before anything is picked (${JSON.stringify(before.done)})`)
      if (before.all !== 'Show me everything') fail(`no "Show me everything" (${JSON.stringify(before.all)})`)
      if (before.later) fail('the picker still has "Not now"')
      await page.locator('.actpick--persona [data-persona="drone"]').click().catch(() => fail('no Drone choice'))
      await wait(300)
      const lit = JSON.parse(await ev(`JSON.stringify({ open: !!document.querySelector('.actpick--sheet'), pressed: document.querySelector('.actpick--persona [data-persona="drone"]')?.getAttribute('aria-pressed') ?? null, tick: document.querySelector('.actpick--persona [data-persona="drone"] .actpick__tick--on')?.textContent ?? null })`))
      console.log(`  one tap on Drone: ${JSON.stringify(lit)}`)
      if (lit.open !== true) fail('one tap on Drone closed the picker: it is a toggle now, Done goes on')
      if (lit.pressed !== 'true' || lit.tick !== '✓') fail('Drone did not show its check')
      await page.locator('.actpick--persona .actpick__done').click().catch(() => fail('no Done'))
      await wait(1200)
      const kept = await ev(`localStorage.getItem('scoutngo.homeShow.v1')`)
      console.log(`  Done: kept ${kept}`)
      if (kept !== JSON.stringify({ picks: ['drone'], tiles: ['drone', 'wind'] })) fail(`the picks were kept as ${JSON.stringify(kept)}`)
      if (await ev(`!!document.querySelector('.actpick--sheet')`)) fail('the picker stayed open after Done')
      const asked = await ev(`document.querySelector('.spick__title')?.textContent ?? null`)
      const focused = await ev(`document.activeElement?.classList.contains('spick__search') ?? false`)
      console.log(`  first run: ${asked}, the search box ${focused ? 'focused' : 'NOT focused'}`)
      if (asked !== 'Where do you go outside?') fail(`a bare first launch did not ask where you go outside (${JSON.stringify(asked)})`)
      if (!focused) fail('the first run\'s search box is not focused: typing would need a tap on it first')
      /*
       * SIMPLE-6, H2: the words (town first; the empty state word for word), and the ‹ at the top
       * left goes back to the landing page, whose Open brings the page back. Tapped where a finger
       * would: what is on top at the ‹'s own centre must be the ‹.
       */
      const words = JSON.parse(await ev(`JSON.stringify({ placeholder: document.querySelector('.spick__search')?.placeholder ?? null, empty: document.querySelector('[data-empty="your-spots"]')?.textContent ?? null, privacy: [...document.querySelectorAll('.spick__foot')].some((e) => /Kept on this phone only/.test(e.textContent)) })`))
      console.log(`  H2 words: ${JSON.stringify(words)}`)
      if (words.placeholder !== 'Town, address, beach or park') fail(`the search says ${JSON.stringify(words.placeholder)}, not "Town, address, beach or park"`)
      if (words.empty !== "No spots yet. Search above, or use your location once to see what's near you.") fail(`the empty Your spots says ${JSON.stringify(words.empty)}`)
      if (!words.privacy) fail('the privacy line is gone from the first run')
      const backAt = JSON.parse(await ev(`JSON.stringify((() => { const b = document.querySelector('.spick__back'); if (!b) return null; const r = b.getBoundingClientRect(); const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { left: Math.round(r.left), top: Math.round(r.top), w: Math.round(r.width), onTop: !!h && (h === b || b.contains(h)) } })())`))
      console.log(`  H2 the ‹: ${JSON.stringify(backAt)}`)
      if (backAt === null) fail('the first run has no ‹ back to the landing page')
      else {
        if (!backAt.onTop || backAt.w < 44 || backAt.left > 40) fail(`the first run's ‹ is not a 44 px control on top at the top left: ${JSON.stringify(backAt)}`)
        /* SIMPLE-8b 1.12: one step back each: the where page's ‹ is the picker (Drone still on), the picker's ‹ the landing. */
        await page.locator('.spick__back').click({ timeout: 4000 }).catch(() => fail('the first run\'s ‹ could not be tapped'))
        await wait(1200)
        const backed = JSON.parse(await ev(`JSON.stringify({ what: !!document.querySelector('.actpick--persona'), where: !!document.querySelector('.spick'), drone: document.querySelector('.actpick--persona [data-persona="drone"]')?.getAttribute('aria-pressed') ?? null })`))
        console.log(`  H2 ‹ on the where page: ${JSON.stringify(backed)}`)
        if (!backed.what || backed.where || backed.drone !== 'true') fail(`the where page's ‹ did not go back to "What do you do outside?" with Drone on: ${JSON.stringify(backed)}`)
        await page.locator('.actpick__back').click({ timeout: 4000 }).catch(() => fail('the first run picker\'s ‹ could not be tapped'))
        await wait(1200)
        const landed = JSON.parse(await ev(`JSON.stringify({ landing: !!document.querySelector('.land__go'), picker: !!document.querySelector('.spick, .actpick--sheet'), blank: document.body.innerText.trim().length === 0 })`))
        console.log(`  H2 ‹ on the picker: ${JSON.stringify(landed)}`)
        if (!landed.landing || landed.picker || landed.blank) fail(`the first run picker's ‹ did not go back to the landing page: ${JSON.stringify(landed)}`)
        await page.locator('.land__go').click({ timeout: 5000 }).catch(() => fail('back on the landing, its Open button could not be tapped'))
        await wait(1500)
        const reopened = await ev(`document.querySelector('.actpick--persona .actpick__title')?.textContent ?? null`)
        console.log(`  H2 Open again: ${reopened}`)
        if (reopened !== 'What do you do outside?') fail(`landing › Open › ‹ › ‹ › Open did not bring "What do you do outside?" back first (${JSON.stringify(reopened)})`)
        /* "Show me everything" this time: the five tiles the pictures below are counted on. */
        await page.locator('.actpick__all').click({ timeout: 4000 }).catch(() => fail('no "Show me everything"'))
        await wait(1500)
        const again = await ev(`document.querySelector('.spick__title')?.textContent ?? null`)
        console.log(`  then: ${again}`)
        if (again !== 'Where do you go outside?') fail(`the picker answered did not bring "Where do you go outside?" (${JSON.stringify(again)})`)
        await page.screenshot({ path: join(OUT, 'first-run-2-where.png') })
      }
      /*
       * SIMPLE-5 addendum 6, G4: with no location the page is the title, the search, "Use my
       * location once" and the Your spots empty state, and nothing else until typing: no Try
       * chips, no tabs, no spot rows. Asserted on what IS there (the empty state on the glass,
       * in order under the button), not only on what is not.
       */
      const bare = JSON.parse(await ev(`JSON.stringify((() => {
        const p = document.querySelector('.spick'); if (!p) return { none: true }
        const y = (s) => { const e = p.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? Math.round(r.top) : null }
        return { title: y('.spick__title'), search: y('.spick__search'), locate: y('.spick__locate'), empty: y('[data-empty="your-spots"]'), emptyText: p.querySelector('[data-empty="your-spots"]')?.textContent ?? null, rows: p.querySelectorAll('.spick__row').length, chips: p.querySelectorAll('.spick__chips').length, vh: innerHeight }
      })())`))
      console.log(`  first run, no location: ${JSON.stringify(bare)}`)
      if (bare.none) fail('no picker on the first run to check')
      else {
        if (bare.empty === null) fail('the first run shows no "Your spots" empty state')
        if (!(bare.title < bare.search && bare.search < bare.locate && bare.locate < bare.empty)) fail(`the first run is not title, search, "Use my location once", Your spots, in that order (${JSON.stringify(bare)})`)
        if (bare.rows !== 0 || bare.chips !== 0) fail(`the first run shows ${bare.rows} rows and ${bare.chips} chip rows before anything is typed (Try chips / tabs / a list)`)
        /* "The top half is empty": the block starts at the top, not mid-screen. */
        if (bare.title > bare.vh * 0.25) fail(`the first run's title sits at ${bare.title} px of ${bare.vh}: the top of the page is empty`)
      }
      /* G4: "beach" typed with no location: our spots lead, a town named only "Beach" is hidden, no tabs. Photon's answer is the gate's fixture (scripts/gate/fixtures.mjs), Beach ND first as on 6 Dec. */
      await page.locator('.spick__search').fill('beach').catch(() => {})
      await wait(2500)
      /* SIMPLE-8b, 1.11: one list (no sections), eight rows and then More: the first row is ours, and More shows the geocoder's towns under them. */
      const first8 = await ev(`document.querySelectorAll('.spick__group li[data-group]').length`)
      await page.locator('.spick__more').click({ timeout: 4000 }).catch(() => {})
      await wait(400)
      const typed = JSON.parse(await ev(`JSON.stringify({ first8: ${first8}, sections: document.querySelectorAll('.spick__group').length, kinds: [...document.querySelectorAll('.spick__group li[data-group]')].map((e) => e.dataset.group), names: [...document.querySelectorAll('.spick__group .spick__name')].map((e) => e.textContent), tabs: document.querySelectorAll('.spick [aria-label="Show"]').length })`))
      console.log(`  "beach", no location: ${JSON.stringify(typed)}`)
      if (typed.kinds.length === 0) fail('"beach" found nothing to check on the first run')
      else {
        if (typed.kinds[0] !== 'spot') fail(`"beach": the first row is a ${typed.kinds[0]}, not one of our spots`)
        if (typed.sections !== 1) fail(`"beach": the answers are in ${typed.sections} sections, not one list`)
        if (typed.first8 > 8) fail(`"beach": ${typed.first8} rows before More, not 8`)
        if (typed.names.includes('Beach')) fail('"beach": a town named only "Beach" is shown while our spots matched')
        if (!typed.names.includes('Pine Beach')) fail('"beach": the geocoder\'s towns were not shown at all, so the hiding was not checked against a real answer')
        if (typed.tabs !== 0) fail('"beach": the filter tabs are back')
      }
      await page.locator('.spick__search').fill('').catch(() => {})
      await wait(500)
      /*
       * SIMPLE-6, H3: "Use my location once" opens the home at the place itself: no list step.
       * The clock for the tiles starts at the tap (H3.5: all tiles loaded within 10 s).
       */
      await page.getByRole('button', { name: 'Use my location once' }).click().catch(() => fail('no "Use my location once" on the first run'))
      const picked = Date.now()
      let straight = null
      while (Date.now() - picked < 6000) {
        straight = JSON.parse(await ev(`JSON.stringify({ home: !!document.querySelector('.home .homep__spotname'), list: document.querySelectorAll('.spick .spick__row').length, picker: !!document.querySelector('.spick'), toast: document.querySelector('.home [data-home-toast]')?.textContent ?? null })`))
        if (straight.home || straight.list > 0) break
        await wait(150)
      }
      console.log(`  H3 location once, ${Date.now() - picked} ms: ${JSON.stringify(straight)}`)
      if (straight === null || !straight.home) fail(`"Use my location once" did not open the home (${JSON.stringify(straight)})`)
      if (straight !== null && (straight.list > 0 || straight.picker)) fail(`"Use my location once" showed a list step first (${JSON.stringify(straight)})`)
      /*
       * Addendum 6, G6: the five tiles' pictures (the sky's arc, the drone's
       * bars, the wind's arrows, the tide's curve, the surf's bars) are drawn
       * within 10 s of the pick, each 12 px or more of it on screen.
       */
      const PICS = `JSON.stringify([...document.querySelectorAll('.home .htile')].map((t) => { const p = t.querySelector('.htile__pic'); const d = p?.firstElementChild ?? null; const tr = t.getBoundingClientRect(); return { k: t.dataset.tile, h: p !== null && d !== null && getComputedStyle(p).display !== 'none' ? Math.round(Math.min(p.getBoundingClientRect().height, d.getBoundingClientRect().height)) : 0, ticks: [...t.querySelectorAll('.hpic__tick')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom <= tr.bottom + 1 && r.top >= tr.top - 1 }).map((e) => e.textContent.trim()) } }))`
      let pics = []
      while (Date.now() - picked < 10_000) {
        pics = JSON.parse(await ev(PICS))
        if (pics.length === 5 && pics.every((p) => p.h >= 12)) break
        await wait(250)
      }
      console.log(`  pictures ${Date.now() - picked} ms after the pick: ${pics.map((p) => `${p.k} ${p.h} px${p.k === 'surf' ? ` [${p.ticks.join(' ')}]` : ''}`).join(' · ')}`)
      if (pics.length !== 5) fail(`a fresh install's home has ${pics.length} tiles 10 s after the pick, not 5`)
      for (const p of pics) if (p.h < 12) fail(`a fresh install: the ${p.k} tile drew no picture within 10 s of the pick`)
      /*
       * SIMPLE-6: the Wind tile's line is ONE row here (390 x 664, at the located point, where
       * the side is "cross-onshore"), and its side word is drawn whole inside it; only the
       * gusts may give way (src/core/homeDay.ts windTileLine).
       */
      const windLine = JSON.parse(await ev(`JSON.stringify((() => {
        const l = document.querySelector('.home [data-tile="wind"] .htile__line'); if (!l) return null
        const lr = l.getBoundingClientRect(); const lh = parseFloat(getComputedStyle(l).lineHeight)
        const side = /\\b(offshore|cross-offshore|cross-shore|cross-onshore|onshore)\\b/.exec(l.textContent ?? '')?.[1] ?? null
        let sideIn = null
        const walk = document.createTreeWalker(l, NodeFilter.SHOW_TEXT)
        for (let n = walk.nextNode(); n !== null; n = walk.nextNode()) {
          const i = side === null ? -1 : n.textContent.indexOf(side); if (i < 0) continue
          const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + side.length); const b = r.getBoundingClientRect()
          sideIn = b.width > 0 && b.top >= lr.top - 1 && b.bottom <= lr.bottom + 1 && b.left >= lr.left - 1 && b.right <= lr.right + 1; break
        }
        const give = l.querySelector('.htile__give'); const gr = give?.getBoundingClientRect() ?? null
        return { text: l.textContent, h: Math.round(lr.height), lh: Math.round(lh), side, sideIn, gusts: gr === null ? null : gr.top < lr.bottom - 1 ? 'shown' : 'gave way' }
      })())`))
      console.log(`  wind line at 390 x 664: ${JSON.stringify(windLine)}`)
      if (windLine === null) fail('a fresh install: the Wind tile has no line to check')
      else {
        if (windLine.h > windLine.lh * 1.5) fail(`a fresh install: the Wind tile's line takes ${windLine.h} px, more than one row of ${windLine.lh} px`)
        if (windLine.side !== null && windLine.sideIn !== true) fail(`a fresh install: the Wind tile's side word "${windLine.side}" is not drawn whole in its line`)
      }
      /* Addendum 5, F6: the Surf chart keeps its axis, "now" and its last hour (D1). */
      const surfPic = pics.find((p) => p.k === 'surf')
      /* D1.1: the ticks are the next daylight run's: "now" when it starts this hour, else its day and first hour ("Sun 7a"); three across. */
      if (surfPic !== undefined && surfPic.h >= 12 && ((!surfPic.ticks.includes('now') && !/^[A-Z][a-z]{2} /.test(surfPic.ticks[0] ?? '')) || surfPic.ticks.length < 2)) fail(`a fresh install: the Surf tile's bars have no time words (${JSON.stringify(surfPic.ticks)})`)
      await wait(Math.max(0, 5000 - (Date.now() - picked)))
      const opened = await ev(`document.querySelector('.home .homep__spotname')?.textContent ?? null`)
      console.log(`  then the home: ${opened}`)
      if (opened === null) fail('picking a spot did not open the home')
      /* SIMPLE-8b 1.12: asked before the where page, so never again over the home. */
      if (await ev(`!!document.querySelector('.actpick--sheet')`)) fail('"What do you do outside?" came up over the home after it was answered first')
      /* H4.5: its one line, held for the home it was about. */
      if (straight?.toast !== 'Home: everything · change in Settings') fail(`the one line after the picker reads ${JSON.stringify(straight?.toast ?? null)} on the home`)
      const after = JSON.parse(await ev(`JSON.stringify({ tiles: [...document.querySelectorAll('.home .htile')].map((t) => t.dataset.tile).join(' '), pill: document.querySelector('.home .homep__pill')?.textContent ?? null })`))
      console.log(`  the home: ${JSON.stringify(after)}`)
      if (after.pill !== null) fail(`the header has the pill ${JSON.stringify(after.pill)}`)
      /*
       * SIMPLE-8b 1.12: "Tap any tile for the full picture" after the line: a tip over the top of the
       * home with its × (10 Dec: a pill in the flow pushing the tiles down); no tile moves for it;
       * gone by itself 6 s after it came; never again (kept on the phone).
       */
      const TIP = `JSON.stringify((() => { const t = document.querySelector('.home [data-home-hint]'); const tile = document.querySelector('.home .htile, .home .hwtile'); return { tip: t === null ? null : { pos: getComputedStyle(t).position, top: Math.round(t.getBoundingClientRect().top), x: !!t.querySelector('.homep__tipx'), xw: Math.round(t.querySelector('.homep__tipx')?.getBoundingClientRect().width ?? 0) }, tileTop: tile === null ? null : Math.round(tile.getBoundingClientRect().top), kept: localStorage.getItem('scoutngo.tileHint.v1') } })())`
      let tipOn = null
      while (Date.now() - picked < 9000) {
        tipOn = JSON.parse(await ev(TIP))
        if (tipOn.tip !== null) break
        await wait(150)
      }
      console.log(`  the tip, ${Date.now() - picked} ms after the pick: ${JSON.stringify(tipOn)}`)
      await page.screenshot({ path: join(OUT, 'first-run-3-home-tip.png') })
      if (tipOn === null || tipOn.tip === null) fail('no "Tap any tile for the full picture" on the first home')
      else {
        if (tipOn.tip.pos !== 'absolute' && tipOn.tip.pos !== 'fixed') fail(`the tip is in the flow (${tipOn.tip.pos}): it pushes the tiles down`)
        if (!tipOn.tip.x || tipOn.tip.xw < 44) fail(`the tip has no 44 px × (${JSON.stringify(tipOn.tip)})`)
        /* The line's 3 s, then the tip's 6 s (src/lib/tileHint.ts TILE_HINT_MS, held to the ms by tileHint.test.tsx), with slack for this machine. */
        let tipOff = tipOn
        while (Date.now() - picked < 12_000) {
          tipOff = JSON.parse(await ev(TIP))
          if (tipOff.tip === null) break
          await wait(200)
        }
        const lasted = Date.now() - picked
        console.log(`  the tip gone ${lasted} ms after the pick: ${JSON.stringify(tipOff)}`)
        if (tipOff.tip !== null) fail(`the tip was still up ${lasted} ms after the pick (the line's 3 s, then 6 s)`)
        if (tipOff.tileTop !== tipOn.tileTop) fail(`a tile moved when the tip went (${tipOn.tileTop} → ${tipOff.tileTop} px): it pushed the home down`)
        if (tipOff.kept !== 'done') fail(`the tip's end was not kept on the phone (${JSON.stringify(tipOff.kept)})`)
      }
      await page.screenshot({ path: join(OUT, `home-first-run.png`) })
      /*
       * SIMPLE-6, H3.3 + H3.5: the home's spot ⌄ leads with Nearby, the six nearest of our
       * spots each with its distance, then Your spots, then the search. Looked at before the
       * reload below: this context's navigator.webdriver is true, so a reload opens the planner
       * (src/lib/briefingOpen.ts), not the home. H4's toast is in the flow under the header.
       */
      await page.locator('.homep__spot').click({ timeout: 4000 }).catch((e) => fail(`the home's spot ⌄ could not be tapped: ${String(e).split('\n').slice(0, 12).join(' | ')}`))
      await wait(1500)
      const drop = JSON.parse(await ev(`JSON.stringify((() => {
        const p = document.querySelector('.spick'); if (!p) return { none: true }
        const y = (s) => { const e = p.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return r.height > 0 ? Math.round(r.top + p.scrollTop) : null }
        const subs = [...p.querySelectorAll('[data-nearby] .spick__row')].map((b) => b.querySelector('.spick__sub')?.textContent ?? '')
        return { label: [...p.querySelectorAll('.spick__label')].map((e) => e.textContent)[0] ?? null, nearby: y('[data-nearby]'), yours: y('[data-empty="your-spots"], [aria-label="Your spots"]'), search: y('.spick__search'), subs, focused: document.activeElement?.classList.contains('spick__search') ?? false }
      })())`))
      console.log(`  H3 the spot ⌄: ${JSON.stringify(drop)}`)
      await page.screenshot({ path: join(OUT, `spot-dropdown-nearby.png`) })
      if (drop.none) fail('the home\'s spot ⌄ opened no picker')
      else {
        if (drop.label !== 'Nearby' || drop.nearby === null) fail(`the spot ⌄ does not lead with Nearby (${JSON.stringify(drop)})`)
        /* SIMPLE-8b, 1.12: the search box at the top (pinned with the title and ×), then Nearby, then Your spots. */
        else if (!(drop.search < drop.nearby && drop.nearby < drop.yours)) fail(`the spot ⌄ is not the search, then Nearby, then Your spots (${JSON.stringify(drop)})`)
        /* Five at the oceanfront since SIMPLE-8b, 1.12: the sixth was a second "Virginia Beach" (the Croatan and North End cams, now our Croatan and North End). */
        if (drop.subs.length < 5 || drop.subs.length > 6) fail(`near Virginia Beach the spot ⌄ offers ${drop.subs.length} of our spots, not the five or six nearest`)
        if (!drop.subs.every((t) => /· (\d+(\.\d)? mi|here)\b/.test(t))) fail(`a Nearby spot has no distance: ${JSON.stringify(drop.subs)}`)
        if (drop.focused) fail('the spot ⌄ focused its search: the keyboard would cover Nearby')
      }
      /* H4.6: shown once per phone. */
      await page.reload({ waitUntil: 'load' }).catch(() => undefined)
      await wait(3000)
      const again = await ev(`!!document.querySelector('.actpick--sheet')`)
      console.log(`  after a reload, the picker is ${again ? 'BACK' : 'not shown'}`)
      if (again) fail('the picker came back by itself after it was answered')
      await ctx.close()

      /*
       * SIMPLE-8b 1.12, THE INSTALLED APP: a wiped install from the home-screen icon
       * (navigator.standalone, the iPhone 13's 47/34 insets) opens the same way, the picker
       * first; and "Use my location once" on a phone that never answers (the installed app
       * with no prompt shown, 10 Dec) says "Finding you…" at the tap and the switch to change
       * after 10 s: never a silent nothing.
       */
      const inst = await browsers[engine].newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 } })
      await inst.addInitScript(() => {
        Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true })
        Object.defineProperty(Navigator.prototype, 'geolocation', { get: () => ({ getCurrentPosition: () => { window.__asked = (window.__asked ?? 0) + 1 }, watchPosition: () => 0, clearWatch: () => {} }), configurable: true })
        const add = () => {
          const st = document.createElement('style')
          st.textContent = ':root{--safe-top:47px!important;--safe-bottom:34px!important}'
          document.head.appendChild(st)
        }
        if (document.head) add()
        else document.addEventListener('DOMContentLoaded', add)
      })
      const ip = await inst.newPage()
      await ip.clock.install({ time: new Date('2026-11-02T14:17:00Z') })
      await ip.clock.resume()
      await ip.goto(`${APP_ORIGIN}/`)
      await ip.waitForTimeout(2500)
      await ip.locator('.land__go').click({ timeout: 5000 }).catch(() => fail('installed: a fresh install showed no landing with its Open button'))
      await ip.waitForTimeout(1500)
      const instFirst = await ip.evaluate(`JSON.stringify({ what: document.querySelector('.actpick--persona .actpick__title')?.textContent ?? null, where: !!document.querySelector('.spick') })`)
      console.log(`  installed, first run, Open: ${instFirst}`)
      await ip.screenshot({ path: join(OUT, 'first-run-installed-1-what.png') })
      if (JSON.parse(instFirst).what !== 'What do you do outside?' || JSON.parse(instFirst).where) fail(`installed: a fresh install's Open is not "What do you do outside?" first (${instFirst})`)
      await ip.locator('.actpick__all').click({ timeout: 4000 }).catch(() => fail('installed: no "Show me everything"'))
      await ip.waitForTimeout(1500)
      const instWhere = await ip.evaluate(`document.querySelector('.spick__title')?.textContent ?? null`)
      console.log(`  installed, then: ${instWhere}`)
      if (instWhere !== 'Where do you go outside?') fail(`installed: the picker answered did not bring "Where do you go outside?" (${JSON.stringify(instWhere)})`)
      await ip.getByRole('button', { name: 'Use my location once' }).click({ timeout: 4000 }).catch(() => fail('installed: no "Use my location once"'))
      const tapped = Date.now()
      await ip.waitForTimeout(300)
      const finding = await ip.evaluate(`JSON.stringify({ button: document.querySelector('.spick__locate')?.textContent ?? null, asked: window.__asked ?? 0, line: document.querySelector('[data-locate-line]')?.textContent ?? null })`)
      console.log(`  installed, location once, at the tap: ${finding}`)
      await ip.screenshot({ path: join(OUT, 'first-run-installed-2-finding.png') })
      if (JSON.parse(finding).button !== 'Finding you…') fail(`installed: the tap did not say "Finding you…" (${finding})`)
      if (JSON.parse(finding).asked !== 1) fail(`installed: the tap asked the phone ${JSON.parse(finding).asked} times, not once`)
      let silent = null
      while (Date.now() - tapped < 13_000) {
        silent = await ip.evaluate(`document.querySelector('[data-locate-line]')?.textContent ?? null`)
        if (silent !== null) break
        await ip.waitForTimeout(250)
      }
      console.log(`  installed, location once, ${Date.now() - tapped} ms with no answer: ${JSON.stringify(silent)}`)
      await ip.screenshot({ path: join(OUT, 'first-run-installed-3-no-answer.png') })
      if (silent !== 'No answer from the phone: Settings › Privacy & Security › Location Services › Safari Websites › While Using, then Retry') fail(`installed: no answer from the phone, and after 10 s the page says ${JSON.stringify(silent)}`)
      else if (Date.now() - tapped < 9500) fail('installed: the no-answer line came before 10 s')
      await inst.close()
    }
    await ctx.close()
    watchdog.note(label)
  }
} finally {
  for (const b of Object.values(browsers)) await b.close()
}
watchdog.stop()
if (looked === 0) {
  console.log('=== BRIEFING AUDIT ABORTED: nothing was looked at ===')
  process.exit(2)
}
console.log(`  screenshots: ${OUT}`)
console.log(`\n=== BRIEFING PROBLEMS: ${problems} ===`)
process.exit(problems === 0 ? 0 : 1)
