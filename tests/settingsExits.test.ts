import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { askPlanner, doorOpen, MAP, plannerOnMap, setupFor, shownMode, type View } from '../src/lib/planner.ts'
import { keepsHome, menuDrawer, returnsHome, routedPageAt, type DrawerKind } from '../src/lib/settingsNav.ts'
import { BACK_CONTROLS } from '../src/lib/systemBack.ts'

/*
 * EVERY WAY OUT OF SETTINGS, NEVER THE PLANNER (Batch SIMPLE-5, addendum 6, G2).
 *
 * Field, 6 Dec 9:16: Settings › Kit › Done landed on the planner ("Drag the
 * pin to the exact spot · Next"). Settings' Camera + lenses and Drone rows
 * called onEditKit, which was onMenuPick('kit'), which was
 * openPlanner('menu-kit'): the Kit drawer lived in the planner's Setup
 * screen, and its Done closed the drawer onto the wizard (3a3969b, 1 Nov,
 * wired Settings' Kit row to that door; ae3b692, 20 Nov, kept it as a door).
 * And Settings opened from the home's ☰ closed onto the map, not the home.
 *
 * There is no DOM in these tests, so the walk below is App's and PlanMode's
 * navigation, step for step, built on the functions they call
 * (src/lib/planner.ts, src/lib/settingsNav.ts); the last block pins each step
 * to the line in the source that does it, so the walk cannot drift from the
 * app. scripts/audit-pages.mjs walks the same exits in WebKit.
 */

type Page = 'settings' | 'about' | null
interface Nav {
  view: View
  home: boolean
  /** PlanMode's routed page, and Settings' own sub-page. */
  page: Page
  sub: 'main' | 'more' | 'debug'
  drawer: DrawerKind | null
  /** Privacy or Credits over Settings (App, their own routes). */
  overlay: 'privacy' | 'credits' | null
  /** App's pageFromHome. */
  fromHome: boolean
  /** The history stack's addresses, the last one current. */
  path: string[]
}

const top = (n: Nav) => n.path[n.path.length - 1]
const plannerUp = (n: Nav) => shownMode(n.view, true) === 'setup' || plannerOnMap(n.view)

/* App's onMenuTarget for the rows that matter here, then onMenuPick. */
function menu(n: Nav, target: 'settings' | 'about' | 'kit' | 'saved'): Nav {
  const next = { ...n, fromHome: returnsHome(target, n.home), home: keepsHome(target) ? n.home : false }
  const drawer = menuDrawer(target)
  if (drawer !== null) return { ...next, drawer }
  /* setMode('plan') and the card request: PlanMode setPage(target), whose effect pushes the route. */
  return routed({ ...next, view: MAP }, target === 'about' ? 'about' : 'settings')
}
/* PlanMode's routed-page effect: push the address unless it is already there. */
function routed(n: Nav, page: 'settings' | 'about'): Nav {
  const route = `/${page}`
  return { ...n, page, sub: 'main', path: top(n) === route ? n.path : [...n.path, route] }
}
/* history.back(), and PlanMode's popstate listener for the page up. */
function historyBack(n: Nav): Nav {
  const path = n.path.slice(0, -1)
  const after = { ...n, path, overlay: null }
  if (n.overlay !== null) return after
  if (n.page === null) return after
  if (top(after) === `/${n.page}`) return after
  const at = routedPageAt(top(after))
  const left = { ...after, page: at, sub: 'main' as const }
  /* At null: onPageBack (App), the home again when the menu opened it over the home. */
  return at === null && left.fromHome ? { ...left, fromHome: false, home: true } : left
}
/* PlanMode closeRoutedPage: Settings' and About's back arrow. */
function closeRouted(n: Nav): Nav {
  if (routedPageAt(top(n)) !== null) return historyBack(n)
  const left = { ...n, page: null }
  return left.fromHome ? { ...left, fromHome: false, home: true } : left
}
/* Settings' Camera + lenses and Drone rows: onKit, which is App's onEditKit, onMenuPick('kit') (not the menu's onMenuTarget). */
function kitRow(n: Nav): Nav {
  const open = { ...n, drawer: menuDrawer('kit') }
  expect(open.drawer).toBe('kit')
  expect(plannerUp(open)).toBe(false)
  return open
}
/* Each exit, as a person makes it. */
const EXITS: Record<string, (n: Nav) => Nav> = {
  "Settings' Back": closeRouted,
  'the phone Back': historyBack,
  'Camera + lenses › Done': (n) => ({ ...kitRow(n), drawer: null }),
  'Drone › Done': (n) => ({ ...kitRow(n), drawer: null }),
  /* The phone's Back on the drawer presses its Done (src/lib/systemBack.ts BACK_CONTROLS). */
  'Camera + lenses › the phone Back': (n) => ({ ...kitRow(n), drawer: null }),
  'More › Back': (n) => ({ ...n, sub: 'main' }),
  'More › the phone Back': (n) => historyBack({ ...n, sub: 'more' }),
  'Debug › Back': (n) => ({ ...n, sub: 'main' }),
  'About › Back': (n) => closeRouted(routed(n, 'about')),
  'About › the phone Back': (n) => historyBack(routed(n, 'about')),
  'What leaves my phone › close': (n) => historyBack({ ...n, overlay: 'privacy', path: [...n.path, '/privacy'] }),
  'Data & credits › close': (n) => historyBack({ ...n, overlay: 'credits', path: [...n.path, '/credits'] }),
}
/* Exits that leave Settings up (a sub-page or a drawer closed onto it); the rest leave Settings. */
const STAYS = new Set(['Camera + lenses › Done', 'Drone › Done', 'Camera + lenses › the phone Back', 'More › Back', 'Debug › Back', 'About › Back', 'About › the phone Back', 'What leaves my phone › close', 'Data & credits › close'])

