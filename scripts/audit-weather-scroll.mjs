/*
 * THE WEATHER PAGES SCROLL CLEAR (SIMPLE-8d-2c, 5.1 + 5.2; phone check 22 Dec
 * 10:10 AM).
 *
 * Usage:  node scripts/audit-weather-scroll.mjs [screenshot-dir]
 *
 * On the phone the "Just weather" Home's 7-day list slid under the dock's Map
 * button: scrolled to its end, the last row was cut off. Here, at 375 x 667
 * and 390 x 844, a Safari tab and the home-screen app, on both pages (the
 * Just weather Home, and the Weather page opened from a Surf home's Weather
 * tile), the scroller is scrolled to its end and:
 *   - the 7-day card's last row ends above the dock's Map button (the Home)
 *     or the page's foot (the Weather page), and so does the scroll's last
 *     line ("No ads. No account.");
 *   - the 7 days opened from the card: their last row the same;
 *   - 5.1: one header. The Home's temperature sits on the page's own drawn
 *     sky, not on a box: no element between the temperature and the sky
 *     paints a background (the 22 Dec dark square).
 */
import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { devices, webkit } from './gate/playwright.mjs'
import { ensureApp, guardAudit, startWatchdog, APP_ORIGIN } from './preflight.mjs'

guardAudit('weather-scroll')
const watchdog = startWatchdog('weather-scroll', 600_000)
const OUT = process.argv[2] ?? join(process.env.SCOUTNGO_OUT ?? tmpdir(), 'weather-scroll')
mkdirSync(OUT, { recursive: true })
await ensureApp()

const SPOT = { at: { lat: 36.8435575, lon: -75.9713104 }, name: { key: 'x', name: 'Virginia Beach Fishing Pier' }, shootKind: 'sunset', platform: 'both', reachMeters: 2000 }
/* The fixtures' own morning (scripts/gate/fixtures.mjs FIXTURE_NOW), so the forecast holds all 7 days. */
const CLOCK = '2026-10-30T15:30:00Z'
const LOOKS = [
  ['tab 375x667', { width: 375, height: 667 }, { top: 0, bottom: 0 }],
  ['standalone 375x667', { width: 375, height: 667 }, { top: 20, bottom: 0 }],
  ['tab 390x844', { width: 390, height: 844 }, { top: 0, bottom: 0 }],
  ['standalone 390x844', { width: 390, height: 844 }, { top: 47, bottom: 34 }],
]

let problems = 0
let looked = 0
let rowsRead = 0
const fail = (why) => {
  console.log('      PROBLEM: ' + why)
  problems += 1
}
const file = (s) => join(OUT, `${s.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`)

/*
 * Scroll `scroller` to its end and read where the last row and the last line
 * end against what is fixed at the foot (`foot`: the dock's Map button, or the
 * page's foot). Text, so page.evaluate runs it as is.
 */
const READ = (scroller, rows, foot) => `(async () => {
  const s = document.querySelector(${JSON.stringify(scroller)})
  if (!s) return { missing: 'scroller' }
  s.scrollTop = s.scrollHeight
  await new Promise((r) => setTimeout(r, 400))
  s.scrollTop = s.scrollHeight
  await new Promise((r) => setTimeout(r, 200))
  const all = [...s.querySelectorAll(${JSON.stringify(rows)})].filter((e) => e.getBoundingClientRect().height > 0)
  const row = all.at(-1) ?? null
  const f = document.querySelector(${JSON.stringify(foot)})
  const lastLine = [...s.querySelectorAll('*')].filter((e) => e.children.length === 0 && (e.textContent ?? '').trim() !== '' && e.getBoundingClientRect().height > 0).at(-1) ?? null
  const box = (e) => (e === null ? null : (({ top, bottom }) => ({ top: Math.round(top), bottom: Math.round(bottom) }))(e.getBoundingClientRect()))
  return { box: box(s), rows: all.length, row: box(row), rowText: row?.textContent?.trim().slice(0, 40) ?? null, foot: box(f), last: box(lastLine), lastText: lastLine?.textContent?.trim().slice(0, 40) ?? null, scrolls: s.scrollHeight > s.clientHeight + 1, top: Math.round(s.scrollTop), max: s.scrollHeight - s.clientHeight }
})()`

