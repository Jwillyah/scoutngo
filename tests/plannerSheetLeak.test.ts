import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { askPlanner, MAP, plannerOnMap, setupFor, spent, whilePlanning, type View } from '../src/lib/planner.ts'

/*
 * Batch SIMPLE-4, Section 1.5: Plan a shoot never pops up from a sheet action.
 *
 * The leak: Plan a shoot › add a position (selected as it is placed) › the
 * home (the ask spent) › the map. App still held the selection, the map's
 * sheet shows the shoot card for a selection, and the next action that came
 * back to the map's own card at half (a card's ×, Light map or Skyline
 * tapped twice) showed the planner. Walked in WebKit by
 * scripts/audit-planner.mjs ("after the planner: … every sheet action").
 */
const app = readFileSync('src/App.tsx', 'utf8')

/** The view after Menu › Plan a shoot › Add positions › Same as last time: the map, holding the ask. */
function asked(): View {
  const ask = askPlanner('menu')
  const setup = setupFor(ask, MAP)
  expect(setup.mode).toBe('setup')
  return { mode: 'plan', ask: setup.mode === 'setup' ? setup.ask : null }
}

describe("the planner's selection and arming live only while the ask does", () => {
  it('reach the map while the view holds the ask', () => {
    const v = asked()
    expect(plannerOnMap(v)).toBe(true)
    expect(whilePlanning(v, 'p1', null)).toBe('p1')
    expect(whilePlanning(v, true, false)).toBe(true)
  })

  it('are gone from the map once the home has spent the ask', () => {
    const v = spent(asked())
    expect(plannerOnMap(v)).toBe(false)
    expect(whilePlanning(v, 'p1', null)).toBeNull()
    expect(whilePlanning(v, true, false)).toBe(false)
  })

  it('never reach the plain map, with no ask at all', () => {
    expect(whilePlanning(MAP, 'p1', null)).toBeNull()
    expect(whilePlanning(MAP, true, false)).toBe(false)
  })

  it('are what App hands the map: the selection, the selected position and the arming all go through whilePlanning', () => {
    const plan = app.slice(app.indexOf('<PlanMode'), app.indexOf('</ScreenBoundary>', app.indexOf('<PlanMode')))
    expect(plan.length).toBeGreaterThan(1000)
    expect(plan).toContain('selectedId={whilePlanning(view, selectedId, null)}')
    expect(plan).toContain('selected={whilePlanning(view, selected, null)}')
    expect(plan).toContain('placing={whilePlanning(view, placing, false)}')
    /* The bare props were the leak. */
    expect(plan).not.toMatch(/\n\s*selectedId=\{selectedId\}/)
    expect(plan).not.toMatch(/\n\s*selected=\{selected\}/)
    expect(plan).not.toMatch(/\n\s*placing=\{placing\}/)
  })
})