const START = {
  home: { view: MAP, home: true, page: null, sub: 'main', drawer: null, overlay: null, fromHome: false, path: ['/'] } satisfies Nav,
  map: { view: MAP, home: false, page: null, sub: 'main', drawer: null, overlay: null, fromHome: false, path: ['/'] } satisfies Nav,
}

describe('every way out of Settings: where it was opened from, never the planner', () => {
  for (const [from, start] of Object.entries(START)) {
    for (const [exit, go] of Object.entries(EXITS)) {
      it(`from the ${from}: ☰ › Settings › ${exit}`, () => {
        const inSettings = menu(start, 'settings')
        expect(inSettings.page).toBe('settings')
        expect(inSettings.home).toBe(false)
        const after = go(inSettings)
        expect(plannerUp(after), 'the planner is on screen').toBe(false)
        expect(after.drawer).toBeNull()
        if (STAYS.has(exit)) {
          expect(after.page).toBe('settings')
          expect(top(after)).toBe('/settings')
          /* And then out of Settings itself, by its Back: where it came from. */
          const out = closeRouted(after)
          expect(plannerUp(out)).toBe(false)
          expect(out.page).toBeNull()
          expect(out.home).toBe(from === 'home')
          expect(top(out)).toBe('/')
        } else {
          expect(after.page).toBeNull()
          expect(after.home).toBe(from === 'home')
          expect(top(after)).toBe('/')
        }
      })
    }
  }

  /* A page: a map card's "Add your key" opens Settings in PlanMode (setPage('settings')), not from the menu. */
  for (const [exit, go] of Object.entries(EXITS)) {
    it(`from a page (the call sheet's key button): Settings › ${exit}`, () => {
      const inSettings = routed(START.map, 'settings')
      const after = go(inSettings)
      expect(plannerUp(after)).toBe(false)
      expect(after.home).toBe(false)
      expect(after.page).toBe(STAYS.has(exit) ? 'settings' : null)
    })
  }

  it('Menu › Kit and Saved: the drawer over the home, and Done is the home again', () => {
    for (const t of ['kit', 'saved'] as const) {
      const open = menu(START.home, t)
      expect(open.drawer).toBe(t)
      expect(open.home).toBe(true)
      const done = { ...open, drawer: null }
      expect(done.home).toBe(true)
      expect(plannerUp(done)).toBe(false)
    }
  })

  it('the walk can see a planner: the old Kit door put the Setup wizard on screen (not a check that cannot fail)', () => {
    /* Before 6 Dec: onMenuPick('kit') was openPlanner('menu-kit'), and Done closed only the drawer. */
    const old = setupFor(askPlanner('menu-kit', true), MAP)
    expect(plannerUp({ ...START.home, view: old })).toBe(true)
  })
})