/* 5.1: from the temperature up to the page, every box that paints a ground under it (a background, a gradient, a backdrop filter). */
const BOXES = (temp, stop) => `(() => {
  const t = document.querySelector(${JSON.stringify(temp)})
  if (!t) return null
  const out = []
  for (let e = t; e !== null && !e.matches(${JSON.stringify(stop)}); e = e.parentElement) {
    const c = getComputedStyle(e)
    const bg = c.backgroundColor
    const painted = (bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') || c.backgroundImage !== 'none' || (c.backdropFilter ?? 'none') !== 'none' || (c.webkitBackdropFilter ?? 'none') !== 'none'
    if (painted) { const r = e.getBoundingClientRect(); out.push((e.getAttribute('class') ?? e.tagName).split(' ')[0] + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' ' + bg) }
  }
  return out
})()`

const check = (name, r, footWord) => {
  console.log(`    ${name}: ${JSON.stringify(r)}`)
  if (r.missing) return fail(`${name}: no ${r.missing}`)
  if (r.row === null || r.foot === null) return fail(`${name}: no last row or no ${footWord} to measure (${r.rows} rows)`)
  rowsRead += 1
  if (r.box !== undefined && r.box.bottom > r.foot.top + 1 && footWord === 'Map button') fail(`${name}: the scroller runs to ${r.box.bottom}, under the ${footWord} (top ${r.foot.top}): its rows slide under it`)
  if (r.row.bottom > r.foot.top) fail(`${name}: the last row ("${r.rowText}") ends at ${r.row.bottom}, under the ${footWord} (top ${r.foot.top}) after scrolling to the end`)
  if (r.last !== null && r.last.bottom > r.foot.top) fail(`${name}: the last line ("${r.lastText}") ends at ${r.last.bottom}, under the ${footWord} (top ${r.foot.top})`)
}

