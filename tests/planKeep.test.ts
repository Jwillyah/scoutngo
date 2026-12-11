import { describe, expect, it, vi } from 'vitest'
import { lastPlansBackup, markBackedUp, markPlansBackedUp, markPlansReminded, PLANS_LAST_BACKUP, plansNudge } from '../src/lib/backup.ts'
import { calendarLink, readShareHash, shareLink, shareLinkFits, SHARE_LINK_MAX } from '../src/lib/planShare.ts'
import { afterPlanSaved, backUpPlans, HOME_SCREEN_HINT, HOME_SCREEN_HINT_KEY, mergePlans, planIcs, plansFileText, readPlansFile, restoreWords } from '../src/lib/planKeep.ts'
import { SPOTS_STORAGE_KEY, type Spot } from '../src/lib/spots.ts'
import type { CameraPosition } from '../src/lib/plan.ts'
import { EMPTY_VENUE } from '../src/lib/venue.ts'
import { shootDayIcs } from '../src/core/shootIcs.ts'

/* SIMPLE-8b 1.5: saved plans kept safe with what the phone and the person own; nothing on a server. */
function memory(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init))
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    map: m,
  }
}

const venue = { ...EMPTY_VENUE, latitude: '36.846580', longitude: '-75.976660', date: '2026-10-25', startTime: '17:00', endTime: '18:30', eventDescription: 'Atlantic Park surf' }
const plan = (id: string, savedAt: string, name = id): Spot => ({
  id,
  name,
  savedAt,
  venue,
  kit: { bodyIds: ['a7iv'], lensIds: ['sony-70-200'], droneIds: [], styleNotes: '' },
  positions: [],
  marks: [],
})

describe('1: the first saved plan', () => {
  it('asks the browser to keep the storage and says once, in a tab, to add the app to the Home Screen', () => {
    const store = memory()
    const persist = vi.fn(() => Promise.resolve(true))
    expect(afterPlanSaved(store, false, persist)).toBe(HOME_SCREEN_HINT)
    expect(HOME_SCREEN_HINT).toBe('Add ScoutNGo to your Home Screen so your plans stay put.')
    expect(persist).toHaveBeenCalledTimes(1)
    /* Once: the second save says nothing and does not ask again. */
    expect(afterPlanSaved(store, false, persist)).toBeNull()
    expect(persist).toHaveBeenCalledTimes(1)
  })

  it('in the installed app it asks to keep the storage but shows no line', () => {
    const persist = vi.fn()
    expect(afterPlanSaved(memory(), true, persist)).toBeNull()
    expect(persist).toHaveBeenCalledTimes(1)
  })

  it('a phone that saw it before (the mark kept) is not told again', () => {
    expect(afterPlanSaved(memory({ [HOME_SCREEN_HINT_KEY]: '2026-12-01T00:00:00Z' }), false, () => undefined)).toBeNull()
  })
})

