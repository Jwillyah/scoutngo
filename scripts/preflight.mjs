/*
 * CAN I EVEN LOOK? ASKED BEFORE EVERY BROWSER AUDIT.
 *
 * WHY THIS EXISTS. The reachability audit refused a commit and printed nothing
 * at all: no problem count, no reason, one red line. The code was fine. What
 * had happened was that the thing it needed was not there, so it threw on a
 * property of undefined and died, and a gate that cannot tell "the code is
 * broken" from "I could not look" is worse than no gate, because the only way
 * to make it pass is to run it again until it does.
 *
 * That is the same bug four times this week in different clothes:
 *
 *   the fixed-position exemption that excused the drawer it was meant to catch
 *   the count subtraction that said how many lenses were lost, never which
 *   a surface audit that could not see a two-surface bug
 *   a selector that matched the sheet, so two sheet views read as one
 *
 * Every one of them answered confidently about something it had not actually
 * examined. So:
 *
 *   1. NOTHING HERE SILENTLY DEPENDS ON A PROCESS SOMEBODY ELSE STARTED. An
 *      audit that needs the app will use one that is already running and will
 *      START ITS OWN if there is not one, and stop it again on the way out. It
 *      cannot be defeated by a pkill in another terminal.
 *
 *   2. EVERY FAILURE EXITS NON-ZERO WITH A SENTENCE. Could not reach the app,
 *      something else is on the port, the browser would not launch, no page
 *      target appeared. The reason is printed where the problem count would
 *      have been, so a red line always says which kind of red it is.
 */
import { spawn } from 'node:child_process'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

/*
 * THE GATE SETS THESE. Run by hand, an audit uses the dev server on :5173 and
 * Chrome on :9222 as it always did; inside the gate it is pointed at the one
 * built server (scripts/gate/server.mjs) and every browser goes out through
 * its fixture proxy, so no audit can reach a live host.
 */
export const APP_ORIGIN = process.env.SCOUTNGO_APP ?? 'http://127.0.0.1:5173'
export const CDP_ORIGIN = process.env.SCOUTNGO_CDP ?? 'http://127.0.0.1:9222'
/** The fixture proxy, e.g. http://127.0.0.1:5181, or null to use the real network. */
export const FIXTURE_PROXY = process.env.SCOUTNGO_PROXY ?? null

/**
 * Chrome's flags for an audit browser. Behind the fixture proxy, HTTPS is
 * answered with the gate's own throwaway certificate, so certificate errors
 * are ignored, and only there. Loopback never goes through a proxy in Chrome.
 */
