/*
 * SWIPE BACK FROM THE LEFT EDGE, AND THE ‹ ON EVERY PAGE (SIMPLE-8, 4.7).
 *
 * Usage:  node scripts/audit-swipe-back.mjs [outDir]
 * Exits:  0 clean; 1 a problem; 2 it could not look, or ran no steps.
 *
 * The installed iPhone app, emulated as audit-refresh.mjs does it (Safari's
 * own navigator.standalone true, the iPhone 13's 47/34 px insets), in
 * Chromium with the iPhone 13's size, user agent and touch: WebKit under
 * Playwright has no touch drag, and CDP's Input.dispatchTouchEvent is a real
 * touch (pointer and touch events, in order). From the home, as a person:
 *
 *   the ‹        every page opened below has its Back at the top left, the
 *                same size and the same place as every other page's, and
 *                at least 44 px; the map's Back (in the map's own top bar)
 *                the pages' size and left edge, its top the bar's
 *   each tile    every tile's page: a swipe from 8 px to 268 px, slowly
 *                (the release is past 35% of the width, so its speed does
 *                not matter): the home is on top again
 *   mid-swipe    the page sits under the finger (its box translated by the
 *                finger's travel) and something is under it: the home
 *                dimmed, or the navy ground where the home is not drawn under
 *   short        a short slow swipe (8 → 70 px) snaps back: the page stays,
 *                in place, nothing left under it
 *   Settings     Menu › Settings, swiped: the home; Settings › About and
 *                Settings › What leaves my phone, swiped: Settings again
 *   the map      the home's map, swiped from the edge: the home
 *   not the edge a drag that starts 60 px in, on the Weather page's hour
 *                strip and on the map, never navigates
 *   a Safari tab no navigator.standalone: the same edge swipe does nothing
 *                (Safari swipes back itself)
 *   Android      installed (display-mode standalone, no navigator.standalone):
 *                nothing (the system Back already works, B2)
 *
 * The decision itself (start x, travel, speed, width → back or snap) is
 * unit-tested in src/core/edgeSwipe.test.ts and src/lib/edgeSwipeBack.test.ts.
 * NOT LOOKED AT, SAID PLAINLY: a real iPhone's touch timing and the feel of it.
 */
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, devices } from './gate/playwright.mjs'
import { ensureApp, findChrome, guardAudit, startWatchdog, APP_ORIGIN } from './preflight.mjs'

guardAudit('swipe back')
const watchdog = startWatchdog('swipe back', 600_000)
const OUT = process.argv[2] ?? join(process.env.SCOUTNGO_OUT ?? tmpdir(), 'swipe-back')
mkdirSync(OUT, { recursive: true })
await ensureApp()

const SPOT = { at: { lat: 36.8435575, lon: -75.9713104 }, name: { key: 'x', name: 'Virginia Beach Fishing Pier' }, shootKind: 'sunset', platform: 'both', reachMeters: 2000 }
const W = 390
const H = 844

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

/** The page Back on top (as src/lib/edgeSwipeBack.ts pageOnTop finds it), its box, and the box it moves. */
const BACK_ON_TOP = `JSON.stringify((() => {
  const all = [...document.querySelectorAll('.dpage__back, .page__back, .topbar__back')].reverse()
  for (const el of all) {
    if (el.closest('[inert]')) continue
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0 || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) continue
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    if (hit === null || (hit !== el && !el.contains(hit))) continue
    const root = el.closest('body > *')
    return { cls: el.className.baseVal ?? el.className, left: r.left, top: r.top, width: r.width, height: r.height, root: root ? (root.id ? '#' + root.id : root.className) : null }
  }
  return null
})())`

/** The moved box's transform and what is under it, mid-swipe. */
const MID = `JSON.stringify((() => {
  const u = document.querySelector('.eswipe__under')
  const moved = [...document.body.children].find((e) => e.style.transform && e.style.transform.includes('translate'))
  const m = moved ? new DOMMatrix(getComputedStyle(moved).transform) : null
  return { under: u ? u.className : null, underOpacity: u ? Number(getComputedStyle(u).opacity) : null, moved: moved ? (moved.id ? '#' + moved.id : moved.className.split(' ').slice(0, 2).join(' ')) : null, x: m ? m.m41 : null }
})())`