describe('2: Back up plans and Restore', () => {
  const mine = [plan('spot-a', '2026-12-01T10:00:00.000Z', 'Rudee Inlet'), plan('spot-b', '2026-12-02T10:00:00.000Z', 'Chic’s Beach')]

  it('round trip: the file the backup writes reads back to the same plans', async () => {
    let written = ''
    let name = ''
    const store = memory()
    const now = new Date('2026-12-10T15:00:00Z')
    const r = await backUpPlans(mine, {}, (text, n) => {
      written = text
      name = n
    }, store, now)
    /* No share sheet for files here: downloaded, and remembered as backed up. */
    expect(r).toBe('saved')
    expect(name).toBe('scoutngo-plans-2026-12-10.json')
    expect(store.map.get(PLANS_LAST_BACKUP)).toBe(now.toISOString())
    const parsed = JSON.parse(written) as { format: string; version: number }
    /* Schema-versioned: the one ScoutNGo file (src/lib/scoutFile.ts). */
    expect(parsed.format).toBe('scoutngo')
    expect(typeof parsed.version).toBe('number')
    const back = readPlansFile(written)
    expect(back.ok).toBe(true)
    if (back.ok) expect(back.spots).toEqual(mine)
  })

  it('goes through the share sheet as one .json file where the phone can share files', async () => {
    const share = vi.fn((_d: ShareData) => Promise.resolve())
    const save = vi.fn()
    const store = memory()
    const r = await backUpPlans(mine, { share, canShare: () => true }, save, store)
    expect(r).toBe('shared')
    expect(save).not.toHaveBeenCalled()
    const files = share.mock.calls[0][0].files ?? []
    expect(files).toHaveLength(1)
    expect(files[0].name).toMatch(/^scoutngo-plans-\d{4}-\d{2}-\d{2}\.json$/)
    expect(files[0].type).toBe('application/json')
    expect(store.map.has(PLANS_LAST_BACKUP)).toBe(true)
  })

  it('a cancelled share sheet is not a backup', async () => {
    const abort = Object.assign(new Error('cancelled'), { name: 'AbortError' })
    const store = memory()
    const r = await backUpPlans(mine, { share: () => Promise.reject(abort), canShare: () => true }, vi.fn(), store)
    expect(r).toBe('cancelled')
    expect(store.map.has(PLANS_LAST_BACKUP)).toBe(false)
  })

  it('restore merges: new ids are added, one per id, the newer save wins, yours stay', () => {
    const file = [
      plan('spot-a', '2026-12-05T10:00:00.000Z', 'Rudee Inlet, later'),
      plan('spot-b', '2026-11-01T10:00:00.000Z', 'Chic’s Beach, older'),
      plan('spot-c', '2026-12-03T10:00:00.000Z', 'Sandbridge'),
      plan('spot-c', '2026-12-04T10:00:00.000Z', 'Sandbridge, twice in the file'),
    ]
    const m = mergePlans(mine, file)
    const byId = new Map(m.spots.map((s) => [s.id, s.name]))
    expect(m.spots).toHaveLength(3)
    expect(byId.get('spot-a')).toBe('Rudee Inlet, later')
    expect(byId.get('spot-b')).toBe('Chic’s Beach')
    expect(byId.get('spot-c')).toBe('Sandbridge, twice in the file')
    expect([m.added, m.updated, m.kept]).toEqual([1, 1, 1])
    expect(restoreWords(m)).toBe('Plans restored: 1 added, 1 updated, 1 already here.')
  })

  it('restoring the same backup twice changes nothing', () => {
    const once = mergePlans(mine, mine)
    expect(once.spots).toEqual(mergePlans([], mine).spots)
    expect([once.added, once.updated, once.kept]).toEqual([0, 0, 2])
  })

  it('a bad file is refused with a reason, and nothing is merged', () => {
    for (const [text, reason] of [
      ['not json at all', 'That file is not valid JSON.'],
      ['{"hello":1}', 'That is not a ScoutNGo file.'],
      [JSON.stringify({ format: 'scoutngo', version: 99, spots: [plan('x', '2026-12-01T00:00:00Z')] }), 'That file was written by a newer ScoutNGo. Update the app and try again.'],
      [JSON.stringify({ format: 'scoutngo', version: 2, exportedAt: '', units: { wind: 'kt', distance: 'ft' } }), 'That file has no plans in it.'],
    ] as const) {
      const r = readPlansFile(text)
      expect(r.ok).toBe(false)
      if (!r.ok) expect(r.reason).toBe(reason)
    }
  })

  it('a file with one damaged plan restores the rest and counts the one left out', () => {
    const text = JSON.stringify({ format: 'scoutngo', version: 2, exportedAt: '', spots: [plan('spot-z', '2026-12-01T00:00:00Z'), { name: 'no id' }] })
    const r = readPlansFile(text)
    expect(r.ok && r.spots.length === 1 && r.skipped === 1).toBe(true)
    expect(restoreWords(mergePlans([], r.ok ? r.spots : []), 1)).toBe('Plans restored: 1 added; 1 unreadable, left out.')
  })

  it('the plans file is the same file the spots list and the single plan read', () => {
    expect(readPlansFile(plansFileText(mine)).ok).toBe(true)
    const one = JSON.stringify({ format: 'scoutngo', version: 2, exportedAt: '', plan: mine[0] })
    const r = readPlansFile(one)
    expect(r.ok && r.spots[0].name).toBe('Rudee Inlet')
  })
})

