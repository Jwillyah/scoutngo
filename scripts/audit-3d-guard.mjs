/*
 * 3D AND FLY FAIL ONCE AND STAY FAILED (Batch SIMPLE-4, Section 0; field
 * 29 Nov, 5:27 PM on Jwilly's iPhone: "Fly didn't load · phone reloaded… out
 * of memory", then "Loading the 3D view…" stuck, then Safari's "A problem
 * repeatedly occurred". The whole app died).
 *
 * Usage:  node scripts/audit-3d-guard.mjs [screenshot-dir]
 * Exits:  0 clean; 1 a problem; 2 could not look.
 *
 * WebKit as an iPhone 13 at 390 x 844, the Virginia Beach pier, Labs on (the
 * gate's tester, scripts/gate/playwright.mjs).
 *
 *   killed in Fly   iOS reloads a tab it killed for memory and fires no
 *                   pagehide, so the "Fly is open" marker survives. Playwright
 *                   cannot kill a WebKit tab for memory, so the reload is ours
 *                   and the marker is put back before the app starts, as iOS
 *                   would have left it. The app comes back on the 2D map with
 *                   "3D needs more memory than this phone allows", nothing
 *                   opens 3D or Fly, and it does not reload again by itself.
 *   reload again    a plain reload: still nothing opens; the 3D button and
 *                   Fly it yourself say so instead of opening.
 *   Try again       the user's tap opens 3D.
 *   lost context    WEBGL_lose_context, what iOS does under memory pressure:
 *                   the view lets go at once with the same card, builds
 *                   nothing on the restore, and the failure is kept.
 *
 * Every step counts the page's loads (an init script, per load): one more
 * than the audit asked for is a reload the app made on its own.
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { webkit, devices } from './gate/playwright.mjs'
import { APP_ORIGIN, goToStage, guardAudit, homeTile, startWatchdog } from './preflight.mjs'
import { shareLink } from '../src/lib/planShare.ts'
import { placeKey } from '../src/core/venueName.ts'
import { CALIBRATION_VENUE } from '../src/lib/venue.ts'
import { FAILED_3D_KEY, MEMORY_TITLE } from '../src/core/threeDGuard.ts'

guardAudit('3d guard')
const watchdog = startWatchdog('3d guard', 420_000)
const OUT = process.argv[2] ?? join(process.env.SCOUTNGO_OUT ?? tmpdir(), '3d-guard')
mkdirSync(OUT, { recursive: true })
let problems = 0
let looked = 0
const fail = (why) => {
  console.log('      PROBLEM: ' + why)
  problems += 1
}
const PIER = { lat: 36.8435575, lon: -75.9713104 }
const AT = '2026-11-01T15:07:00Z'

const browser = await webkit.launch()
try {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('scoutngo.landing.v1', 'true')
      /* The audit's stand-in for iOS killing the tab: the marker it would have left, put back before the app reads it. */
      if (sessionStorage.getItem('audit.kill') !== null) {
        sessionStorage.setItem('scoutngo.screenOpen.v1', sessionStorage.getItem('audit.kill'))
        sessionStorage.removeItem('audit.kill')
      }
      window.__loads = (Number(sessionStorage.getItem('audit.loads') ?? '0') || 0) + 1
      sessionStorage.setItem('audit.loads', String(window.__loads))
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
  const link = await shareLink(`${APP_ORIGIN}/`, { id: 'guard', name: 'Guard', savedAt: '2026-10-31T00:00:00Z', venue, kit: { bodyIds: [], lensIds: [], droneIds: [], styleNotes: '' }, positions: [] })
  const toPlan = async () => {
    await wait(3000)
    await page.getByRole('button', { name: /^open$/i }).click({ timeout: 3000 }).catch(() => {})
    await goToStage(ev, wait, 'plan')
    await wait(1500)
  }
  const STATE = `JSON.stringify({ loads: window.__loads, clay: !!document.querySelector('.clay__canvas'), shown: !!document.querySelector('.clay--shown'), fly: !!document.querySelector('.fly__stick'), card: document.querySelector('.screenfail__title')?.textContent ?? null, clayCard: document.querySelector('[data-clay-memory] .clay__errtitle')?.textContent ?? null, kept: localStorage.getItem(${JSON.stringify(FAILED_3D_KEY)}), builds: window.__clayBuilds ?? 0 })`
  const state = async () => JSON.parse(await ev(STATE))
  const threeDButton = `document.querySelector('button[aria-label="Open the 3D clay model"]')`
  const flyButton = `[...document.querySelectorAll('.tipage__actions button, .pf button, button')].find(b => /^(Test flight|Plan the flight|Fly it yourself)$/.test(b.textContent.trim()))`
  /* Nothing opens 3D or Fly by itself for `ms`, and the page does not reload: checked every second. */
  const staysShut = async (label, ms, loads) => {
    for (let t = 0; t < ms; t += 1000) {
      await wait(1000)
      const s = await state()
      if (s.clay || s.fly) return fail(`${label}: 3D or Fly opened by itself ${t / 1000 + 1} s in (${JSON.stringify(s)})`)
      if (s.loads !== loads) return fail(`${label}: the page reloaded by itself (${s.loads} loads, ${loads} expected)`)
    }
  }

  await page.goto(link)
  await toPlan()

  /* 1. Killed in Fly. */
  await ev(`sessionStorage.setItem('audit.kill', 'Fly')`)
  await page.reload()
  await wait(2500)
  let s = await state()
  console.log(`  after a kill in Fly: ${JSON.stringify(s)}`)
  if (s.loads !== 2) fail(`after the one reload the audit made, ${s.loads} loads`)
  if (s.card !== MEMORY_TITLE) fail(`after a kill in Fly the app did not say "${MEMORY_TITLE}" (${JSON.stringify(s.card)})`)
  else looked += 1
  if (!(await ev(`[...document.querySelectorAll('.screenfail button')].some((b) => b.textContent.trim() === 'Back to 2D')`))) fail('the card after a kill has no Back to 2D')
  if (s.kept === null) fail(`a kill in Fly was not kept on the phone (${FAILED_3D_KEY})`)
  await page.screenshot({ path: join(OUT, 'killed-in-fly.png') })
  await staysShut('after a kill in Fly', 10_000, 2)
  await ev(`[...document.querySelectorAll('.screenfail button')].find((b) => b.textContent.trim() === 'Back to 2D')?.click()`)

  /* 2. A plain reload: the failure is still kept, and every way in says so. */
  await page.reload()
  await toPlan()
  s = await state()
  console.log(`  a plain reload: ${JSON.stringify(s)}`)
  if (s.card !== null) fail(`a plain reload showed a card again (${JSON.stringify(s.card)}): the reload marker was not cleared`)
  if (s.kept === null) fail('a plain reload forgot the failure')
  await staysShut('after a plain reload', 5000, 3)
  if (!(await ev(`!!${threeDButton}`))) fail('no 3D button on the map (Labs on) to check the guard with')
  else {
    await ev(`${threeDButton}.click()`)
    await wait(1200)
    s = await state()
    console.log(`  the 3D button after a failure: ${JSON.stringify(s)}`)
    if (s.clay) fail('after a failure the 3D button opened 3D without Try again')
    if (s.card !== MEMORY_TITLE) fail(`after a failure the 3D button did not say "${MEMORY_TITLE}" (${JSON.stringify(s.card)})`)
    else looked += 1
    await page.screenshot({ path: join(OUT, '3d-button-after.png') })
    await ev(`[...document.querySelectorAll('.screenfail button')].find((b) => b.textContent.trim() === 'Back to 2D')?.click()`)
    await wait(600)
  }
  /* Fly it yourself, from the Drone page. */
  let can = await ev(`!!${flyButton}`)
  if (!can) {
    await homeTile(ev, wait, 'drone')
    await wait(1500)
    await ev(`[...document.querySelectorAll('button[role="tab"]')].find(b => b.textContent.trim() === 'Preflight')?.click()`)
    await wait(600)
    can = await ev(`!!${flyButton}`)
  }
  if (!can) fail('no "Plan the flight" or "Fly it yourself" button to check the guard on Fly with')
  else {
    await ev(`${flyButton}?.click()`)
    await wait(1500)
    s = await state()
    console.log(`  Fly after a failure: ${JSON.stringify(s)}`)
    if (s.fly || s.clay) fail('after a failure Fly opened without Try again')
    if (s.card !== MEMORY_TITLE) fail(`after a failure Fly did not say "${MEMORY_TITLE}" (${JSON.stringify(s.card)})`)
    else looked += 1
    await ev(`[...document.querySelectorAll('.screenfail button')].find((b) => b.textContent.trim() === 'Back to 2D')?.click()`)
    await wait(600)
  }

  /*
   * 3. Try again, the user's tap: 3D opens. A reload back to the plan, not
   * page.goto(link): the link is the app's address with the plan after the
   * #, so going to it from the same page is a same-document navigation that
   * leaves the app on the Drone page, where there is no 3D button (the first
   * dry run, 30 Nov: loads stayed at 3, no card, nothing to tap).
   */
  await page.reload()
  await toPlan()
  s = await state()
  if (s.loads !== 4) fail(`the reload before Try again: ${s.loads} loads, 4 expected`)
  if (!(await ev(`!!${threeDButton}`))) fail('before Try again: no 3D button on the map to tap')
  await ev(`${threeDButton}?.click()`)
  await wait(1200)
  const tryCard = await state()
  const hasTry = await ev(`[...document.querySelectorAll('.screenfail button')].some((b) => b.textContent.trim() === 'Try again')`)
  console.log(`  before Try again: ${JSON.stringify(tryCard)}; Try again on the card ${hasTry}`)
  if (tryCard.card !== MEMORY_TITLE || !hasTry) fail(`the 3D button did not offer Try again (${JSON.stringify(tryCard.card)})`)
  await ev(`[...document.querySelectorAll('.screenfail button')].find((b) => b.textContent.trim() === 'Try again')?.click()`)
  let up = false
  for (let i = 0; i < 40 && !up; i += 1) {
    await wait(1000)
    up = await ev(`!!window.__clay && !!document.querySelector('.clay--shown')`)
  }
  s = await state()
  console.log(`  Try again: up ${up}, ${JSON.stringify(s)}`)
  if (!up) fail('Try again did not open 3D')
  else looked += 1
  if (s.kept !== null) fail('Try again did not clear the kept failure')

  /* 4. A lost context: let go at once, the same card, nothing built on the restore, kept. */
  if (up) {
    const loads = s.loads
    const lostOk = await ev(`(() => { const c = document.querySelector('.clay__canvas canvas'); const gl = c?.getContext('webgl2') ?? c?.getContext('webgl'); const ext = gl?.getExtension('WEBGL_lose_context'); if (!ext) return false; window.__lose = ext; ext.loseContext(); return true })()`)
    if (!lostOk) fail('could not take the WebGL context away (no WEBGL_lose_context)')
    else {
      await wait(1000)
      const before = await state()
      console.log(`  lost: ${JSON.stringify(before)}`)
      if (before.clayCard !== MEMORY_TITLE) fail(`a lost context did not say "${MEMORY_TITLE}" (${JSON.stringify(before.clayCard)})`)
      else looked += 1
      if (before.kept === null) fail('a lost context was not kept on the phone')
      await page.screenshot({ path: join(OUT, 'lost.png') })
      await ev('window.__lose.restoreContext()')
      await wait(6000)
      const after = await state()
      console.log(`  restored, 6 s on: ${JSON.stringify(after)}`)
      if (after.builds !== before.builds) fail(`the scene was built again by itself after the restore (${before.builds} to ${after.builds} builds)`)
      if (after.loads !== loads) fail(`the page reloaded by itself after a lost context (${after.loads} loads)`)
    }
  }
  await ctx.close()
  watchdog.note('done')
} finally {
  await browser.close()
}
watchdog.stop()
if (looked === 0) {
  console.log('=== 3D GUARD AUDIT ABORTED: no step could be looked at ===')
  process.exit(2)
}
console.log(`  screenshots: ${OUT}`)
console.log(`\n=== 3D GUARD PROBLEMS: ${problems} ===`)
process.exit(problems === 0 ? 0 : 1)