export function chromeArgs(port = Number(new URL(CDP_ORIGIN).port), dataDir = `${process.env.TMPDIR ?? '/tmp'}/scoutngo-audit-chrome`) {
  const proxy = FIXTURE_PROXY === null ? [] : [`--proxy-server=${FIXTURE_PROXY}`, '--ignore-certificate-errors']
  return [
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${dataDir}`,
    '--headless=new',
    '--no-first-run',
    '--hide-scrollbars',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    /* Every tab drawn at full rate: audits run side by side in one browser. */
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    /*
     * Chrome's own calls home (updates, accounts, autofill, safe browsing):
     * not the app's, and the network guard counted them (1 Nov). Off.
     */
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    '--disable-default-apps',
    '--no-default-browser-check',
    '--disable-client-side-phishing-detection',
    '--disable-features=AutofillServerCommunication,OptimizationHints,MediaRouter,Translate',
    ...proxy,
    'about:blank',
  ]
}

/** The app's own root element, so "something answers on 5173" is not enough. */
const APP_MARKER = 'id="root"'

/**
 * A failure to LOOK, as opposed to something found by looking.
 *
 * A separate type because the two deserve different exit lines: one means fix
 * the code, the other means fix the harness, and conflating them is what sent
 * a clean commit back with no explanation.
 */
export class PreflightError extends Error {
  constructor(message) {
    super(message)
    this.name = 'PreflightError'
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function get(url, ms = 4000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ms)
  try {
    const response = await fetch(url, { signal: controller.signal })
    return { ok: response.ok, status: response.status, body: await response.text() }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** Serving the app shell, not merely listening. */
async function appIsServing() {
  const response = await get(`${APP_ORIGIN}/`, 6000)
  if (response === null) return { up: false, reason: 'nothing answered' }
  if (!response.ok) return { up: false, reason: `answered HTTP ${response.status}` }
  if (!response.body.includes(APP_MARKER)) {
    /*
     * SOMETHING IS ON THE PORT AND IT IS NOT US. Worth its own sentence: a
     * stale dev server for another project will answer 200 all day and every
     * selector in every audit will come back empty, which reads exactly like
     * a broken app.
     */
    return { up: false, reason: `something else is serving ${APP_ORIGIN} (no ${APP_MARKER})` }
  }
  return { up: true }
}

async function browserIsUp() {
  const version = await get(`${CDP_ORIGIN}/json/version`, 3000)
  if (version === null) return { up: false, reason: 'nothing answered' }
  if (!version.ok) return { up: false, reason: `answered HTTP ${version.status}` }
  const list = await get(`${CDP_ORIGIN}/json/list`, 3000)
  if (list === null || !list.ok) return { up: false, reason: 'the target list did not answer' }
  try {
    const targets = JSON.parse(list.body)
    if (!targets.some((t) => t.type === 'page')) {
      /* connect() takes the first page target. Without one it threw. */
      return { up: false, reason: 'the browser is running but has no page target' }
    }
  } catch {
    return { up: false, reason: 'the target list was not JSON' }
  }
  return { up: true }
}

export const CHROME_CANDIDATES = [
  `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
]

export function findChrome() {
  for (const path of CHROME_CANDIDATES) if (existsSync(path)) return path
  return null
}

/*
 * IS THE APP ON THE PORT THE APP IN THE EDITOR?
 *
 * WHAT HAPPENED, AND IT WASTED A WHOLE DIAGNOSIS. The commit hook builds, then
 * serves, then runs four audits against the port. A refused commit left that
 * server up. The projection audit was then run by hand against it, a fix was
 * written, it was run again, and it reported the SAME numbers to three decimal
 * places -- because the port was serving dist/assets/index-CKnsJGVQ.js, a
 * bundle built before the fix existed. The fix was never measured. Worse, a
 * stash was taken to compare two commits and BOTH runs measured the same stale
 * bundle, so the identical numbers were read as evidence that the older commit
 * was already broken. That conclusion was manufactured entirely by this bug.
 *
 * This is the same shape as every other blind check here: a run that cannot
 * tell "the code is broken" from "I could not look" at the code. It is worse
 * than the usual case, because it does not merely fail to look -- it looks at
 * something else and reports with full confidence.
 *
 * SO THE SOURCE IS COMPARED TO THE BUNDLE, by modification time, and an audit
 * refuses to measure a bundle older than the code it is supposed to be
 * measuring. An app served from live source has nothing to go stale and passes
 * straight through.
 */
const FRESHNESS_WATCHED = ['src', 'index.html', 'vite.config.ts', 'api', 'netlify']

/** The newest modification time under a path, and which file carried it. */
function newestMtime(path, best = { ms: 0, path: null }) {
  if (!existsSync(path)) return best
  const stat = statSync(path)
  if (stat.isDirectory()) {
    for (const entry of readdirSync(path)) {
      if (entry === 'node_modules' || entry.startsWith('.')) continue
      best = newestMtime(join(path, entry), best)
    }
    return best
  }
  return stat.mtimeMs > best.ms ? { ms: stat.mtimeMs, path } : best
}

/** The bundle the served index.html points at, or null when served from source. */
async function servedBundle() {
  try {
    const res = await fetch(APP_ORIGIN, { signal: AbortSignal.timeout(4000) })
    const html = await res.text()
    return /src="(\/assets\/[^"]+\.js)"/.exec(html)?.[1] ?? null
  } catch {
    return null
  }
}

/**
 * Whether what is on the port was built from what is on disk.
 *
 * Returns a reason rather than throwing, so the caller decides whether a stale
 * bundle aborts the audit or is rebuilt.
 */