const browser = await webkit.launch()
try {
  for (const [label, viewport, insets] of LOOKS) {
    for (const which of ['home', 'page']) {
      const name = `${label}, ${which === 'home' ? 'Just weather Home' : 'Weather page'}`
      console.log(`\n  ${name}`)
      const ctx = await browser.newContext({ ...devices['iPhone 13'], viewport, serviceWorkers: 'block' })
      await ctx.addInitScript(([spot, top, bottom, persona]) => {
        Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })
        try {
          localStorage.setItem('scoutngo.landing.v1', 'true')
          localStorage.setItem('scoutngo.nearMe.v1', 'off')
          localStorage.setItem('scoutngo.persona.v1', persona)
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
      }, [SPOT, insets.top, insets.bottom, which === 'home' ? 'weather' : 'surf'])
      const page = await ctx.newPage()
      await page.clock.install({ time: new Date(CLOCK) })
      await page.clock.resume()
      await page.goto(`${APP_ORIGIN}/`)
      const ev = (x) => page.evaluate(x)
      const wait = (ms) => page.waitForTimeout(ms)
      const until = async (x, ms = 20_000) => {
        for (const t0 = Date.now(); Date.now() - t0 < ms; ) {
          if ((await ev(x)) === true) return true
          await wait(250)
        }
        return false
      }
      const scroller = which === 'home' ? '.home [data-home-weather]' : '.ppage.wglass .ppage__body'
      const foot = which === 'home' ? '.home .hdock__map' : '.ppage.wglass .ppage__foot'
      const footWord = which === 'home' ? 'Map button' : 'page foot'
      if (which === 'page') {
        if (!(await until(`document.querySelector('.home [data-tile="weather"]') !== null`))) {
          fail(`${name}: no Weather tile on the Surf home`)
          await ctx.close()
          continue
        }
        await wait(1200)
        /* The tile itself, not an hour on it (an hour opens the page at that hour). */
        await ev(`document.querySelector('.home [data-tile="weather"]').click()`)
      }
      const ready = await until(`(() => { const s = document.querySelector(${JSON.stringify(scroller)}); return !!s && s.querySelectorAll('.wglass__week .wglass__day').length > 0 && (s.querySelector('.wglass__temp')?.textContent ?? '…') !== '…' })()`, 30_000)
      watchdog.note(name)
      if (!ready) {
        fail(`${name}: no Weather ${which} with its 7 days`)
        await page.screenshot({ path: file(`${name}-missing`) })
        await ctx.close()
        continue
      }
      looked += 1
      await wait(2500)
      await page.screenshot({ path: file(`${name}-top`) })
      /* 5.1: the Home's temperature on the sky, no box; and the two pages say where and when in the same header. */
      const boxes = await ev(BOXES(`${scroller} .wglass__temp`, which === 'home' ? '.home' : '.ppage'))
      const head = await ev(`(() => { const t = document.querySelector('.ppage.wglass .ppage__title, .home .homep__spotname'); return t?.textContent ?? null })()`)
      console.log(`    header: ${JSON.stringify(head)} · boxes under the temperature: ${JSON.stringify(boxes)}`)
      if (boxes !== null && boxes.length > 0) fail(`${name}: the temperature sits on a box: ${boxes.join(' | ')}`)
      /*
       * 5.1: the sky is full-bleed behind the whole page and under the header. Before, the Home's sky was
       * drawn inside the scrolling body: in WebKit painted over the header (the title was not on screen),
       * and on the phone a dark box behind the temperature.
       */
      const sky = await ev(`(() => {
        const c = document.querySelector(${JSON.stringify(which === 'home' ? '.home canvas.skyglass' : '.ppage.wglass canvas.skyglass')})
        const words = document.querySelector(${JSON.stringify(which === 'home' ? '.home [data-shared-head] .ppage__title' : '.ppage.wglass .ppage__title')})
        if (!c) return null
        const r = c.getBoundingClientRect()
        const w = words?.getBoundingClientRect() ?? null
        const hit = w === null ? null : document.elementFromPoint(w.left + w.width / 2, w.top + w.height / 2)
        return { parent: (c.parentElement?.getAttribute('class') ?? '').split(' ')[0], rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], title: words?.textContent ?? null, titleOnTop: hit !== null && words !== null && (words.closest('.ppage__titles')?.contains(hit) ?? false), hit: hit === null ? null : (hit.getAttribute('class') ?? hit.tagName).split(' ')[0] }
      })()`)
      console.log(`    sky: ${JSON.stringify(sky)}`)
      if (sky === null) fail(`${name}: no drawn sky`)
      else {
        if (sky.rect[0] !== 0 || sky.rect[1] !== 0 || sky.rect[2] !== viewport.width || sky.rect[3] !== viewport.height) fail(`${name}: the sky is a ${sky.rect[2]} x ${sky.rect[3]} box at ${sky.rect[0]},${sky.rect[1]}, not full-bleed`)
        if (sky.title !== 'Weather') fail(`${name}: the header says ${JSON.stringify(sky.title)}, not the Weather page's "Weather"`)
        /* On the header (the spot button's 44 px reaches up over the title, on purpose: PageShell), not under the sky or the body. */
        if (!sky.titleOnTop) fail(`${name}: the header's title is under ${sky.hit} (not on screen)`)
      }
      check(`${name}, scrolled to the end`, await ev(READ(scroller, '.wglass__week .wglass__day', foot)), footWord)
      await page.screenshot({ path: file(`${name}-end`) })
      /* The 7 days, opened from the card. */
      await ev(`document.querySelector(${JSON.stringify(scroller)} + ' [data-week]')?.click()`)
      const days = await until(`document.querySelectorAll('.wxl__daylist .wxl__dayrow').length > 0`, 8000)
      if (!days) fail(`${name}: the 7-day card opened no list`)
      else {
        await wait(600)
        const r = await ev(READ(which === 'home' ? '.ppage.wglass-days .ppage__body' : '.ppage.wglass .ppage__body', '.wxl__daylist .wxl__dayrow', which === 'home' ? '.home .hdock__map' : '.ppage.wglass .ppage__foot'))
        /* The 7 days over the Home is a page of its own: its foot is the screen's, unless the dock shows through. */
        const dockOver = which === 'home' ? await ev(`(() => { const d = document.querySelector('.home .hdock__map'); if (!d) return false; const r = d.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return top !== null && d.contains(top) })()`) : true
        if (which === 'home' && !dockOver) {
          r.foot = { top: viewport.height - insets.bottom, bottom: viewport.height }
          check(`${name}, 7 days to the end`, r, 'screen\'s safe foot')
        } else check(`${name}, 7 days to the end`, r, footWord)
        await page.screenshot({ path: file(`${name}-days-end`) })
      }
      await ctx.close()
    }
  }
} finally {
  await browser.close()
}

if (looked === 0 || rowsRead === 0) {
  console.log(`\n=== WEATHER SCROLL AUDIT ABORTED: ${looked} looks, ${rowsRead} last rows read ===`)
  process.exit(2)
}
console.log(`\n=== WEATHER SCROLL PROBLEMS: ${problems} (${looked} looks, ${rowsRead} last rows read) · screenshots: ${OUT} ===`)
watchdog.stop()
process.exit(problems === 0 ? 0 : 1)
