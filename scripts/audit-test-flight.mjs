/*
 * TEST FLIGHT, OPENED AGAIN AND AGAIN FROM DRONE › PREFLIGHT (SIMPLE-5
 * addendum 3, D2: "20 alternating opens of Preflight → Test flight → back on
 * each platform. Zero reloads.").
 *
 * Usage:  node scripts/audit-test-flight.mjs [screenshot-dir]
 *         SCOUTNGO_TEST_FLIGHT_ROUNDS=n for fewer rounds while trying it out
 * Exits:  0 clean; 1 a problem; 2 could not look.
 *
 * Two platforms, each in its own browser, at the Virginia Beach pier:
 *   android  Chromium as a Pixel 7 (Labs is on by default off an iPhone)
 *   iphone   WebKit as an iPhone 13 (the gate's browsers have Labs on);
 *            SIMPLE-8, 1.6: not opted back in to Test flight, so every round
 *            must be "Test flight needs more memory than this phone allows",
 *            decided before trying (never "Fly didn't load"), and logged
 * Each round: the home's Drone tile, the Preflight tab, "Test flight" (the
 * button must be there and say so), then whatever the guards decide: the fly
 * screen, or "3D needs more memory than this phone allows" with Back to 2D
 * (src/core/threeDGuard.ts), or the Labs line. Never a reload: the page
 * counts its own loads (sessionStorage), and every round must still be on
 * load 1. Then back: Land (when flying) and Back to the 2D map.
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { chromium, webkit, devices } from './gate/playwright.mjs'
import { APP_ORIGIN, findChrome, goToStage, guardAudit, homeTile, startWatchdog } from './preflight.mjs'
import { shareLink } from '../src/lib/planShare.ts'
import { placeKey } from '../src/core/venueName.ts'
import { CALIBRATION_VENUE } from '../src/lib/venue.ts'
import { FLY_MEMORY_TITLE } from '../src/core/threeDGuard.ts'

const ROUNDS = Number(process.env.SCOUTNGO_TEST_FLIGHT_ROUNDS ?? '') || 20
guardAudit('test flight')
const watchdog = startWatchdog('test flight', 1_500_000)
const OUT = process.argv[2] ?? join(process.env.SCOUTNGO_OUT ?? tmpdir(), 'test-flight')
mkdirSync(OUT, { recursive: true })
let problems = 0
let looked = 0
const fail = (why) => {
  console.log('      PROBLEM: ' + why)
  problems += 1
}
const PIER = { lat: 36.8435575, lon: -75.9713104 }
const AT = '2026-11-01T15:07:00Z'
const venue = { ...CALIBRATION_VENUE, name: { key: placeKey(String(PIER.lat), String(PIER.lon)), name: 'Virginia Beach Fishing Pier' }, latitude: String(PIER.lat), longitude: String(PIER.lon), date: '2026-11-01', startTime: '09:00', endTime: '12:00' }
const url = await shareLink(`${APP_ORIGIN}/`, { id: 'testflight', name: 'Test flight', savedAt: '2026-10-31T00:00:00Z', venue, kit: { bodyIds: [], lensIds: [], droneIds: [], styleNotes: '' }, positions: [] })

const DOOR = `document.querySelector('.drpage [data-test-flight]')`
/* What the guards said, if anything: the memory card, the Labs line, a crash card. */
const SAID = `(document.body.innerText.match(/needs more memory than this phone allows|off on this phone while they are tested|didn['’]t load|restarted|repeatedly/) ?? [null])[0]`

const PLATFORMS = [
  ['android', chromium, { ...devices['Pixel 7'], viewport: { width: 412, height: 915 } }],
  ['iphone', webkit, { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }],
]

