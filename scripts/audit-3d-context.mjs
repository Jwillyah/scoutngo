/*
 * THE 3D VIEW NEVER GOES BLACK (Batch I, Section 4: "didn't work, gave a
 * problem"; "works but flashes black and back").
 *
 * Usage:  node scripts/audit-3d-context.mjs [screenshot-dir]
 * Exits:  0 clean; 1 a problem; 2 could not look.
 *
 * WebKit at 390 x 844, the Virginia Beach pier, the 3D view opened.
 *
 *   lost       the WebGL context is taken away (WEBGL_lose_context, what iOS
 *              does under memory pressure): Batch SIMPLE-4, Section 0, the
 *              view says "3D needs more memory than this phone allows" with
 *              Back to 2D, and is not a black canvas
 *   restored   the context comes back: nothing is built on it by itself (it
 *              was rebuilt, twice at most, until 29 Nov); Back to 2D, then
 *              the 3D button says so again, and only Try again opens it
 *   the pier   Batch I, Section 6: the Virginia Beach Fishing Pier is drawn
 *              as a deck on pilings (OSM's pier, from the map's tiles)
 *   a throw    a frame that throws: the view closes to the map with "3D
 *              view restarted" (Batch Flow); the 3D button builds it again
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { webkit, devices } from './gate/playwright.mjs'
import { APP_ORIGIN, goToStage, guardAudit, startWatchdog } from './preflight.mjs'
import { decodePng } from '../src/lib/png.ts'
import { shareLink } from '../src/lib/planShare.ts'
import { placeKey } from '../src/core/venueName.ts'
import { CALIBRATION_VENUE } from '../src/lib/venue.ts'

guardAudit('3d context')
const watchdog = startWatchdog('3d context', 300_000)
const OUT = process.argv[2] ?? join(process.env.SCOUTNGO_OUT ?? tmpdir(), '3d-context')
mkdirSync(OUT, { recursive: true })
let problems = 0
let looked = 0
const fail = (why) => {
  console.log('      PROBLEM: ' + why)
  problems += 1
}
const PIER = { lat: 36.8435575, lon: -75.9713104 }
const AT = '2026-11-01T15:07:00Z'

/* Mean luminance of the 3D canvas's box on screen, from a screenshot (the canvas does not keep its buffer). */
async function canvasLuma(page) {
  const box = await page.locator('.clay__canvas canvas').first().boundingBox()
  if (box === null) return null
  const png = await page.screenshot({ clip: { x: box.x, y: box.y + box.height * 0.2, width: box.width, height: box.height * 0.5 } })
  const px = await decodePng(new Uint8Array(png))
  let sum = 0
  for (let i = 0; i < px.data.length; i += 4) sum += 0.2126 * px.data[i] + 0.7152 * px.data[i + 1] + 0.0722 * px.data[i + 2]
  return sum / (px.data.length / 4)
}

