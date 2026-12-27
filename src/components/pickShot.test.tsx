import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_KIT } from '../core/kit.ts'
import { addPick, type KitState } from '../core/kitPick.ts'
import { dayEvents } from '../core/shotMoments.ts'
import type { PlanMoment } from '../core/shootPlan.ts'
import { zonedTimeToUtc } from '../core/timezone.ts'

vi.mock('react-dom', async (orig) => ({ ...(await orig<object>()), createPortal: (node: unknown) => node }))
vi.stubGlobal('document', { body: {} })
const { PickShotPage } = await import('./PickShotPage.tsx')
const { KitSheet } = await import('./KitSheet.tsx')

/*
 * PLAN A SHOOT v2, 2 (plan2-12): Pick the shot, drawn. The clock is Tue 22
 * Dec 2026, 11:30 AM at the VB Pier, the Day sheet's day Wed 23. With Wed 23's
 * full moonrise picked, every chip on the page is on Wed 23 and the first
 * says the picked time; nothing says today.
 */
const TZ = 'America/New_York'
const PIER = { name: 'VB Pier', lat: 36.8436, lon: -75.9713 }
const NOW = zonedTimeToUtc('2026-12-22', '11:30', TZ)!
const WED: PlanMoment = { kind: 'full-moonrise', at: dayEvents('2026-12-23', PIER.lat, PIER.lon, TZ).moonrise!.getTime(), timeZone: TZ }
const EMPTY: KitState = { profile: DEFAULT_KIT, bag: { bodyIds: [], lensIds: [], droneIds: [], styleNotes: '' } }

const page = (picked: PlanMoment | null, kit: KitState = EMPTY) =>
  renderToStaticMarkup(
    <PickShotPage spot={PIER} facing={100} focusDate="2026-12-23" kit={kit} onKit={() => {}} onImportKit={() => ''} kitAsked={false} onKitAsked={() => {}} onPlan={() => {}} onBack={() => {}} onByHand={() => {}} picked={picked} clock={() => NOW} wx={null} />,
  )

describe('Pick the shot', () => {
  it('is titled with the spot and the Day sheet day, and lists the suggested moments, Wed 23 first', () => {
    const h = page(null)
    expect(h).toContain('>Pick the shot<')
    expect(h).toContain('VB Pier · from Wed 23')
    expect(h).toContain("What&#x27;s the shot")
    const days = [...h.matchAll(/data-moment="([^"]+)" data-day="([^"]+)"/g)].map((m) => [m[1], m[2]])
    expect(days.length).toBe(4)
    expect(days[0]).toEqual(['full-moonrise', '2026-12-23'])
    expect(h).toContain('rises NE over the ocean, 30 min before sunset')
    expect(h).toContain('99.8% lit')
  })

  it('has Other time · Line-up · See it first, the kit at the bottom with Edit, and no moment before a pick', () => {
    const h = page(null)
    for (const b of ['data-other-time', 'data-lineup', 'data-see-first', 'data-kit-edit']) expect(h).toContain(b)
    expect(h).toContain('Nothing in the bag')
    expect(h).toContain('Pick a moment to plan it.')
    expect(h).not.toContain('data-chips')
    expect(h).toMatch(/data-plan-it="true" disabled=""|disabled="" data-plan-it|data-plan-it[^>]*disabled/)
  })

  it('pick Wed 23: every chip shows Wed 23, the first at the picked time, and nothing is today', () => {
    const h = page(WED)
    const chipDays = [...h.matchAll(/data-chip-day="([^"]+)"/g)].map((m) => m[1])
    expect(chipDays.length).toBeGreaterThanOrEqual(3)
    expect(new Set(chipDays)).toEqual(new Set(['2026-12-23']))
    expect(h).toContain('Wed 23 · 4:22p')
    expect(h).toContain('Moonrise 4:22p NE')
    expect(h).toContain('Sunset 4:52p WSW')
    expect(h).toContain('data-picked="2026-12-23"')
    expect(h).not.toContain('Tue 22 ·')
    expect(h).toMatch(/aria-pressed="true" data-moment="full-moonrise" data-day="2026-12-23"/)
  })

  it('the kit line counts what is coming and leaves out a lens marked not packing', () => {
    let kit = addPick(EMPTY, 'body', 'sony-a7iv')
    kit = addPick(kit, 'lens', 'sony-fe-24-70-f2.8')
    kit = addPick(kit, 'lens', 'sony-fe-70-200-f2.8')
    kit = { ...kit, bag: { ...kit.bag, lensIds: ['sony-fe-24-70-f2.8'], styleNotes: 'wide and backlit' } }
    const h = page(null, kit)
    expect(h).toContain('1 camera · 1 lens')
    expect(h).toContain('How you shoot: wide and backlit')
  })
})

describe('the kit sheet', () => {
  it('asks what is coming, by kind, with the list, + Add, How you shoot and Import a kit file', () => {
    const kit = addPick(addPick(EMPTY, 'lens', 'canon-rf-24-70-f2.8'), 'lens', 'canon-rf-100-500')
    const notPacked = { ...kit, bag: { ...kit.bag, lensIds: ['canon-rf-24-70-f2.8'] } }
    const h = renderToStaticMarkup(<KitSheet state={notPacked} onChange={() => {}} onImport={() => ''} onClose={() => {}} intro="Add yours once." />)
    expect(h).toContain('What&#x27;s coming with you?')
    for (const k of ['body', 'lens', 'drone']) {
      expect(h).toContain(`data-pick-list="${k}"`)
      expect(h).toContain(`data-add-own="${k}"`)
    }
    expect(h).toContain('Canon RF 24-70mm f/2.8L')
    expect(h).toMatch(/aria-pressed="true" data-not-packing="canon-rf-100-500">Not packing/)
    expect(h).toMatch(/aria-pressed="false" data-not-packing="canon-rf-24-70-f2.8">Packing/)
    expect(h).toContain('How you shoot')
    expect(h).toContain('Import a kit file')
    expect(h).toContain('Saved on this phone')
    expect(h).toContain('data-kit-intro')
    expect(h).toContain('>Done<')
  })
  it('an empty kit closes with Not now', () => {
    const h = renderToStaticMarkup(<KitSheet state={EMPTY} onChange={() => {}} onImport={() => ''} onClose={() => {}} />)
    expect(h).toContain('>Not now<')
    expect(h).toContain('No lens yet')
  })
})