export async function servedAppFreshness() {
  const asset = await servedBundle()
  if (asset === null) return { fresh: true, why: 'served from source, nothing to go stale' }

  const file = join(process.cwd(), 'dist', asset.replace(/^\//, ''))
  if (!existsSync(file)) {
    return { fresh: false, why: `the served bundle ${asset} is not in dist/, so it cannot be dated` }
  }

  const built = statSync(file).mtimeMs
  const newest = FRESHNESS_WATCHED.reduce((best, p) => newestMtime(p, best), { ms: 0, path: null })
  if (newest.path !== null && newest.ms > built) {
    const seconds = Math.round((newest.ms - built) / 1000)
    return {
      fresh: false,
      why:
        `${newest.path} was changed ${seconds}s after ${asset} was built, so the port is ` +
        `serving older code than the editor has. Run npm run build.`,
    }
  }
  return { fresh: true, why: `${asset} is newer than every watched source file` }
}

/**
 * Make sure the app is there, starting one if it is not.
 *
 * Returns what to do about it afterwards. An audit that started the app stops
 * it; an audit that found one leaves it alone, because the hook starts one for
 * the whole run and four audits tearing it down in turn would be four cold
 * starts.
 */
export async function ensureApp({ start = true } = {}) {
  const first = await appIsServing()
  if (first.up) {
    /*
     * Reusing a server is where staleness lives: the hook builds once and
     * leaves the server up, so a hand run after an edit measures the build.
     */
    const fresh = await servedAppFreshness()
    if (!fresh.fresh) throw new PreflightError(fresh.why)
    process.stderr.write(`  ${fresh.why}\n`)
    return { started: false, stop: async () => {} }
  }

  if (first.reason.startsWith('something else')) {
    /* Never try to start a second one on an occupied port. */
    throw new PreflightError(first.reason)
  }
  if (!start) {
    throw new PreflightError(`the app is not running at ${APP_ORIGIN}: ${first.reason}`)
  }

  process.stderr.write(`  no app on ${APP_ORIGIN}, starting one\n`)
  const child = spawn('npx', ['vercel', 'dev', '--listen', '5173'], {
    stdio: 'ignore',
    detached: true,
  })
  child.unref()

  for (let i = 0; i < 120; i += 1) {
    await sleep(1000)
    const now = await appIsServing()
    if (now.up) {
      /* A second fetch, so the audit is not the request that pre-bundles. */
      await get(`${APP_ORIGIN}/`, 20000)
      return {
        started: true,
        stop: async () => {
          try {
            process.kill(-child.pid, 'SIGTERM')
          } catch {
            /* Already gone. Nothing to do and nothing worth saying. */
          }
        },
      }
    }
  }
  throw new PreflightError(
    `started a dev server but ${APP_ORIGIN} never served the app shell within 120s`,
  )
}

/** Make sure a debuggable browser is there, launching one if it is not. */
export async function ensureBrowser({ start = true } = {}) {
  const first = await browserIsUp()
  if (first.up) return { started: false, stop: async () => {} }
  if (!start) {
    throw new PreflightError(`no debuggable browser on ${CDP_ORIGIN}: ${first.reason}`)
  }

  const chrome = findChrome()
  if (chrome === null) {
    throw new PreflightError(
      'no Chrome found to launch. Looked for the Playwright build and /Applications/Google Chrome.app',
    )
  }

  process.stderr.write(`  no browser on ${CDP_ORIGIN}, launching one\n`)
  const child = spawn(chrome, chromeArgs(), { stdio: 'ignore', detached: true })
  child.unref()

  for (let i = 0; i < 40; i += 1) {
    await sleep(1000)
    const now = await browserIsUp()
    if (now.up) {
      return {
        started: true,
        stop: async () => {
          try {
            process.kill(-child.pid, 'SIGTERM')
          } catch {
            /* Already gone. */
          }
        },
      }
    }
  }
  throw new PreflightError('launched a browser but it never opened a debuggable page target')
}

/**
 * THE LAST LINE IS ALWAYS A SENTENCE.
 *
 * Installed by every audit as its first statement. Any throw, anywhere,
 * including inside a promise nobody awaited, lands here and leaves one line
 * that says what went wrong and a non-zero exit. Before this, a thrown
 * TypeError printed a stack to a log the hook greps for "PROBLEM|TOTAL",
 * matched nothing, and the commit was refused with no explanation at all.
 */
/**
 * THE WATCHDOG THAT SAYS WHERE IT GOT TO.
 *
 * WHAT THIS REPLACES, AND WHY IT WAS THE WHOLE BUG. Every browser audit
 * carried this line:
 *
 *   setTimeout(() => { console.log('TIMED OUT'); process.exit(2) }, 290000)
 *
 * The commit hook greps each audit's log for a problem count. "TIMED OUT"
 * contains none of the words it looks for, so a slow run exited non-zero and
 * the hook refused the commit having printed one red line and no reason at
 * all. That is exactly the failure mode that cannot be told apart from a real
 * defect, and it cost an evening twice.
 *
 * So the timeout now speaks the same sentence as every other failure to look,
 * and it names the last step that finished, which is the one piece of
 * information that makes a timeout actionable rather than mysterious.
 *
 * THE CAP IS GENEROUS ON PURPOSE. A warm reachability run is 87 seconds; the
 * old cap was 290 and a COLD run exceeded it, because the first navigation to
 * each screen compiles modules that are not in the dev server's cache yet.
 * A watchdog exists to stop a hang, not to enforce a performance budget, and
 * one tight enough to fire on a cold cache is a coin toss wearing a gate's
 * clothing.
 */
export function startWatchdog(name, ms = 900_000) {
  const began = Date.now()
  let lastStep = 'nothing yet'
  const timer = setTimeout(() => {
    const elapsed = Math.round((Date.now() - began) / 1000)
    console.log(
      `\n=== ${name.toUpperCase()} AUDIT ABORTED: timed out after ${elapsed}s. ` +
        `Last step that finished: ${lastStep} ===`,
    )
    console.log('This is a failure to LOOK, not a problem found by looking.')
    process.exit(2)
  }, ms)
  /* Never hold the process open on its own account. */
  timer.unref?.()
  return {
    note(step) {
      lastStep = step
    },
    stop() {
      clearTimeout(timer)
    },
  }
}

export function guardAudit(name) {
  const die = (why) => {
    console.log(`\n=== ${name.toUpperCase()} AUDIT ABORTED: ${why} ===`)
    console.log('This is a failure to LOOK, not a problem found by looking.')
    process.exit(2)
  }
  process.on('unhandledRejection', (error) => {
    die(error instanceof Error ? error.message : String(error))
  })
  process.on('uncaughtException', (error) => {
    die(error instanceof Error ? error.message : String(error))
  })
}

/**
 * GO TO A STAGE, AND FAIL LOUDLY IF YOU CANNOT.
 *
 * WHY THIS IS A SHARED FUNCTION AND NOT A LINE IN EACH SCRIPT.
 *
 * Nine browser scripts each carried their own copy of
 *
 *   [...document.querySelectorAll('.rail__btn')].find(b=>/Plan/.test(b.textContent))?.click()
 *
 * When the three-step progress rail was replaced by the bottom nav, every one
 * of those nine selectors stopped matching anything. The optional chain
 * swallowed it: no error, no warning, nine scripts quietly running every
 * assertion they had against the SETUP screen. The surface audit reported
 * twenty-two problems -- no sheet, no detents, no chips, no cards -- and not
 * one of them was the actual fault.
 *
 * THAT IS SHAPE C IN docs/failure-modes.md: a check pointed at the wrong
 * object. The guard rule there says to assert a positive property rather than
 * trust a name, so this does both things the nine copies did not:
 *
 *   it THROWS when the button is not found, instead of returning undefined
 *   it VERIFIES ARRIVAL by reading the shell's own stage class afterwards
 *
 * A rename now produces one sentence naming the selector, in one file, rather
 * than a page of symptoms in whichever audit ran first.
 *
 * MATCHED ON THE BUTTON'S OWN TEXT, not on a class name, so the nav can be
 * restyled without breaking every script again.
 *
 * TAKES THE MODE ID, NOT THE LABEL ON THE BUTTON. The first stage is `setup`
 * in the code and reads MAP on the screen -- it is the map you set the pin on
 * -- so the caller names the mode and this does the one translation, in one
 * place. A caller passing the label would be a caller guessing.
 */
/*
 * THE MENU, NOT A TAB ROW. The bottom nav is gone: every stage is one item in
 * the side menu, opened by the top bar's menu button. Two steps, both checked.
 * The labels are the menu's own words (src/lib/menu.ts).
 */
const NAV_LABEL = { setup: 'Shoot setup', plan: 'Plan', field: 'Field' }

/*
 * SHOOT SETUP AND FIELD LEFT THE MENU on 27 Oct: Shoot setup lives inside
 * Plan (the venue pill in Plan's top bar opens it), and Field is reached by
 * its own address, /field (src/lib/menu.ts OLD_PATHS), which the app follows
 * on back and forward too. Both checked the same way as a menu pick.
 */
async function arrivedAt(ev, want, how) {
  const arrived = await ev(`document.querySelector('.shell')?.className.match(/shell--([a-z]+)/)?.[1] ?? null`)
  if (arrived !== want) throw new PreflightError(`${how} and the shell is still "${arrived}"`)
  return arrived
}

export async function goToStage(ev, wait, stage) {
  const want = stage.toLowerCase()
  const label = NAV_LABEL[want]
  if (label === undefined) {
    throw new PreflightError(
      `no such stage "${stage}". The three are: ${Object.keys(NAV_LABEL).join(', ')}.`,
    )
  }
  if (want === 'field') {
    await ev(`(() => { history.pushState(null, '', '/field' + location.search + location.hash); dispatchEvent(new PopStateEvent('popstate')); return 1 })()`)
    await wait(600)
    return arrivedAt(ev, want, 'went to /field')
  }
  if (want === 'setup') {
    const now = await ev(`document.querySelector('.shell')?.className.match(/shell--([a-z]+)/)?.[1] ?? null`)
    if (now === 'setup') return now
    if (now !== 'plan') await goToStage(ev, wait, 'plan')
    /*
     * Batch SIMPLE-2, Section 0: the planner opens on a tap only, and /setup
     * lands on the map (src/lib/planner.ts). The way a person goes: ☰ › Plan a
     * shoot (on the map, its Back to the home first, then the home's Menu).
     */
    const opened = await openMenu(ev, wait)
    if (opened !== 'menu') throw new PreflightError(`could not open the menu for Plan a shoot: ${opened}`)
    const tapped = await ev(`(() => {
      const row = [...document.querySelectorAll('.mrow')].find((b) => (b.textContent ?? '').includes('Plan a shoot'))
      if (!row) return 'no Plan a shoot row in the menu (it shows when Shoot is picked, or nothing yet: src/components/Menu.tsx)'
      row.click()
      return 'ok'
    })()`)
    if (tapped !== 'ok') throw new PreflightError(tapped)
    for (let i = 0; i < 25; i += 1) {
      await wait(200)
      /* Batch SIMPLE-3, Section 4: Plan a shoot opens the Day sheet; the planner is its "Add positions ›". */
      await ev(`document.querySelector('.dsheet [data-add-positions]')?.click()`)
      /* PLAN A SHOOT v2 (plan2-12): "Add positions ›" is Pick the shot; the wizard is its Other time › "Set up place and window by hand ›" (src/config/flags.ts PLAN_V2_BY_HAND). */
      await ev(`(document.querySelector('[data-other-sheet] [data-by-hand]') ?? (document.querySelector('[data-other-sheet]') ? null : document.querySelector('[data-pick-shot] [data-other-time]')))?.click()`)
      if ((await ev(`document.querySelector('.shell')?.className.match(/shell--([a-z]+)/)?.[1] ?? null`)) === 'setup') break
    }
    return arrivedAt(ev, want, 'tapped Menu › Plan a shoot')
  }

  /*
   * Batch Flow, Section 8: the menu has no Plan row. A person goes the
   * header › the home › Map, but the home asks for a forecast, and an audit
   * counting requests would count the route. On the map already with
   * nothing over it, this is nothing; with the home open, its own Map
   * button; anywhere else, the map's address.
   */
  if (want === 'plan') {
    /* The shell itself, up to 15 s: a cold load showed the Menu button before the shell, and the route was chosen on nothing (Batch QA, Section 0). */
    for (let i = 0; i < 30; i += 1) {
      if (await ev(`!!document.querySelector('.shell')`)) break
      await wait(500)
    }
    const here = await ev(`(() => {
      const shell = document.querySelector('.shell')?.className.match(/shell--([a-z]+)/)?.[1] ?? null
      const home = document.querySelector('.home .hbtn--round[aria-label="Open the map"]')
      if (home) { home.click(); return 'home' }
      return shell === 'plan' && !document.querySelector('nav[aria-label="Stage"]') ? 'there' : 'menu'
    })()`)
    /* Anywhere else (Shoot setup on a shared link): /plan, the map's own address (src/lib/menu.ts OLD_PATHS), which does what the Plan row did. */
    if (here === 'menu') {
      await ev(`(() => { document.querySelector('.sidemenu__scrim')?.click(); history.pushState(null, '', '/plan' + location.search + location.hash); dispatchEvent(new PopStateEvent('popstate')); return 1 })()`)
    }
    let arrived = null
    for (let i = 0; i < 25; i += 1) {
      await wait(200)
      arrived = await ev(`document.querySelector('.shell')?.className.match(/shell--([a-z]+)/)?.[1] ?? null`)
      if (arrived === 'plan') break
    }
    if (arrived !== 'plan') throw new PreflightError(`${here === 'home' ? "tapped the home's Map" : here === 'there' ? 'on the map' : 'went to /plan'} and the shell is "${arrived}" (src/App.tsx follows /plan; src/components/Home.tsx has the Map button)`)
    /*
     * Batch Polish, Section 1: the shell's class says "plan" before the plan
     * screen is drawn when that screen is its own download (Beach Section 4:
     * the class at 15 ms, the sheet and the map at 340 ms, and every audit
     * after this read an empty screen). Arrived is the sheet and the map's
     * canvas on screen, up to 10 s.
     */
    for (let i = 0; i < 50; i += 1) {
      if (await ev(`!!document.querySelector('.mode-plan .sheet') && !!document.querySelector('.mode-plan .maplibregl-canvas')`)) return arrived
      await wait(200)
    }
    throw new PreflightError('the shell says "plan" and in 10 s no sheet and map canvas were drawn (src/components/PlanMode.tsx)')
  }

  /* A first load on a cold dev server can take a while: wait for the top bar, up to 15 s. */
  for (let i = 0; i < 30; i += 1) {
    if (await ev(`!!document.querySelector('nav[aria-label="Stage"], button[aria-label="Menu"], .topbar__back')`)) break
    await wait(500)
  }
  if (!(await ev(`!!document.querySelector('nav[aria-label="Stage"]')`))) {
    const opened = await openMenu(ev, wait)
    if (opened !== 'menu') throw new PreflightError(`could not open the menu: ${opened}. It is on the home (src/components/Home.tsx), on setup's and field's top bars.`)
  }

  const clicked = await ev(`(() => {
    const buttons = [...document.querySelectorAll('nav[aria-label="Stage"] button')]
    if (buttons.length === 0) return 'the menu opened no stage nav'
    const hit = buttons.find((b) => (b.querySelector('.sidemenu__label')?.textContent ?? '').trim() === ${JSON.stringify(label)})
    if (!hit) return 'no ' + ${JSON.stringify(label)} + ' item; the menu offers: ' +
      buttons.map((b) => (b.querySelector('.sidemenu__label')?.textContent ?? '').trim()).join(', ')
    hit.click()
    return 'ok'
  })()`)

  if (clicked !== 'ok') {
    throw new PreflightError(
      `could not navigate to ${label}: ${clicked}. ` +
        'The stage nav is the side menu, src/components/Menu.tsx.',
    )
  }

  await wait(600)

  /*
   * AND CONFIRM IT. A click that lands on the right button and changes nothing
   * is the gesture-deadlock shape: the control exists, the control is enabled,
   * and the app is still where it was.
   */
  const arrived = await ev(
    `document.querySelector('.shell')?.className.match(/shell--([a-z]+)/)?.[1] ?? null`,
  )
  if (arrived !== want) {
    throw new PreflightError(
      `clicked ${label} and the shell is still "${arrived}". ` +
        'The menu is navigation, not a progress bar: see Menu.tsx.',
    )
  }
  return arrived
}

/*
 * PUT THE SHEET AT A DETENT, AND FAIL LOUDLY IF YOU CANNOT.
 *
 * Three audits opened the sheet by clicking `.peek__summary`, which stopped
 * existing when the peek became the time strip. The optional chain swallowed
 * it and every "sheet open" check ran against a sheet at peek -- shape C, a
 * check pointed at the wrong object. This reads `data-detent` back, which is
 * the sheet's own word for where it is.
 */
/*
 * FRAMES FLOWING, BEFORE ANYTHING TIMED (Batch Polish 2, Section 0).
 *
 * THE GESTURE AUDIT'S FIRST-RUN FAILURES (9 of 45 gates since 10 Nov, before
 * lazy loading as well as after) were one thing: under the gate's load the
 * headless tab stopped drawing frames. Caught on 11 Nov with a recorder in
 * the audit: 21 s after the sheet was set to peek its rect still had its top
 * at 183 px (the full height) with nothing running on the page, and the
 * screenshot taken next forced one frame and showed it settled at peek, the
 * moon pills placed. A CSS transition, rAF and touch delivery all move with
 * frames, so with none: the sheet "sits over the map" mid-move, the pills
 * are placed against a sheet still up and hide, and a flick's moves arrive
 * together with no speed ("the page saw 0.00 px/ms").
 *
 * So a timed step first counts frames for 300 ms. Under MIN_FRAMES, `nudge`
 * (a 1 px screenshot, which makes the browser draw) and count again, up to
 * 10 s; still none, it is the machine, said so, never a gesture failure.
 */
export const MIN_FRAMES = 5
export class NoFramesError extends PreflightError {}
export async function framesFlowing(ev, wait, nudge = null) {
  const count = `new Promise((r) => { let n = 0; const f = () => { n += 1; requestAnimationFrame(f) }; requestAnimationFrame(f); setTimeout(() => r(n), 300) })`
  for (let i = 0; i < 20; i += 1) {
    if ((await ev(count)) >= MIN_FRAMES) return i
    if (nudge !== null) await nudge()
    await wait(200)
  }
  throw new NoFramesError('the browser drew no frames for 10 s (the machine, not the app): nothing timed was judged')
}

/** A frame drawn on demand through the protocol: a 1 px screenshot. For framesFlowing's `nudge`. */
export const frameNudge = (send) => () => send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1, height: 1, scale: 1 } })