const browser = await webkit.launch()
try {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('scoutngo.landing.v1', 'true')
    } catch {
      /* about:blank */
    }
  })
  const page = await ctx.newPage()
  await page.clock.install({ time: new Date(AT) })
  await page.clock.resume()
  const wait = (ms) => page.waitForTimeout(ms)
  const ev = (x) => page.evaluate(x)
  const venue = { ...CALIBRATION_VENUE, name: { key: placeKey(String(PIER.lat), String(PIER.lon)), name: 'Virginia Beach Fishing Pier' }, latitude: String(PIER.lat), longitude: String(PIER.lon), date: '2026-11-01', startTime: '09:00', endTime: '12:00' }
  await page.goto(await shareLink(`${APP_ORIGIN}/`, { id: 'ctx', name: 'Context', savedAt: '2026-10-31T00:00:00Z', venue, kit: { bodyIds: [], lensIds: [], droneIds: [], styleNotes: '' }, positions: [] }))
  await wait(3000)
  await page.getByRole('button', { name: /^open$/i }).click({ timeout: 3000 }).catch(() => {})
  await goToStage(ev, wait, 'plan')
  await wait(1500)
  await ev(`document.querySelector('button[aria-label="Open the 3D clay model"]')?.click()`)
  for (let i = 0; i < 40 && !(await ev(`!!window.__clay && !!document.querySelector('.clay--shown')`)); i += 1) await wait(1000)
  if (!(await ev('!!window.__clay'))) {
    console.log('=== 3D CONTEXT AUDIT ABORTED: the 3D view never came up ===')
    process.exit(2)
  }
  looked += 1
  await wait(2000)
  /* Batch I, Section 6: the pier is a deck on pilings, from the map's own tiles. */
  let decks = null
  for (let i = 0; i < 15; i += 1) {
    decks = await ev(`window.__clay.decks()`)
    if (decks.piers > 0) break
    await wait(1000)
  }
  console.log(`  decks at the pier: ${JSON.stringify(decks)}`)
  if (decks === null || decks.piers === 0 || decks.pilings === 0) fail(`no pier deck on pilings at the Virginia Beach pier in 3D (${JSON.stringify(decks)})`)
  const before = await canvasLuma(page)
  console.log(`  up: canvas luminance ${before?.toFixed(1)}`)

  /* Lost. */
  const lostOk = await ev(`(() => { const c = document.querySelector('.clay__canvas canvas'); const gl = c.getContext('webgl2') ?? c.getContext('webgl'); const ext = gl?.getExtension('WEBGL_lose_context'); if (!ext) return false; window.__lose = ext; ext.loseContext(); return true })()`)
  if (!lostOk) {
    console.log('=== 3D CONTEXT AUDIT ABORTED: no WEBGL_lose_context here ===')
    process.exit(2)
  }
  await wait(800)
  const builds0 = await ev('window.__clayBuilds ?? 0')
  const during = await ev(`document.querySelector('[data-clay-memory]')?.textContent ?? document.querySelector('.clay__error')?.textContent ?? null`)
  console.log(`  lost: ${JSON.stringify(during)}`)
  /* Batch SIMPLE-4, Section 0: let go at once, never "Rebuilding". */
  if (during === null || !/3D needs more memory than this phone allows/.test(during)) fail(`the context was lost and the view did not say "3D needs more memory than this phone allows" (${JSON.stringify(during)})`)
  if (!(await ev(`[...document.querySelectorAll('[data-clay-memory] button')].some((b) => b.textContent.trim() === 'Back to 2D')`))) fail('the memory card has no Back to 2D')
  if (!(await ev(`localStorage.getItem('scoutngo.3dFailed.v1') !== null`))) fail('the failure was not kept on the phone (scoutngo.3dFailed.v1)')
  await page.screenshot({ path: join(OUT, 'lost.png') })

  /* Restored: nothing is built on it by itself. */
  await ev(`window.__lose.restoreContext()`)
  await wait(5000)
  const builds1 = await ev('window.__clayBuilds ?? 0')
  console.log(`  restored: scene builds ${builds0} before, ${builds1} after 5 s`)
  if (builds1 !== builds0) fail(`after the context came back the scene was built again by itself (${builds0} to ${builds1} builds)`)

  /* Back to 2D; the 3D button now says so instead of opening, and Try again (a tap) opens it. */
  await ev(`[...document.querySelectorAll('[data-clay-memory] button')].find((b) => b.textContent.trim() === 'Back to 2D')?.click()`)
  await wait(800)
  await ev(`document.querySelector('button[aria-label="Open the 3D clay model"]')?.click()`)
  await wait(800)
  const blocked = await ev(`JSON.stringify({ title: document.querySelector('.screenfail__title')?.textContent ?? null, clay: !!document.querySelector('.clay__canvas') })`)
  console.log(`  the 3D button after: ${blocked}`)
  const b = JSON.parse(blocked)
  if (b.title !== '3D needs more memory than this phone allows') fail(`after the failure the 3D button did not say so (${JSON.stringify(b.title)})`)
  if (b.clay) fail('after the failure the 3D button opened the view without Try again')
  await ev(`[...document.querySelectorAll('.screenfail button')].find((x) => x.textContent.trim() === 'Try again')?.click()`)
  let reopened = false
  for (let i = 0; i < 40 && !reopened; i += 1) {
    await wait(1000)
    reopened = await ev(`!!window.__clay && !!document.querySelector('.clay--shown') && !document.querySelector('.clay__error')`)
  }
  await wait(2500)
  const after = await canvasLuma(page)
  console.log(`  Try again: open ${reopened}, canvas luminance ${after?.toFixed(1)}`)
  if (!reopened) fail('Try again did not open the 3D view')
  if (after === null || after < 12) fail(`after Try again the picture is black (luminance ${after})`)
  await page.screenshot({ path: join(OUT, 'restored.png') })

  /*
   * A FRAME THAT THROWS (Batch Flow, Section 2's rule for every crash, Section
   * 1): the 3D view closes, the map is back under it, and one line says "3D
   * view restarted"; never a blank or black screen. The 3D button builds it
   * again.
   *
   * ONE frame throws, through the scene's own hook (window.__clayThrowNext,
   * as audit-fly.mjs does). This used to replace render() on the renderer,
   * but the app has ONE renderer that every 3D open borrows
   * (src/three/world/sharedRenderer.ts), so the rebuilt view threw on its
   * first frame and closed too. The old "built again" check passed anyway,
   * because window.__clay still pointed at that dead scene. Since Batch
   * SIMPLE-4, Section 0, a closed scene's handle is let go, which exposed it.
   */
  await ev(`(() => { const s = window.__clay; window.__clayBefore = s; window.__clayThrowNext = true; s.setTime(new Date('${AT}')) })()`)
  await wait(1500)
  const err = await ev(`JSON.stringify({ toast: document.querySelector('.toast')?.textContent ?? document.querySelector('.screenfail__title')?.textContent ?? null, clay: !!document.querySelector('.clay__canvas'), map: !!document.querySelector('.maplibregl-canvas'), words: document.body.innerText.trim().length })`)
  console.log(`  a throw: ${err}`)
  const e = JSON.parse(err)
  /* Batch CORE, Section 2.3: the card says which screen did not load (src/components/ScreenBoundary.tsx). */
  if (e.toast === null || !/3D view restarted|3D didn't load/.test(e.toast)) fail(`a frame threw and nothing said so (${JSON.stringify(e.toast)})`)
  if (e.clay) fail('a frame threw and the broken 3D view is still up')
  if (!e.map || e.words < 20) fail('a frame threw and the screen behind it is blank')
  await page.screenshot({ path: join(OUT, 'error.png') })
  await ev(`document.querySelector('button[aria-label="Open the 3D clay model"]')?.click()`)
  let again = false
  for (let i = 0; i < 30 && !again; i += 1) {
    await wait(1000)
    /* The new view must be up and shown, not merely a handle (failure-modes C). */
    again = await ev(`!!window.__clay && window.__clay !== window.__clayBefore && !!document.querySelector('.clay--shown') && !document.querySelector('.clay__error')`)
  }
  console.log(`  built again: ${again}`)
  if (!again) fail('the 3D button did not build the view again after the crash')
  await ctx.close()
  watchdog.note('done')
} finally {
  await browser.close()
}
watchdog.stop()
if (looked === 0) {
  console.log('=== 3D CONTEXT AUDIT ABORTED: nothing was looked at ===')
  process.exit(2)
}
console.log(`  screenshots: ${OUT}`)
console.log(`\n=== 3D CONTEXT PROBLEMS: ${problems} ===`)
process.exit(problems === 0 ? 0 : 1)