/* A plan as heavy as a day's real plan: twelve positions, each with the model's words, and twenty marks. */
const heavy: Spot = {
  ...plan('spot-h', '2026-12-10T10:00:00.000Z', 'Atlantic Park, the whole festival'),
  positions: Array.from({ length: 12 }, (_, i): CameraPosition => ({
    id: `pos-${i}`,
    number: i + 1,
    at: { lat: 36.8465 + i * 0.0003, lon: -75.9766 - i * 0.0002 },
    lensId: 'sony-70-200',
    focalLength: 135,
    shot: 'Wide of the main stage with the crowd and the ocean behind, sun low on the left',
    risk: 'The boardwalk rail crosses the lower third; step up on the bench',
    angleRationale: 'Back-light on the surf spray and the stage lights both read from here',
    coversShot: null,
    platform: i % 3 === 0 ? 'air' : 'ground',
    shotType: 'framed',
    yawDegrees: 0,
    altitudeFeet: i % 3 === 0 ? 200 : 0,
    moved: true,
    origin: 'manual',
  })) as CameraPosition[],
  marks: Array.from({ length: 20 }, (_, i) => ({
    id: `mark-${i}`,
    kind: 'wire',
    shape: { type: 'line', points: [{ lat: 36.846 + i * 0.0001, lon: -75.976 }, { lat: 36.847, lon: -75.977 + i * 0.0001 }] },
    heightMeters: 9,
    foliage: 'none',
    source: 'user',
    confirmed: true,
    note: 'Power line along the street',
  })) as unknown as Spot['marks'],
}

describe('3: the plan as a link', () => {
  it('keeps the spot, the time, the lens and the positions, and opens to the same plan', async () => {
    const back = await readShareHash(new URL(await shareLink('https://scoutngo.vercel.app/', heavy)).hash)
    expect(back?.venue.latitude).toBe(heavy.venue.latitude)
    expect([back?.venue.date, back?.venue.startTime, back?.venue.endTime]).toEqual(['2026-10-25', '17:00', '18:30'])
    expect(back?.kit.lensIds).toEqual(['sony-70-200'])
    expect(back?.positions).toEqual(heavy.positions)
    expect(back?.marks).toEqual(heavy.marks)
  })

  it('a heavy plan still fits the bound, and the bound is enforced', async () => {
    const light = await shareLink('https://scoutngo.vercel.app/', plan('spot-l', '2026-12-10T10:00:00.000Z', 'Rudee Inlet'))
    const full = await shareLink('https://scoutngo.vercel.app/', heavy)
    /* Printed: the evidence for SHARE_LINK_MAX. */
    console.info(`share link: a plain plan ${light.length} chars, 12 positions + 20 marks ${full.length} chars, bound ${SHARE_LINK_MAX}`)
    expect(shareLinkFits(light)).toBe(true)
    expect(shareLinkFits(full)).toBe(true)
    expect(shareLinkFits('x'.repeat(SHARE_LINK_MAX + 1))).toBe(false)
  })
})