const LEFT_OVER = `JSON.stringify({ under: document.querySelectorAll('.eswipe__under').length, moved: [...document.body.children].filter((e) => e.style.transform && e.style.transform.includes('translate')).length })`

const browser = await chromium.launch({ executablePath: findChrome() })

/** A fresh phone with the spot saved, the home open. `as`: 'iphone' (installed), 'tab' (Safari tab), 'android' (installed). */
async function phone(as) {
  const device = as === 'android' ? devices['Pixel 7'] : devices['iPhone 13']
  const ctx = await browser.newContext({ ...device, viewport: { width: W, height: H }, serviceWorkers: 'block' })
  await ctx.addInitScript(
    ([spot, how]) => {
      Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })
      if (how === 'iphone') {
        Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true })
        const add = () => {
          const st = document.createElement('style')
          st.textContent = ':root{--safe-top:47px!important;--safe-bottom:34px!important}'
          document.head.appendChild(st)
        }
        if (document.head) add()
        else document.addEventListener('DOMContentLoaded', add)
      }
      if (how === 'tab') Object.defineProperty(Navigator.prototype, 'standalone', { get: () => false })
      if (how === 'android') {
        const mm = window.matchMedia.bind(window)
        window.matchMedia = (q) => (/display-mode:\s*standalone/.test(q) ? { matches: true, media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false } : mm(q))
      }
      try {
        localStorage.setItem('scoutngo.landing.v1', 'true')
        localStorage.setItem('scoutngo.nearMe.v1', 'off')
        localStorage.setItem('scoutngo.persona.v1', 'surf')
        if (!localStorage.getItem('scoutngo.lastSetup.v1')) localStorage.setItem('scoutngo.lastSetup.v1', JSON.stringify(spot))
      } catch {
        /* about:blank */
      }
    },
    [SPOT, as],
  )
  const page = await ctx.newPage()
  await page.clock.install({ time: new Date('2026-11-02T15:30:00Z') })
  await page.clock.resume()
  const cdp = await ctx.newCDPSession(page)
  const wait = (ms) => page.waitForTimeout(ms)
  const ev = (x) => page.evaluate(x)
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  /** Polls `expr` until it is truthy or `ms` passes; its last value. */
  const until = async (expr, ms = 6000) => {
    const end = Date.now() + ms
    let v = await ev(expr)
    while (!v && Date.now() < end) {
      await wait(150)
      v = await ev(expr)
    }
    return v
  }
  /** A finger from x0 to x1 at height y, in `n` moves `stepMs` apart; `mid` runs with the finger held at its last move, before the lift. */
  const swipe = async (x0, x1, y, { n = 14, stepMs = 30, mid = null } = {}) => {
    await touch('touchStart', x0, y)
    await wait(stepMs)
    for (let i = 1; i <= n; i += 1) {
      await touch('touchMove', Math.round(x0 + ((x1 - x0) * i) / n), y)
      await wait(stepMs)
    }
    const seen = mid === null ? null : await mid()
    await touch('touchEnd', x1, y)
    await wait(500)
    return seen
  }
  const home = async () => {
    await page.goto(`${APP_ORIGIN}/`)
    await page.locator('.home [data-tile]').first().waitFor({ timeout: 20_000 })
    await wait(1200)
  }
  return { ctx, page, ev, wait, until, swipe, home, shot: (name) => page.screenshot({ path: join(OUT, name + '.png') }) }
}

const homeUp = ON_TOP('.home [data-tile="weather"]')
const tileTarget = (kind) => (kind === 'weather' ? '.home .hwtile__main' : `.home [data-tile="${kind}"] .htile__open`)
/** Backs measured on the way: the ‹ must be the same everywhere. */
const backs = []
const measure = async (p, label) => {
  const b = JSON.parse(await p.ev(BACK_ON_TOP))
  if (b === null) {
    fail(`${label}: no page Back (‹) on top`)
    return null
  }
  backs.push({ label, ...b })
  return b
}