/*
 * AND THE SHEET ARRIVED, not only its detent attribute: the attribute flips
 * at once and the height follows over the transition (Batch Polish 2,
 * Section 0). Waited for its animations to end, up to 6 s.
 */
export async function sheetArrived(ev, wait, nudge = null) {
  for (let i = 0; i < 30; i += 1) {
    const moving = await ev(`(document.querySelector('.sheet')?.getAnimations({ subtree: false }) ?? []).some((a) => a.playState === 'running')`)
    if (!moving) return true
    if (nudge !== null && i % 3 === 2) await nudge()
    await wait(200)
  }
  return false
}

export async function setSheet(ev, wait, want, nudge = null) {
  /* Batch Polish, Section 1: a sheet still being drawn (its screen a download of its own) is waited for, up to 5 s, before "no sheet". */
  for (let i = 0; i < 25; i += 1) {
    if (await ev(`!!document.querySelector('.sheet')`)) break
    await wait(200)
  }
  for (let i = 0; i < 4; i += 1) {
    const now = await ev(`document.querySelector('.sheet')?.dataset.detent ?? null`)
    if (now === want) {
      await sheetArrived(ev, wait, nudge)
      return want
    }
    if (now === null) throw new PreflightError('no sheet on screen to move')
    await ev(`document.querySelector('.sheet__handle')?.click()`)
    await wait(600)
  }
  const last = await ev(`document.querySelector('.sheet')?.dataset.detent ?? null`)
  if (last !== want) throw new PreflightError(`could not put the sheet at ${want}; it is at ${last}`)
  return want
}