describe('4: the plan in your own calendar', () => {
  it('is the shoot day .ics with the share link in the notes', async () => {
    const link = await shareLink('https://scoutngo.vercel.app/', heavy)
    const ics = planIcs(heavy, link, new Date('2026-12-10T12:00:00Z'))
    expect(ics).not.toBeNull()
    if (ics === null) return
    expect(ics.filename).toBe('scoutngo-shoot-2026-10-25.ics')
    /* Unfolded, the link is whole in the event: the URL property and the notes. */
    const unfolded = ics.text.replace(/\r\n /g, '')
    expect(unfolded).toContain(`URL:${link}`)
    expect(unfolded).toContain(`\\nOpen the plan: ${link}`)
    expect(unfolded).toContain('DTSTART:20261025T210000Z')
    expect(unfolded).toContain('SUMMARY:Shoot: Atlantic Park\\, the whole festival')
    /* Every physical line within 75 octets (RFC 5545), the link folded rather than cut. */
    for (const line of ics.text.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
  })

  /*
   * SIMPLE-8c, 0 (decided 11 Dec): "The planner's own 'Add to calendar, with alarms' carries the plan link
   * too (same as Saved › This plan)". Before, PlanMode's button called shootDayIcs with no link.
   */
  it('the planner\'s own "Add to calendar, with alarms" carries the same link as Saved › This plan', async () => {
    const link = await calendarLink('https://scoutngo.vercel.app/', heavy)
    expect(link).toBe(await shareLink('https://scoutngo.vercel.app/', heavy))
    expect(await calendarLink('https://scoutngo.vercel.app/', null)).toBeNull()
    const ics = shootDayIcs({ name: 'Atlantic Park', lat: 36.8466, lon: -75.9767, start: new Date('2026-10-25T21:00:00Z'), end: new Date('2026-10-25T22:30:00Z'), stamp: new Date('2026-12-10T12:00:00Z'), uid: 'x', link }).replace(/\r\n /g, '')
    expect(ics).toContain(`URL:${link}`)
    const { readFileSync } = await import('node:fs')
    const planMode = readFileSync('src/components/PlanMode.tsx', 'utf8')
    const button = planMode.slice(planMode.indexOf('className="btn btn--small plan__ics"'), planMode.indexOf('Add to calendar, with alarms'))
    expect(button).toContain('calendarLink(window.location.href, planToSave?.() ?? null)')
    expect(button).toMatch(/shootDayIcs\(\{[\s\S]*?\n\s*link,\n\s*\}\)/)
    expect(readFileSync('src/App.tsx', 'utf8')).toMatch(/<PlanMode[\s\S]*planToSave=\{currentPlan\}/)
    /* Both doors make the link one way. */
    expect(readFileSync('src/components/SpotsPanel.tsx', 'utf8')).toContain('await calendarLink(window.location.href, plan)')
  })

  it('a plan with no date yet has no calendar entry', () => {
    expect(planIcs({ ...heavy, venue: { ...venue, date: '' } }, null)).toBeNull()
  })
})

describe('5: the quiet nudge', () => {
  const now = Date.parse('2026-12-10T12:00:00Z')
  const day = 86_400_000
  /* A plan has positions placed; a ☆ spot (the home's star, venue only) has none. */
  const placed = (id: string): Spot => ({ ...plan(id, '2026-12-01T00:00:00Z'), positions: heavy.positions.slice(0, 1) })
  const starredSpot = (id: string): Spot => plan(id, '2026-12-01T00:00:00Z')
  const spots = (n: number, stars = 0) => ({ [SPOTS_STORAGE_KEY]: JSON.stringify([...Array.from({ length: n }, (_, i) => placed(`s${i}`)), ...Array.from({ length: stars }, (_, i) => starredSpot(`star${i}`))]) })

  it('five plans and no backup ever: "5 plans only on this phone"', () => {
    expect(plansNudge(memory(spots(4)), now)).toBeNull()
    expect(plansNudge(memory(spots(5)), now)).toBe('5 plans only on this phone')
    expect(plansNudge(memory(spots(7)), now)).toBe('7 plans only on this phone')
  })

  /* SIMPLE-8c, 0 (decided 11 Dec): "counts saved PLANS only, not starred spots". Before, 5 ☆ spots and no plan said "5 plans only on this phone". */
  it('counts the plans only, never the ☆ spots kept in the same list', () => {
    expect(plansNudge(memory(spots(0, 5)), now)).toBeNull()
    expect(plansNudge(memory(spots(4, 3)), now)).toBeNull()
    expect(plansNudge(memory(spots(5, 3)), now)).toBe('5 plans only on this phone')
  })

  it('a backup of the plans, or a full backup, in the last 30 days quiets it', () => {
    const plansOnly = memory(spots(5))
    markPlansBackedUp(plansOnly, new Date(now - 10 * day))
    expect(plansNudge(plansOnly, now)).toBeNull()
    const full = memory(spots(5))
    markBackedUp(full, new Date(now - 29 * day))
    expect(plansNudge(full, now)).toBeNull()
    expect(lastPlansBackup(full)?.getTime()).toBe(now - 29 * day)
    const old = memory(spots(5))
    markPlansBackedUp(old, new Date(now - 31 * day))
    expect(plansNudge(old, now)).toBe('5 plans only on this phone')
  })

  it('Not now hides it for 30 days', () => {
    const store = memory(spots(6))
    markPlansReminded(store, new Date(now - 20 * day))
    expect(plansNudge(store, now)).toBeNull()
    markPlansReminded(store, new Date(now - 31 * day))
    expect(plansNudge(store, now)).toBe('6 plans only on this phone')
  })
})

describe("the planner's own download is not grown by the plans' keeping", () => {
  /*
   * 10 Dec gate: with PlansSection and planKeep imported directly by SettingsPage and SpotsPanel, the
   * planner chunk took planKeep (and the offline packs' code moved in with it), and the gesture audit's
   * "slow drag from half (84 px) landed full, not half" came up on that build only. Both load on demand.
   */
  it('SettingsPage and SpotsPanel import them only on demand', async () => {
    const { readFileSync } = await import('node:fs')
    const settings = readFileSync('src/components/SettingsPage.tsx', 'utf8')
    const spots = readFileSync('src/components/SpotsPanel.tsx', 'utf8')
    expect(settings).not.toMatch(/^import \{[^}]*PlansSection[^}]*\} from '.\/PlansSection.tsx'/m)
    expect(settings).toContain("lazy(() => import('./PlansSection.tsx')")
    expect(spots).not.toMatch(/^import [^\n]*from '..\/lib\/planKeep.ts'/m)
    expect(spots).toContain("import('../lib/planKeep.ts')")
  })
})