describe('the walk is the app: each step is the line that does it', () => {
  const app = readFileSync('src/App.tsx', 'utf8')
  const plan = readFileSync('src/components/PlanMode.tsx', 'utf8')
  const settings = readFileSync('src/components/SettingsPage.tsx', 'utf8')
  const caseOf = (src: string, from: string, to: string) => {
    const at = src.indexOf(from)
    expect(at, from).toBeGreaterThan(-1)
    return src.slice(at, src.indexOf(to, at))
  }

  it('Menu › Kit and Saved are the drawer, not a planner door; their doors are shut', () => {
    const kit = caseOf(app, "      case 'kit':\n      case 'saved':", '    }\n  }')
    expect(kit).toContain('setGearDrawer(menuDrawer(item))')
    expect(kit).not.toContain('openPlanner')
    expect(app).not.toMatch(/openPlanner\('menu-(kit|saved)'\)/)
    expect(doorOpen('menu-kit')).toBe(false)
    expect(doorOpen('menu-saved')).toBe(false)
  })

  it("the drawer's Done closes the drawer and nothing else", () => {
    const drawer = caseOf(app, '<KitSavedDrawer', '/>')
    expect(drawer).toContain('onDone={() => setGearDrawer(null)}')
    expect(BACK_CONTROLS[0]).toBe('.drawer__close')
  })

  it('the menu keeps the home under the drawers and remembers it for Settings and About', () => {
    const target = caseOf(app, 'const onMenuTarget = (target: MenuTarget) => {', '  /* Batch QA, Section 1')
    expect(target).toContain('setPageFromHome(returnsHome(target, briefOpen))')
    expect(target).toContain('if (!keepsHome(target)) setBriefOpen(false)')
    const back = caseOf(app, 'onPageBack={() => {', '}}')
    expect(back).toContain('if (!pageFromHome) return')
    expect(back).toContain('setBriefOpen(true)')
  })

  it("Settings' Kit and Drone rows are the menu's Kit; its Back and About's are closeRoutedPage", () => {
    expect(app).toContain("onEditKit={() => onMenuPick('kit')}")
    const page = caseOf(plan, '<SettingsPage', '/>')
    expect(page).toContain('onKit={onEditKit}')
    expect(page).toContain('onClose={closeRoutedPage}')
    expect(page).toContain("onAbout={() => setPage('about')}")
    expect(plan).toContain('<Page title="About" className="aboutpage" back onClose={closeRoutedPage}>')
    expect(settings).toMatch(/<Row label="Camera \+ lenses"[^\n]*onClick=\{props\.onKit\}/)
    expect(settings).toMatch(/<Row label="Drone"[^\n]*onClick=\{props\.onKit\}/)
    expect(settings).toContain('<MorePage {...props} onBack={() => setMore(false)} />')
    expect(settings).toContain('<DebugPage {...props} onBack={() => setDebug(false)} />')
  })

  it('the routed pages close by their address, and leaving both is onPageBack', () => {
    const effect = caseOf(plan, 'const onPop = () => {', "window.addEventListener('popstate', onPop)")
    expect(effect).toContain('const at = routedPageAt(window.location.pathname)')
    expect(effect).toContain('setPage(at)')
    expect(effect).toContain('if (at === null) pageBack.current?.()')
    const close = caseOf(plan, 'const closeRoutedPage = () => {', '\n  }\n')
    expect(close).toContain('if (routedPageAt(window.location.pathname) !== null) window.history.back()')
    expect(close).toContain('onPageBack?.()')
  })

  /* Found by scripts/audit-overflow.mjs, 6 Dec: Settings › Camera + lenses › "Try your settings on a photo" left /settings behind Exposure. */
  it('a routed page replaced by a page with no address takes its address with it; the drawer\'s Exposure is not from the home', () => {
    expect(plan).toContain("if (was !== null && routedBefore.current === null && page !== null && routedPageAt(window.location.pathname) !== null) window.history.replaceState(null, '', '/' + window.location.search + window.location.hash)")
    const exposure = caseOf(app, 'onOpenExposure={() => {\n              setGearDrawer(null)', '}}')
    expect(exposure).toContain('setPageFromHome(false)')
    expect(exposure).toContain("kind: 'exposure'")
  })

  it('the pure rules', () => {
    expect(menuDrawer('kit')).toBe('kit')
    expect(menuDrawer('saved')).toBe('saved')
    expect(menuDrawer('settings')).toBeNull()
    expect(keepsHome('today') && keepsHome('kit') && keepsHome('saved')).toBe(true)
    expect(keepsHome('settings')).toBe(false)
    expect(returnsHome('settings', true)).toBe(true)
    expect(returnsHome('about', true)).toBe(true)
    expect(returnsHome('settings', false)).toBe(false)
    expect(returnsHome('surf', true)).toBe(false)
    expect(routedPageAt('/settings')).toBe('settings')
    expect(routedPageAt('/about')).toBe('about')
    expect(routedPageAt('/')).toBeNull()
    expect(routedPageAt('/privacy')).toBeNull()
  })
})