/*
 * PRESS SUGGEST, AND FAIL LOUDLY IF IT IS NOT THERE.
 *
 * Two audits looked for Suggest as `.act`, which has not been its class for
 * several passes, so neither has run Suggest in that time and both reported
 * on a plan with no suggested positions. The button is `.shootc__gen` on the
 * shoot card; the sheet has to be up for it to be in the DOM.
 */
/*
 * THE PLANNER ON THE MAP (Batch SIMPLE-2, Section 0). The shoot card (Suggest,
 * the + and the positions) is the sheet's home card only after a tap asked
 * for the planner and its setup was done; on a map nobody asked to plan on the
 * sheet is the map's own. So an audit that wants the shoot card asks the way
 * a person does: ☰ › Plan a shoot, then "Same as last time" (or the wizard's
 * own steps), and lands on the map with the sheet at half on the shoot card.
 */
export async function openPlanner(ev, wait) {
  const there = await ev(`!!document.querySelector('.mode-plan .shootc')`)
  if (!there) await goToStage(ev, wait, 'setup')
  let stuck = 0
  for (let i = 0; i < 6 && !there; i += 1) {
    const step = await ev(`(() => {
      const vis = (e) => e && e.getBoundingClientRect().height > 0
      const shell = document.querySelector('.shell')?.className.match(/shell--([a-z]+)/)?.[1] ?? null
      if (shell === 'plan') return 'plan'
      const same = [...document.querySelectorAll('button')].find((b) => vis(b) && /^Same as last time$/.test((b.textContent ?? '').trim()))
      if (same) { same.click(); return 'same' }
      const next = [...document.querySelectorAll('.wiz__next')].find(vis)
      if (next) { next.click(); return 'next' }
      return 'stuck'
    })()`)
    if (step === 'plan') break
    if (step === 'stuck') {
      /* Batch SIMPLE-3, Section 4: the planner now arrives from the Day sheet's tap, and its chunk may still be loading: look again before giving up. */
      stuck += 1
      if (stuck > 12) throw new PreflightError('in the planner and found neither "Same as last time" nor the wizard\'s next button (src/components/SetupMode.tsx)')
      i -= 1
      await wait(500)
      continue
    }
    await wait(700)
  }
  await setSheet(ev, wait, 'half')
  for (let i = 0; i < 25; i += 1) {
    if (await ev(`!!document.querySelector('.mode-plan .shootc')`)) return there ? 'there' : 'asked'
    await wait(200)
  }
  throw new PreflightError('asked for the planner and the map\'s sheet shows no shoot card (src/components/PlanMode.tsx, planner)')
}