for (const [label, type, device] of PLATFORMS) {
  console.log(`\n### ${label}: ${ROUNDS} rounds of Preflight → Test flight → back`)
  const browser = await type.launch(type === chromium ? { executablePath: findChrome() } : {})
  const tally = { flew: 0, memory: 0, labs: 0 }
  let iphoneTitle = null
  try {
    const ctx = await browser.newContext({ ...device, serviceWorkers: 'block' })
    await ctx.addInitScript((iphone) => {
      try {
        localStorage.setItem('scoutngo.landing.v1', 'true')
        /* SIMPLE-8, 1.6: the iPhone as shipped, not the gate's opted-in tester (scripts/gate/playwright.mjs). */
        if (iphone) localStorage.setItem('scoutngo.flyOnIphone.v1', 'off')
      } catch {
        /* about:blank */
      }
      /* A page load sets this once; a reload would set it again. */
      window.__loads = (Number(sessionStorage.getItem('audit.loads') ?? '0') || 0) + 1
      sessionStorage.setItem('audit.loads', String(window.__loads))
    }, label === 'iphone')
    const page = await ctx.newPage()
    await page.clock.install({ time: new Date(AT) })
    await page.clock.resume()
    const wait = (ms) => page.waitForTimeout(ms)
    const ev = (x) => page.evaluate(x)
    await page.goto(url)
    await wait(3000)
    await page.getByRole('button', { name: /^open$/i }).click({ timeout: 3000 }).catch(() => {})
    await goToStage(ev, wait, 'plan')
    await wait(1500)
    for (let n = 1; n <= ROUNDS; n += 1) {
      await homeTile(ev, wait, 'drone')
      let door = null
      for (let i = 0; i < 30 && door === null; i += 1) {
        await ev(`[...document.querySelectorAll('.drpage button[role="tab"]')].find((b) => b.textContent.trim() === 'Preflight')?.click()`)
        await wait(300)
        door = await ev(`${DOOR}?.textContent.trim() ?? null`)
      }
      if (door === null) {
        fail(`${label} ${n}: no "Test flight" on Drone › Preflight`)
        break
      }
      if (door !== 'Test flight') fail(`${label} ${n}: the button reads ${JSON.stringify(door)}, not "Test flight"`)
      if (n === 1) await page.screenshot({ path: join(OUT, `preflight-${label}.png`) })
      await ev(`${DOOR}?.click()`)
      let outcome = null
      for (let i = 0; i < 90 && outcome === null; i += 1) {
        await wait(1000)
        outcome = JSON.parse(await ev(`JSON.stringify(document.querySelector('.fly__stick') ? 'flew' : ${SAID})`))
      }
      if (outcome !== null && /memory/.test(outcome)) iphoneTitle = await ev(`document.querySelector('.screenfail__title')?.textContent ?? null`)
      const loads = await ev('window.__loads')
      console.log(`  ${label} ${n}: ${outcome ?? 'nothing in 90 s'} · load ${loads}`)
      if (loads !== 1) fail(`${label} ${n}: the page reloaded (${loads} loads)`)
      if (outcome === null) {
        fail(`${label} ${n}: neither the fly screen nor a guard's words in 90 s`)
        await page.screenshot({ path: join(OUT, `stuck-${label}-${n}.png`) })
        break
      }
      looked += 1
      if (outcome === 'flew') tally.flew += 1
      else if (/memory/.test(outcome)) tally.memory += 1
      else if (/tested/.test(outcome)) tally.labs += 1
      else {
        fail(`${label} ${n}: the screen says "${outcome}"`)
        await page.screenshot({ path: join(OUT, `crash-${label}-${n}.png`) })
      }
      if (n === 1 || n === ROUNDS) await page.screenshot({ path: join(OUT, `test-flight-${label}-${n}.png`) })
      /* Back: Land when flying, then Back to the 2D map (or the memory card's Back to 2D). */
      if (outcome === 'flew') {
        await ev(`document.querySelector('button[aria-label="Land and keep this flight"]')?.click()`)
        await wait(400)
        await ev(`[...document.querySelectorAll('.fly__confirm button')].find(b => b.textContent.trim() === 'Land')?.click()`)
        let landed = false
        for (let i = 0; i < 12 && !landed; i += 1) {
          await wait(500)
          landed = await ev(`!document.querySelector('.fly__stick')`)
        }
        if (!landed) fail(`${label} ${n}: Land did not close the fly screen`)
      }
      await ev(`(document.querySelector('button[aria-label="Back to the 2D map"]') ?? [...document.querySelectorAll('button')].find((b) => /^Back to 2D$/.test(b.textContent.trim())))?.click()`)
      await wait(1200)
      watchdog.note(`${label} ${n}`)
    }
    const loads = await ev('window.__loads')
    if (loads !== 1) fail(`${label}: ${loads} page loads over the rounds, not 1`)
    console.log(`  ${label}: ${JSON.stringify(tally)} over ${ROUNDS} rounds, ${loads} page load(s)`)
    /* Off an iPhone Fly is on: every round must fly. On the iPhone the guard may decide, but it must decide in words, never by a reload. */
    if (label === 'android' && tally.flew !== ROUNDS) fail(`android: flew ${tally.flew} of ${ROUNDS} rounds`)
    /* SIMPLE-8, 1.6: on the iPhone the guard decides before trying, every round: its words, and the decision in Settings › Debug › Last errors. */
    if (label === 'iphone') {
      if (tally.memory !== ROUNDS) fail(`iphone: the memory words ${tally.memory} of ${ROUNDS} rounds (flew ${tally.flew})`)
      if (iphoneTitle !== FLY_MEMORY_TITLE) fail(`iphone: the card's title is ${JSON.stringify(iphoneTitle)}, not "${FLY_MEMORY_TITLE}"`)
      const logged = await ev(`(JSON.parse(localStorage.getItem('scoutngo.errors.v1') ?? '[]')).filter((e) => e.where === 'Fly' && /not started on this iPhone/.test(e.message)).length`)
      if (logged === 0) fail('iphone: the decision is not in Settings › Debug › Last errors')
    }
    await ctx.close()
  } finally {
    await browser.close()
  }
}
watchdog.stop()
if (looked === 0) {
  console.log('=== TEST FLIGHT AUDIT ABORTED: nothing was looked at ===')
  process.exit(2)
}
console.log(`  screenshots: ${OUT}`)
console.log(`\n=== TEST FLIGHT PROBLEMS: ${problems} ===`)
process.exit(problems === 0 ? 0 : 1)
