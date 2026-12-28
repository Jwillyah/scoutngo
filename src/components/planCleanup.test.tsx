import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { DEFAULT_KIT } from '../core/kit.ts'
import { addPick, type KitState } from '../core/kitPick.ts'
import { PLAN_SHOOT_V2, PLAN_V2_BY_HAND } from '../config/flags.ts'

vi.mock('react-dom', async (orig) => ({ ...(await orig<object>()), createPortal: (node: unknown) => node }))
vi.stubGlobal('document', { body: {} })
const { KitSheet } = await import('./KitSheet.tsx')
const { KitProfile } = await import('./KitProfile.tsx')
const { BottomSheet } = await import('./BottomSheet.tsx')

/*
 * PLAN A SHOOT v2, 8 (patch plan2-78): THE CLEAN-UP. The old wizard, the old
 * Kit page's leftovers ("02", the squares, "Shelve") and the navy look are
 * behind PLAN_SHOOT_V2, hidden, not deleted; the wizard is reached only by
 * Other time › "Set up place and window by hand ›" (PLAN_V2_BY_HAND), the
 * door the audits walk. Drone › Preflight's "Plan a shoot ›" and Sky ›
 * Night's "Plan ›" open the new flow with their date (src/core/planDoor.ts,
 * its own test).
 */
let readFileSync: (p: string, e: string) => string = () => ''
beforeAll(async () => {
  const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (p: string, e: string) => string }
  readFileSync = fs.readFileSync
})

const empty: KitState = { profile: DEFAULT_KIT, bag: { bodyIds: [], lensIds: [], droneIds: [], styleNotes: '' } }
const KIT = addPick(addPick(addPick(empty, 'body', 'sony-a7iv'), 'lens', 'sony-fe-16-35-f4'), 'drone', 'dji-air-3s')

describe('the Kit, in the brand look', () => {
  it('both flags are on in this build', () => {
    expect(PLAN_SHOOT_V2).toBe(true)
    expect(PLAN_V2_BY_HAND).toBe(true)
  })

  it('Menu › Kit is the Kit sheet over the screen: no "02", no squares, no Shelve, the drone named', () => {
    const h = renderToStaticMarkup(<KitSheet over state={KIT} onChange={() => {}} onImport={() => ''} onClose={() => {}} foot={<button type="button">Try your settings on a photo</button>} />)
    expect(h).toContain('kitsheet kitsheet--over')
    expect(h).toContain('What&#x27;s coming with you?')
    expect(h).toContain('DJI Air 3S')
    expect(h).toContain('Try your settings on a photo')
    expect(h).not.toMatch(/>02</)
    expect(h).not.toContain('Shelve')
    expect(h).not.toContain('kit-row__box')
  })

  it('the old Kit page is still in the tree, unchanged, for the flag off and the wizard', () => {
    const old = renderToStaticMarkup(<KitProfile value={KIT.bag} onChange={() => {}} kit={KIT.profile} onKitChange={() => {}} />)
    expect(old).toMatch(/>02</)
    expect(old).toContain('kit-row__box')
  })

  it('App opens the Kit sheet for the kit drawer under PLAN_SHOOT_V2, and the old drawer otherwise', () => {
    const app = readFileSync('src/App.tsx', 'utf8')
    const at = app.indexOf("gearDrawer === 'kit' && PLAN_SHOOT_V2 ? (")
    expect(at).toBeGreaterThan(0)
    const branch = app.slice(at, app.indexOf('<KitSavedDrawer', at))
    expect(branch).toContain('<KitSheet')
    expect(branch).toContain('over')
    expect(branch).toContain('Try your settings on a photo')
  })
})

describe('the map sheet, in the brand look', () => {
  const draw = (glass: boolean) => renderToStaticMarkup(<BottomSheet detent="peek" onDetentChange={() => {}} peek={<p>peek</p>} half={null} full={null} glass={glass} />)

  it('glass while the planner is up, the panel as before otherwise', () => {
    expect(draw(true)).toContain('class="sheet sheet--peek sheet--glass"')
    expect(draw(false)).toContain('class="sheet sheet--peek"')
    const pm = readFileSync('src/components/PlanMode.tsx', 'utf8')
    expect(pm).toContain('glass={PLAN_SHOOT_V2 && planner}')
    /* Over one-style.css's `.sheet` background: two classes, so it wins whichever file loads last. */
    const css = readFileSync('src/styles/app.css', 'utf8')
    const rule = css.slice(css.indexOf('.sheet.sheet--glass {'), css.indexOf('}', css.indexOf('.sheet.sheet--glass {')))
    expect(rule).toContain('backdrop-filter: blur(')
    expect(rule).toContain('border-radius: 24px 24px 0 0')
  })
})

describe('the old wizard, behind the flag', () => {
  /* Every openPlanner(...) call in App, with the 400 characters before it: the guard it sits under. */
  const calls = () => {
    const app = readFileSync('src/App.tsx', 'utf8')
    return [...app.matchAll(/openPlanner\('([a-z-]+)'\)/g)].map((m) => ({ door: m[1], before: app.slice(Math.max(0, (m.index ?? 0) - 600), m.index) }))
  }

  it('Drone › Preflight and Sky › Night open Pick the shot under PLAN_SHOOT_V2; the wizard only with it off', () => {
    for (const door of ['drone-preflight', 'sky-night']) {
      const c = calls().filter((x) => x.door === door)
      expect(c.length).toBe(1)
      expect(c[0].before).toMatch(/if \(PLAN_SHOOT_V2[^)]*\) \{[\s\S]*setPickOpen\(/)
      expect(c[0].before.trimEnd().endsWith('} else')).toBe(true)
    }
    const app = readFileSync('src/App.tsx', 'utf8')
    expect(app).toContain("...droneDoor(day), from: 'drone-preflight'")
    expect(app).toContain("...skyNightDoor(at, spot,")
  })

  it('Menu › Plan a shoot: the Day sheet, or the search with no place; the wizard only with the flag off', () => {
    const menu = calls().filter((x) => x.door === 'menu')
    expect(menu.length).toBe(3)
    const fromMenu = menu.find((x) => x.before.includes('DAY_SHEET_FIRST && centre !== null'))
    expect(fromMenu?.before).toContain('PLAN_SHOOT_V2 && centre === null) setSpotPickOpen(true)')
    const byHand = menu.find((x) => x.before.includes('PLAN_V2_BY_HAND'))
    expect(byHand).toBeTruthy()
    const daySheet = menu.find((x) => x.before.includes('if (PLAN_SHOOT_V2) setPickOpen('))
    expect(daySheet).toBeTruthy()
  })

  it('no other door reaches the wizard: the rest are SIMPLE-1 extra doors (shut) or the first run’s dropped pin', () => {
    const rest = calls().filter((x) => !['menu', 'drone-preflight', 'sky-night'].includes(x.door)).map((x) => x.door)
    expect(rest.sort()).toEqual(['features-tool', 'first-pin', 'now-plan-here', 'viewfinder-set-up'])
  })
})