export async function pressSuggest(ev, wait) {
  await openPlanner(ev, wait)
  await setSheet(ev, wait, 'half')
  const pressed = await ev(`(() => {
    const b = document.querySelector('.shootc__gen')
    if (!b) return 'no Suggest button on the shoot card'
    b.click()
    return 'pressed'
  })()`)
  if (pressed !== 'pressed') throw new PreflightError(pressed)
  /*
   * Suggest is arithmetic plus two Overpass reads; wait for it to say it is
   * done. 75 s, not 40: on 29 Oct with Overpass down (its main server
   * answering 406, both mirrors timing out) Suggest still finished, without
   * the site's map data, in about 45 s, and the audits that press it could
   * not look at all. The wait is how long to look, not what is acceptable.
   */
  for (let i = 0; i < 75; i += 1) {
    await wait(1000)
    const state = await ev(`document.querySelector('.suggested') ? 'done' : document.querySelector('.stages') ? 'working' : 'idle'`)
    if (state === 'done') return
  }
  throw new PreflightError('pressed Suggest and it never reported a result in 75 s')
}

/*
 * OPEN THE MENU FROM WHEREVER THE AUDIT IS (Batch Polish, Section 2). The
 * menu lives on the home, on setup's and on field's top bars; the map's top
 * bar is back · spot · locate. A visible Menu button is tapped; on the map,
 * its Back goes to the home first (up to 5 s for the home to draw). Returns
 * 'menu' when the menu is open, else what stopped it.
 */
