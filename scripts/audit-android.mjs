/*
 * ANDROID CHROME, THE LAUNCH CHECKLIST'S CORE STEPS (Batch SIMPLE-5, B2).
 *
 * Usage:  node scripts/audit-android.mjs [outDir]
 * Exits:  0 clean; 1 a problem; 2 it could not look, or ran no steps.
 *
 * A Pixel 7 as Playwright's Chromium emulates it (412 x 915, mobile, touch),
 * the gate's fixtures behind it, taps for taps. The steps are the ones of
 * docs/launch-checklist.md a script can do (checks 1, 9 part, 10, 15 part;
 * the rest needs the phone and is marked there):
 *
 *   install      the manifest is the one Chrome installs: CDP
 *                Page.getInstallabilityErrors returns none, Page.getAppManifest
 *                returns no warnings, the icons (any 192, any 512, maskable
 *                512) load as PNGs of their size, theme and background colour
 *                are the app's navy (src/styles/tokens.css --d-night-top)
 *   cold open    (check 1) the home draws: the spot, the six tiles
 *   each tile    (check 10) every tile opens its page; the page is on top
 *                (the tile is no longer what a finger would hit)
 *   system back  the page opened, history.back() (Playwright goBack, which
 *                is what the system Back gesture asks of Chrome): the app
 *                is still this origin and the home is on top again. A page
 *                that sends the app to the page before it is the bug this
 *                audit exists for (src/lib/systemBack.ts). The app is
 *                opened from about:blank, so there IS a page before it to
 *                wrongly land on
 *   menu, map    Menu opens and Back closes it; the map opens and Back is the home
 *   leaving      from the home Back does leave (the app is not a trap)
 *   pull         in a Chrome TAB a touch pull down on the home draws no
 *                pull of the app's own (Batch SIMPLE-6, H5.5: the browser
 *                owns it there) and the document did not reload (a marker
 *                survives); html and body both carry overscroll-behavior:
 *                none. In the INSTALLED app (display-mode standalone,
 *                emulated) a real touch pull (CDP touch events) slides the
 *                page down with the one spinner in the gap above it, over no
 *                tile; the release refreshes without reloading the document
 *
 * NOT LOOKED AT, SAID PLAINLY: the real Back gesture and button of an Android
 * phone, Chrome's pull-to-refresh UI (headless Chromium has none: the CSS that
 * switches it off is read, not the refresh itself), and the real install
 * prompt. Those are on the phone (docs/android-play.md, the checklist).
 *
 * AND IT CAN FAIL: the system Back module taken out, the first tile's Back
 * must be reported (the audit's own proof lives in tests/systemBack.test.ts
 * for the logic and in the run's log for the browser).
 */
import { mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, devices } from './gate/playwright.mjs'
import { ensureApp, findChrome, guardAudit, startWatchdog, APP_ORIGIN } from './preflight.mjs'

guardAudit('android')
const watchdog = startWatchdog('android', 600_000)
const OUT = process.argv[2] ?? join(process.env.SCOUTNGO_OUT ?? tmpdir(), 'android')
mkdirSync(OUT, { recursive: true })
await ensureApp()