try {
  /* ----------------------------------------------------- the installed iPhone app */
  const p = await phone('iphone')
  await p.home()
  const tiles = await p.ev(`[...document.querySelectorAll('.home [data-tile]')].map((t) => t.dataset.tile)`)
  if (tiles.length < 4) fail(`the home drew ${JSON.stringify(tiles)}, wanted at least four tiles`)
  else pass(`the home drew ${tiles.join(' ')}`)

  const midShots = new Set()
  for (const kind of tiles) {
    if (!(await p.until(homeUp, 4000))) {
      await p.home()
      if (!(await p.ev(homeUp))) {
        fail(`${kind}: the home is not on top before its tile is tapped`)
        continue
      }
    }
    await p.page.locator(tileTarget(kind)).first().tap({ timeout: 5000 }).catch((e) => fail(`${kind}: could not tap its tile (${String(e).slice(0, 80)})`))
    const opened = await p.until(`!(${homeUp}) && ${BACK_ON_TOP} !== 'null'`, 8000)
    if (!opened) {
      /* A tile that opens over the home a sheet or a drawer (Kit), not a page, has no swipe: said, not failed. */
      console.log(`  --  ${kind}: its tile opened no page with a ‹ (a sheet or a drawer); not a page, no swipe`)
      await p.home()
      continue
    }
    await p.wait(900)
    const back = await measure(p, `${kind} page`)
    if (back === null) continue
    const y = Math.round(H * 0.55)
    const mid = await p.swipe(8, 268, y, {
      mid: async () => {
        const m = JSON.parse(await p.ev(MID))
        const key = m.under?.includes('ground') ? 'ground' : 'home'
        if (!midShots.has(key)) {
          midShots.add(key)
          await p.shot(`mid-swipe-${kind}`)
        }
        return m
      },
    })
    if (mid.x === null || Math.abs(mid.x - 260) > 3) fail(`${kind}: mid-swipe the page sat at ${mid.x} px, not under the finger (260 px of travel)`)
    else if (mid.under === null) fail(`${kind}: mid-swipe nothing was under the page`)
    else pass(`${kind}: mid-swipe the page (${mid.moved}) sat ${mid.x} px right, over ${mid.under.includes('ground') ? 'the navy ground' : `the home, dimmed (${mid.underOpacity.toFixed(2)})`}`)
    const landed = await p.until(homeUp, 4000)
    const left = JSON.parse(await p.ev(LEFT_OVER))
    if (!landed) fail(`${kind}: swiped from the edge past 35%, the home is not on top`)
    else if (left.under !== 0 || left.moved !== 0) fail(`${kind}: after the swipe ${left.under} underlay(s) and ${left.moved} moved box(es) were left`)
    else pass(`${kind}: the edge swipe landed on the home`)
  }

  /* --------------------------------------------------------- short: snaps back */
  await p.home()
  await p.page.locator(tileTarget('weather')).first().tap({ timeout: 5000 })
  if (!(await p.until(`!(${homeUp}) && !!document.querySelector('.wpage')`, 8000))) fail('short: the Weather page did not open')
  else {
    await p.wait(900)
    await p.swipe(8, 70, Math.round(H * 0.55), { n: 10, stepMs: 60 })
    await p.wait(400)
    const still = await p.ev(`!!document.querySelector('.wpage') && !(${homeUp})`)
    const left = JSON.parse(await p.ev(LEFT_OVER))
    if (!still) fail('short: a slow 62 px swipe from the edge went back; it should snap back')
    else if (left.under !== 0 || left.moved !== 0) fail(`short: snapped back, but ${left.under} underlay(s) and ${left.moved} moved box(es) were left`)
    else pass('short: a slow 62 px swipe snapped back, the page in place')

    /* ------------------------------------------------- not the edge: the hour strip */
    const strip = JSON.parse(await p.ev(`JSON.stringify((() => { const s = document.querySelector('.wpage .hstrip'); if (!s) return null; s.scrollIntoView({ block: 'center' }); const r = s.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left } })())`))
    if (strip === null) fail('not the edge: the Weather page has no hour strip (.hstrip) to drag on')
    else {
      await p.wait(400)
      const y = Math.round((strip.top + strip.bottom) / 2)
      await p.swipe(60, 360, y, { n: 14, stepMs: 25 })
      await p.wait(600)
      const stays = await p.ev(`!!document.querySelector('.wpage') && !(${homeUp})`)
      if (!stays) fail('not the edge: a drag that started 60 px in on the hour strip left the Weather page')
      else pass(`not the edge: a drag from 60 px on the hour strip (y ${y}) stayed on the Weather page`)
    }
  }

  /* --------------------------------------------------------------- Settings */
  await p.home()
  await p.page.locator('.home button[aria-label="Menu"]').tap({ timeout: 5000 })
  await p.wait(600)
  await p.page.locator('.mrow[data-menu="settings"]').tap({ timeout: 5000 }).catch(() => null)
  if (!(await p.until(`!!document.querySelector('.page.setpage')`, 6000))) fail('Settings: Menu › Settings opened no Settings')
  else {
    await p.wait(700)
    await measure(p, 'Settings')
    await p.shot('settings')
    await p.swipe(8, 268, Math.round(H * 0.5))
    if (!(await p.until(homeUp, 4000))) fail('Settings: swiped from the edge, the home is not on top')
    else pass('Settings: the edge swipe landed on the home')
  }
  for (const [name, cls] of [
    ['About', 'aboutpage'],
    ['What leaves my phone', 'privacy'],
  ]) {
    await p.home()
    await p.page.locator('.home button[aria-label="Menu"]').tap({ timeout: 5000 })
    await p.wait(600)
    await p.page.locator('.mrow[data-menu="settings"]').tap({ timeout: 5000 }).catch(() => null)
    if (!(await p.until(`!!document.querySelector('.page.setpage')`, 6000))) {
      fail(`${name}: Menu › Settings opened no Settings`)
      continue
    }
    await p.wait(600)
    await p.page.locator('.page.setpage .set2__row--tap', { hasText: name }).first().tap({ timeout: 5000 }).catch(() => null)
    if (!(await p.until(`!!document.querySelector('.page.${cls}')`, 6000))) {
      fail(`${name}: Settings › ${name} opened no page`)
      continue
    }
    await p.wait(800)
    await measure(p, name)
    await p.swipe(8, 268, Math.round(H * 0.5))
    const back = await p.until(`!document.querySelector('.page.${cls}') && !!document.querySelector('.page.setpage')`, 4000)
    if (!back) fail(`${name}: swiped from the edge, Settings is not on top again`)
    else pass(`${name}: the edge swipe landed on Settings`)
  }

  /* ------------------------------------------------------------------ the map */
  await p.home()
  await p.page.locator('.home button[aria-label="Open the map"]').tap({ timeout: 5000 })
  const mapUp = `!(${homeUp}) && !!document.querySelector('.topbar__back')`
  if (!(await p.until(mapUp, 10_000))) fail('the map: the home’s map button opened no map with a Back')
  else {
    await p.wait(2500)
    await measure(p, 'the map')
    await p.swipe(60, 360, Math.round(H * 0.45), { n: 14, stepMs: 25 })
    await p.wait(800)
    if (!(await p.ev(mapUp))) fail('not the edge: a drag that started 60 px in on the map left the map')
    else pass('not the edge: a drag from 60 px on the map panned it and stayed on the map')
    await p.swipe(8, 268, Math.round(H * 0.45), { mid: async () => (await p.shot('mid-swipe-map'), null) })
    if (!(await p.until(homeUp, 5000))) fail('the map: swiped from the edge, the home is not on top')
    else pass('the map: the edge swipe landed on the home')
  }
  await p.ctx.close()

  /* -------------------------------------------- the ‹: the same size and place */
  /*
   * The map's top bar is the map's own chrome (board MapChrome), not a page's head, but its Back is the pages' ‹
   * (SIMPLE-8, 4.7 follow-up, 10 Dec: it was a 52 px glass button 12 px in): held to the pages' size and left
   * edge; its top is the bar's (centred in the 52 px bar beside the menu), printed, not held.
   */
  const pages = backs.filter((b) => !String(b.cls).includes('topbar__back'))
  const maps = backs.filter((b) => String(b.cls).includes('topbar__back'))
  const ref = pages[0]
  if (ref === undefined) fail('the ‹: no page Back was measured')
  else {
    for (const b of backs) console.log(`  the ‹ on ${b.label}: ${b.cls} at ${b.left.toFixed(1)}, ${b.top.toFixed(1)}, ${b.width.toFixed(1)} × ${b.height.toFixed(1)}`)
    const off = pages.filter((b) => Math.abs(b.left - ref.left) > 1 || Math.abs(b.top - ref.top) > 1 || Math.abs(b.width - ref.width) > 1 || Math.abs(b.height - ref.height) > 1)
    if (off.length > 0) for (const b of off) fail(`the ‹ on ${b.label} is at ${b.left.toFixed(1)}, ${b.top.toFixed(1)} (${b.width.toFixed(1)} × ${b.height.toFixed(1)}), not where ${ref.label}'s is: ${ref.left.toFixed(1)}, ${ref.top.toFixed(1)} (${ref.width.toFixed(1)} × ${ref.height.toFixed(1)})`)
    else pass(`the ‹: the same size and place on all ${pages.length} pages (${ref.left.toFixed(1)}, ${ref.top.toFixed(1)}, ${ref.width.toFixed(1)} × ${ref.height.toFixed(1)})`)
    if (maps.length === 0) fail("the map's Back: not measured")
    for (const b of maps) {
      if (Math.abs(b.width - ref.width) > 1 || Math.abs(b.height - ref.height) > 1 || Math.abs(b.left - ref.left) > 1) fail(`the map's Back is ${b.width.toFixed(1)} × ${b.height.toFixed(1)} at ${b.left.toFixed(1)} px in, not the pages' ‹ (${ref.width.toFixed(1)} × ${ref.height.toFixed(1)} at ${ref.left.toFixed(1)} px in)`)
      else pass(`the map's Back is the pages' ‹: ${b.width.toFixed(1)} × ${b.height.toFixed(1)} at ${b.left.toFixed(1)} px in (top ${b.top.toFixed(1)}, the bar's)`)
    }
    const small = backs.filter((b) => b.width < 44 || b.height < 44)
    for (const b of small) fail(`the ‹ on ${b.label} is ${b.width.toFixed(1)} × ${b.height.toFixed(1)}, under 44 px`)
  }

  /* -------------------------------------------- a Safari tab, and Android: no swipe of ours */
  for (const as of ['tab', 'android']) {
    const q = await phone(as)
    await q.home()
    await q.page.locator(tileTarget('weather')).first().tap({ timeout: 5000 })
    if (!(await q.until(`!(${homeUp}) && !!document.querySelector('.wpage')`, 8000))) {
      fail(`${as}: the Weather page did not open`)
    } else {
      await q.wait(900)
      const mid = await q.swipe(8, 268, Math.round(H * 0.55), { mid: async () => (await q.shot(`${as}-weather-mid-swipe`), JSON.parse(await q.ev(MID))) })
      await q.wait(600)
      const stays = await q.ev(`!!document.querySelector('.wpage') && !(${homeUp})`)
      const word = as === 'tab' ? 'a Safari tab (Safari swipes back itself)' : 'installed Android (the system Back, B2)'
      if (mid.under !== null || mid.x !== null) fail(`${word}: the page moved with the finger (${JSON.stringify(mid)})`)
      else if (!stays) fail(`${word}: the edge swipe left the Weather page`)
      else pass(`${word}: no swipe of ours, the page stayed`)
    }
    await q.ctx.close()
  }
} finally {
  await browser.close()
}

if (steps < 10 && problems === 0) {
  console.log(`\n=== SWIPE BACK AUDIT ABORTED: ${steps} steps passed and none failed; the walk is 10 or more, so it did not look ===`)
  process.exit(2)
}
console.log(`\n=== SWIPE BACK PROBLEMS: ${problems} (${steps} steps passed) ===`)
watchdog.stop()
process.exit(problems === 0 ? 0 : 1)