export const MENU_TAP = `(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest('[inert]') }
  const m = [...document.querySelectorAll('button[aria-label="Menu"]')].find(vis)
  if (m) { m.click(); return 'menu' }
  const back = [...document.querySelectorAll('.topbar__back')].find(vis)
  if (back) { back.click(); return 'back' }
  return 'no Menu button and no Back to the home'
})()`

export async function openMenu(ev, wait) {
  let r = await ev(MENU_TAP)
  if (r !== 'back') {
    if (r === 'menu') await wait(400)
    return r
  }
  for (let i = 0; i < 25; i += 1) {
    await wait(200)
    if (await ev(`!!document.querySelector('.home button[aria-label="Menu"]')`)) break
  }
  r = await ev(MENU_TAP)
  if (r === 'menu') await wait(400)
  return r === 'menu' ? 'menu' : `went Back, and then: ${r}`
}

/*
 * THE HOME AND ITS TILES (Batch SIMPLE-2, Sections 2 and 3). The menu no
 * longer carries Today, Weather, Sky or Drone cards: a person goes back to
 * the home (the map's "Back to the home", or the home already up) and taps
 * the tile. Each returns what it did, so a caller can fail with it.
 */
export async function goHome(ev, wait) {
  /* An open menu is closed first: it covers whatever is under it, the home too. */
  if (await ev(`(() => { const x = document.querySelector('.menu .menu__x'); if (x) x.click(); return !!x })()`)) await wait(300)
  if (await ev(`!!document.querySelector('.home')`)) return 'home'
  const r = await ev(`(() => {
    const vis = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && !e.closest('[inert]') }
    const back = [...document.querySelectorAll('.topbar__back')].find(vis)
    if (back) { back.click(); return 'back' }
    return 'no Back to the home on screen'
  })()`)
  if (r !== 'back') return r
  for (let i = 0; i < 30; i += 1) {
    await wait(200)
    if (await ev(`!!document.querySelector('.home [data-tile]')`)) return 'home'
  }
  return 'tapped Back to the home and no home came'
}

/** The home's tile (src/components/TileHome.tsx data-tile: weather, surf, tide, wind, sky, fish, drone, water), tapped from the home. */
/** src/lib/tapGuard.ts HOLD_MS (600), and a little over. */
export const TILE_HOLD_MS = 650

export async function homeTile(ev, wait, kind) {
  const at = await goHome(ev, wait)
  if (at !== 'home') return at
  for (let i = 0; i < 20; i += 1) {
    const r = await ev(`(() => { const t = document.querySelector('.home [data-tile="${kind}"]'); if (!t) return 'none'; t.click(); return 'ok' })()`)
    /*
     * A tile's tap holds the next HOLD_MS (src/lib/tapGuard.ts, Batch SIMPLE-5 C1):
     * a click inside it is the same tap and opens nothing. The surface walk
     * clicked Drone's "Plan the flight" 417 ms after the tile (5 Dec, one surface:
     * "preflight has no door"); the same click a second later opened the card.
     * The walk waits the hold out, as a person's next tap does.
     */
    if (r === 'ok') {
      await wait(TILE_HOLD_MS)
      return 'ok'
    }
    await wait(250)
  }
  return `no ${kind} tile on the home`
}