const NAVY = /--d-night-top:\s*(#[0-9a-f]{6})/i.exec(readFileSync('src/styles/tokens.css', 'utf8'))?.[1]?.toLowerCase()
if (!NAVY) throw new Error('--d-night-top not found in src/styles/tokens.css')
const SPOT = { at: { lat: 36.8435575, lon: -75.9713104 }, name: { key: 'x', name: 'Virginia Beach Fishing Pier' }, shootKind: 'sunset', platform: 'both', reachMeters: 2000 }

let problems = 0
let steps = 0
const fail = (why) => {
  console.log('      PROBLEM: ' + why)
  problems += 1
}
const pass = (what) => {
  steps += 1
  console.log('  ok  ' + what)
}

/** Whether `sel` is what a finger would hit at its own centre. */
const ON_TOP = (sel) => `(() => {
  const e = document.querySelector(${JSON.stringify(sel)})
  if (!e) return false
  const r = e.getBoundingClientRect()
  if (r.width === 0 || r.height === 0) return false
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
  return hit !== null && (hit === e || e.contains(hit))
})()`

const browser = await chromium.launch({ executablePath: findChrome() })
try {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, serviceWorkers: 'block' })
  await ctx.addInitScript((spot) => {
    /* A phone's open: the home first (src/lib/briefingOpen.ts reads webdriver as "not a person"). */
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })
    try {
      localStorage.setItem('scoutngo.landing.v1', 'true')
      localStorage.setItem('scoutngo.nearMe.v1', 'off')
      localStorage.setItem('scoutngo.persona.v1', 'surf')
      if (!localStorage.getItem('scoutngo.lastSetup.v1')) localStorage.setItem('scoutngo.lastSetup.v1', JSON.stringify(spot))
    } catch {
      /* about:blank */
    }
  }, SPOT)
  const page = await ctx.newPage()
  await page.clock.install({ time: new Date('2026-11-02T15:30:00Z') })
  await page.clock.resume()
  const wait = (ms) => page.waitForTimeout(ms)
  const ev = (x) => page.evaluate(x)
  const shot = (name) => page.screenshot({ path: join(OUT, name + '.png') })

  /* ------------------------------------------------------------ install */
  await page.goto('about:blank')
  await page.goto(`${APP_ORIGIN}/`)
  await page.locator('.home [data-tile]').first().waitFor({ timeout: 20_000 })
  await wait(1500)
  const cdp = await ctx.newCDPSession(page)
  const errs = await cdp.send('Page.getInstallabilityErrors')
  /* in-incognito is the emulated browser's own state (a fresh Playwright context), not the app's. */
  const list = (errs.installabilityErrors ?? []).filter((e) => e.errorId !== 'in-incognito')
  if (list.length > 0) fail(`Chrome finds ${list.length} installability error(s): ${list.map((e) => e.errorId + ' ' + JSON.stringify(e.errorArguments)).join('; ')}`)
  else pass('install: Chrome reports zero installability errors')
  const man = await cdp.send('Page.getAppManifest')
  if (!man.url || !man.data) fail('Chrome read no manifest')
  else {
    const m = JSON.parse(man.data)
    const warns = (man.errors ?? []).map((e) => e.message)
    if (warns.length > 0) fail(`the manifest has warnings: ${warns.join(' | ')}`)
    else pass('install: the manifest parses with no warnings')
    if (String(m.theme_color).toLowerCase() !== NAVY || String(m.background_color).toLowerCase() !== NAVY) fail(`theme ${m.theme_color} / background ${m.background_color}, not the navy ${NAVY}`)
    else pass(`install: theme and background are the navy ${NAVY}`)
    const meta = await ev(`document.querySelector('meta[name="theme-color"]')?.content ?? null`)
    if (String(meta).toLowerCase() !== NAVY) fail(`the page's theme-color is ${meta}, not ${NAVY}`)
    for (const [size, purpose] of [['192x192', 'any'], ['512x512', 'any'], ['512x512', 'maskable']]) {
      const icon = (m.icons ?? []).find((i) => i.sizes === size && String(i.purpose ?? 'any').split(' ').includes(purpose))
      if (!icon) {
        fail(`no ${size} ${purpose} icon in the manifest`)
        continue
      }
      const got = await ev(`fetch(${JSON.stringify(icon.src)}).then(async (r) => { const b = await createImageBitmap(await r.blob()); return { ok: r.ok, type: r.headers.get('content-type'), w: b.width, h: b.height } }).catch((e) => ({ ok: false, type: String(e), w: 0, h: 0 }))`)
      if (!got.ok || got.type !== 'image/png' || `${got.w}x${got.h}` !== size) fail(`${icon.src}: ${JSON.stringify(got)}, wanted a ${size} PNG`)
      else pass(`install: ${icon.src} is a ${size} PNG (${purpose})`)
    }
  }

  /* ----------------------------------------------------------- cold open */
  const tiles = await ev(`[...document.querySelectorAll('.home [data-tile]')].map((t) => t.dataset.tile)`)
  if (!tiles.includes('weather') || tiles.length < 5) fail(`the home drew ${JSON.stringify(tiles)}, wanted Weather and at least four tiles`)
  else pass(`cold open: the home drew ${tiles.join(' ')}`)
  await shot('home')

  const homeIsUp = () => ev(ON_TOP('.home [data-tile="weather"]'))
  const here = () => ev(`location.origin + location.pathname`)

  /* ---------------------------------------------------- each tile, then Back */
  for (const kind of tiles) {
    if (!(await homeIsUp())) {
      fail(`${kind}: the home is not on top before the tile is tapped`)
      continue
    }
    const target = kind === 'weather' ? '.home .hwtile__main' : `.home [data-tile="${kind}"] .htile__open`
    await page.locator(target).first().tap({ timeout: 5000 }).catch((e) => fail(`${kind}: could not tap its tile (${String(e).slice(0, 80)})`))
    await wait(2200)
    const covered = !(await ev(ON_TOP(`.home [data-tile="${kind}"]`)))
    if (!covered) {
      fail(`${kind}: the tile was tapped and no page came over the home`)
      continue
    }
    if (['weather', 'sky', 'surf'].includes(kind)) await shot('page-' + kind)
    const before = await ev(`history.length`)
    await page.goBack({ waitUntil: 'commit' }).catch(() => null)
    await wait(1500)
    const at = await here()
    if (!at.startsWith(APP_ORIGIN)) fail(`${kind}: the system Back left the app for ${at} (history was ${before} deep)`)
    else if (!(await homeIsUp())) fail(`${kind}: the system Back did not bring the home back (on ${at}); the page is still up`)
    else pass(`each tile: ${kind} opened, system Back closed it, the home is on top`)
    /* Anything that left the origin is brought back so the next tile is looked at honestly. */
    if (!at.startsWith(APP_ORIGIN)) {
      await page.goto(`${APP_ORIGIN}/`)
      await page.locator('.home [data-tile]').first().waitFor({ timeout: 20_000 })
      await wait(1000)
    }
  }

  /* ------------------------------------------------------------ menu, map */
  await page.locator('.home button[aria-label="Menu"]').tap({ timeout: 5000 })
  await wait(900)
  const menuUp = await ev(`!!document.querySelector('.menu')`)
  if (!menuUp) fail('the Menu button opened no menu')
  else {
    await page.goBack({ waitUntil: 'commit' }).catch(() => null)
    await wait(1000)
    if (!(await here()).startsWith(APP_ORIGIN)) fail('the system Back from the Menu left the app')
    else if (await ev(`!!document.querySelector('.menu')`)) fail('the system Back left the Menu open')
    else pass('menu: Back closed it, the home is under')
  }
  if (!(await here()).startsWith(APP_ORIGIN)) {
    await page.goto(`${APP_ORIGIN}/`)
    await page.locator('.home [data-tile]').first().waitFor({ timeout: 20_000 })
  }
  await page.locator('.home button[aria-label="Open the map"]').tap({ timeout: 5000 })
  await wait(3500)
  if (await homeIsUp()) fail('the map button opened no map')
  else {
    await shot('map')
    /* Opened from the home the map has no Menu button (PlanMode menuHidden): its Back is the home. */
    await page.goBack({ waitUntil: 'commit' }).catch(() => null)
    await wait(1500)
    if (!(await here()).startsWith(APP_ORIGIN)) fail('map: the system Back from the map left the app')
    else if (!(await homeIsUp())) fail('map: the system Back from the map did not reach the home')
    else pass('map: system Back is the home')
  }
  if (!(await here()).startsWith(APP_ORIGIN)) {
    await page.goto(`${APP_ORIGIN}/`)
    await page.locator('.home [data-tile]').first().waitFor({ timeout: 20_000 })
    await wait(1000)
  }

  /* ---------------------------------------------------------------- pull */
  const css = await ev(`JSON.stringify({ html: getComputedStyle(document.documentElement).overscrollBehaviorY, body: getComputedStyle(document.body).overscrollBehaviorY })`)
  const o = JSON.parse(css)
  if (o.html !== 'none' || o.body !== 'none') fail(`overscroll-behavior-y is html ${o.html}, body ${o.body}: Chrome's own pull-to-refresh is not switched off`)
  else pass('pull: html and body both carry overscroll-behavior none')
  await ev(`window.__marker = 'same document'`)
  const x = 206
  const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  await touch('touchStart', 300)
  let seen = null
  for (let y = 300; y <= 620; y += 20) {
    await touch('touchMove', y)
    await wait(30)
    seen = (await ev(`document.querySelector('.homep__pull')?.dataset.pull ?? document.querySelector('.homep__pullind')?.dataset.pullPhase ?? document.querySelector('.home.homep')?.dataset.pull ?? null`)) ?? seen
  }
  await shot('pull')
  await touch('touchEnd', 620)
  await wait(1500)
  const marker = await ev(`window.__marker ?? null`)
  /* Batch SIMPLE-6, H5.5: in a tab the browser owns the pull; the installed app's pull is looked at below. */
  if (seen !== null) fail(`a touch pull in a Chrome tab drew the app's own pull (${seen}); in a tab the browser owns it`)
  else pass('pull: in a tab the app draws no pull of its own')
  if (marker !== 'same document') fail('the pull reloaded the document')
  else pass('pull: the document did not reload')

  /* -------------------------------------------------------------- leaving */
  let presses = 0
  for (; presses < 4; presses += 1) {
    if (!(await here()).startsWith(APP_ORIGIN)) break
    await page.goBack({ waitUntil: 'commit' }).catch(() => null)
    await wait(900)
  }
  const out = await here()
  if (out.startsWith(APP_ORIGIN)) fail(`from the home, ${presses} Backs and still in the app: the app is a trap`)
  else pass(`leaving: from the home the app let go in ${presses} Back${presses === 1 ? '' : 's'} (${out})`)

  /*
   * ------------------------------------- first run: the system Back (SIMPLE-6, H2)
   * A fresh install, opened from about:blank: landing › Open ScoutNGo › the system Back is the
   * landing page again (the first run's ‹, src/lib/systemBack.ts), never the page before the
   * app and never a blank page.
   */
  const fresh = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, serviceWorkers: 'block' })
  await fresh.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }))
  const fp = await fresh.newPage()
  await fp.clock.install({ time: new Date('2026-11-02T15:30:00Z') })
  await fp.clock.resume()
  await fp.goto('about:blank')
  await fp.goto(`${APP_ORIGIN}/`)
  const opened = await fp.locator('.land__go').tap({ timeout: 10_000 }).then(() => true, () => false)
  if (!opened) fail('first run: a fresh install showed no landing with its Open button')
  else {
    /* SIMPLE-8b 1.12: the first run opens on "What do you do outside?", its ‹ the pages' own. */
    await fp.locator('.actpick__back').waitFor({ timeout: 10_000 }).catch(() => {})
    /* The guard goes on a moment after the tap (LOOK_AFTER_MS). */
    await fp.waitForTimeout(3000)
    const where = await fp.evaluate(`document.querySelector('.actpick--persona .actpick__title')?.textContent ?? null`)
    await fp.goBack({ waitUntil: 'commit' }).catch(() => null)
    await fp.waitForTimeout(1500)
    const at = await fp.evaluate(`location.origin + location.pathname`).catch(() => 'gone')
    const now = at.startsWith(APP_ORIGIN) ? JSON.parse(await fp.evaluate(`JSON.stringify({ landing: !!document.querySelector('.land__go'), picker: !!document.querySelector('.spick, .actpick--sheet'), blank: document.body.innerText.trim().length === 0 })`)) : null
    console.log(`  first run: ${where}, then the system Back: ${at} ${JSON.stringify(now)}`)
    if (where !== 'What do you do outside?') fail(`first run: Open showed ${JSON.stringify(where)}, not "What do you do outside?"`)
    else if (now === null) fail(`first run: the system Back from "What do you do outside?" left the app for ${at}`)
    else if (!now.landing || now.picker || now.blank) fail(`first run: the system Back did not go back to the landing page: ${JSON.stringify(now)}`)
    else pass('first run: landing › Open › the system Back is the landing page')
  }
  await fresh.close()

  /* ------------------------------------------- the installed look, for the contact sheet */
  const inst = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 412, height: 915 }, serviceWorkers: 'block' })
  await inst.addInitScript((spot) => {
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })
    try {
      localStorage.setItem('scoutngo.landing.v1', 'true')
      localStorage.setItem('scoutngo.nearMe.v1', 'off')
      localStorage.setItem('scoutngo.persona.v1', 'surf')
      if (!localStorage.getItem('scoutngo.lastSetup.v1')) localStorage.setItem('scoutngo.lastSetup.v1', JSON.stringify(spot))
    } catch {
      /* about:blank */
    }
    /* Batch SIMPLE-6, H5: launched from the icon, display-mode standalone (src/lib/displayMode.ts reads it). */
    const mm = window.matchMedia.bind(window)
    window.matchMedia = (q) => (/display-mode:\s*standalone/.test(q) ? { matches: true, media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false } : mm(q))
    const add = () => {
      const s = document.createElement('style')
      s.textContent = ':root{--safe-top:24px!important;--safe-bottom:0px!important}'
      document.head.appendChild(s)
    }
    if (document.head) add()
    else document.addEventListener('DOMContentLoaded', add)
  }, SPOT)
  const ip = await inst.newPage()
  await ip.clock.install({ time: new Date('2026-11-02T15:30:00Z') })
  await ip.clock.resume()
  await ip.goto(`${APP_ORIGIN}/`)
  await ip.locator('.home [data-tile]').first().waitFor({ timeout: 20_000 })
  await ip.waitForTimeout(2500)
  await ip.screenshot({ path: join(OUT, 'installed-home.png') })
  /* Batch SIMPLE-6, H5: the installed app's own pull, with real touch events (CDP). */
  {
    const icdp = await inst.newCDPSession(ip)
    await ip.evaluate(() => {
      window.__marker = 'same document'
    })
    const restTop = await ip.evaluate(() => document.querySelector('.homep__body')?.getBoundingClientRect().top ?? NaN)
    const itouch = (type, y) => icdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 206, y }] })
    await itouch('touchStart', 300)
    for (let y = 300; y <= 500; y += 20) {
      await itouch('touchMove', y)
      await ip.waitForTimeout(30)
    }
    await ip.waitForTimeout(150)
    const mid = await ip.evaluate(() => {
      const ind = document.querySelector('.homep__pullind')
      const r = ind?.getBoundingClientRect() ?? null
      const cards = [...document.querySelectorAll('.home [data-tile], .home .hmoment, .home .homep__head')].map((el) => el.getBoundingClientRect())
      const over = r === null ? 0 : cards.filter((b) => b.height > 0 && r.top < b.bottom && r.bottom > b.top).length
      const headTop = document.querySelector('.homep__head')?.getBoundingClientRect().top ?? NaN
      return { phase: ind?.dataset.pullPhase ?? null, bottom: r?.bottom ?? null, headTop, bodyTop: document.querySelector('.homep__body')?.getBoundingClientRect().top ?? NaN, over, pill: document.querySelector('.homep__pull')?.textContent ?? null }
    })
    await ip.screenshot({ path: join(OUT, 'installed-pull.png') })
    await itouch('touchEnd', 500)
    /*
     * What the release did, sampled every 50 ms for 1.5 s: it must have started the refresh (the spinner
     * spinning, or "Updated"). Data only seconds old can come back at once, and when a source stays older
     * than the pull the gap just closes (src/core/pullGesture.ts), so one look at 400 ms could miss it.
     */
    const phases = await ip.evaluate(async () => {
      const seen = []
      for (let i = 0; i < 30; i += 1) {
        seen.push(document.querySelector('.homep__pullind')?.dataset.pullPhase ?? null)
        await new Promise((r) => setTimeout(r, 50))
      }
      return seen
    })
    const rel = phases.find((p) => p === 'refreshing' || p === 'updated') ?? phases[0] ?? null
    await ip.waitForTimeout(2900)
    const after = await ip.evaluate(() => ({ marker: window.__marker ?? null, slide: document.querySelector('.home.homep')?.dataset.pull ?? null, bodyTop: document.querySelector('.homep__body')?.getBoundingClientRect().top ?? NaN }))
    console.log(`  installed pull: mid ${JSON.stringify(mid)}, body moved ${(mid.bodyTop - restTop).toFixed(1)} px; released ${rel}; after ${JSON.stringify(after)}`)
    if (mid.phase !== 'ready') fail(`installed pull: a 200 px touch pull showed the indicator "${mid.phase}", not ready`)
    else if (mid.bottom === null || mid.bottom > mid.headTop || mid.over > 0) fail(`installed pull: the indicator (to ${mid.bottom}) is not in the gap above the content (from ${mid.headTop}), or over ${mid.over} cards`)
    else if (mid.pill !== null) fail(`installed pull: a pill says "${mid.pill}"`)
    else if (!(mid.bodyTop - restTop >= 60)) fail(`installed pull: the page did not slide down (${(mid.bodyTop - restTop).toFixed(1)} px)`)
    else pass(`installed pull: the page slid ${(mid.bodyTop - restTop).toFixed(0)} px, the spinner in the gap above it, over no card`)
    if (rel !== 'refreshing' && rel !== 'updated') fail(`installed pull: released, the indicator is "${rel}", not refreshing`)
    else if (after.marker !== 'same document') fail('installed pull: the release reloaded the document')
    else if (after.slide !== null || Math.abs(after.bodyTop - restTop) > 0.5) fail(`installed pull: 4 s after the release the page has not settled back (${after.slide}, ${(after.bodyTop - restTop).toFixed(1)} px)`)
    else pass(`installed pull: released, ${rel}; the page settled back, the same document`)
  }
  for (const kind of ['weather', 'sky']) {
    await ip.locator(kind === 'weather' ? '.home .hwtile__main' : `.home [data-tile="${kind}"] .htile__open`).first().tap({ timeout: 5000 })
    await ip.waitForTimeout(2500)
    await ip.screenshot({ path: join(OUT, `installed-page-${kind}.png`) })
    await ip.goBack({ waitUntil: 'commit' }).catch(() => null)
    await ip.waitForTimeout(1200)
  }
  pass('installed look: home, Weather and Sky photographed with the 24 px status bar')
} finally {
  await browser.close()
}

if (steps < 12 && problems === 0) {
  console.log(`\n=== ANDROID AUDIT ABORTED: ${steps} steps passed and none failed; the walk is 12 or more, so it did not look ===`)
  process.exit(2)
}
console.log(`\n=== ANDROID PROBLEMS: ${problems} (${steps} steps passed) ===`)
watchdog.stop()
process.exit(problems === 0 ? 0 : 1)
