import { afterEach, describe, expect, it } from 'vitest'
import { cancelUrlWrite, pendingUrl, pushUrl, replaceUrl, replaceUrlNow, resetUrlWrite, URL_WRITE_DEBOUNCE_MS, type UrlEnv } from '../src/lib/urlWrite.ts'
import { openPlanLink, readShareHash, shareLink, SHARE_PREFIX } from '../src/lib/planShare.ts'
import { weatherMapSearch } from '../src/core/weatherMapRoute.ts'
import type { Spot } from '../src/lib/spots.ts'
import { EMPTY_VENUE } from '../src/lib/venue.ts'

/*
 * SIMPLE-8d-0, 1: "Planner didn't load · SecurityError: Attempt to use
 * history.replaceState() more than 100 times per 10 seconds" (12 Dec, iPhone).
 * A fake history that refuses the way Safari does, a fake clock, and the
 * Weather map's address as its route effect builds it on every 10-min slot.
 */
function fakeSafari() {
  let now = 0
  let url = '/?layer=clouds&t=now'
  let state: unknown = { wmap: true }
  const stamps: number[] = []
  const timers: { at: number; fn: () => void; id: number }[] = []
  let nextId = 1
  const logs: string[] = []
  const write = (s: unknown, u: string) => {
    stamps.push(now)
    if (stamps.filter((t) => t > now - 10_000).length > 100) throw new DOMException('Attempt to use history.replaceState() more than 100 times per 10 seconds', 'SecurityError')
    url = u
    state = s
  }
  const env: UrlEnv = {
    history: {
      replaceState: (s: unknown, _t: string, u?: string | URL | null) => write(s, String(u)),
      pushState: (s: unknown, _t: string, u?: string | URL | null) => write(s, String(u)),
      get state() {
        return state
      },
    } as UrlEnv['history'],
    current: () => url,
    later: (fn, ms) => {
      const id = nextId++
      timers.push({ at: now + ms, fn, id })
      return id
    },
    cancel: (h) => {
      const i = timers.findIndex((t) => t.id === h)
      if (i >= 0) timers.splice(i, 1)
    },
    log: (m) => logs.push(m),
  }
  const advance = (ms: number) => {
    const end = now + ms
    for (;;) {
      timers.sort((a, b) => a.at - b.at)
      const t = timers[0]
      if (t === undefined || t.at > end) break
      timers.shift()
      now = t.at
      t.fn()
    }
    now = end
  }
  return { env, advance, writes: () => stamps.length, url: () => url, state: () => state, logs }
}

/* A 10 s drag across 3 days of the bar at 60 frames a second, the map panned under it: the address PlanMode's route effect asks for at each frame. */
const DAY0 = Date.UTC(2026, 11, 12, 12)
function dragFrames(): string[] {
  const out: string[] = []
  for (let f = 0; f < 600; f += 1) {
    const at = DAY0 + Math.round((f / 600) * 3 * 86_400_000)
    const slot = Math.round(at / 600_000) * 600_000
    out.push('/' + weatherMapSearch('', { layer: 'clouds', t: slot }))
  }
  return out
}

afterEach(() => resetUrlWrite())

describe('the address is written rarely (SIMPLE-8d-0, 1)', () => {
  it('the old way, one replaceState per slot, hits Safari’s limit within the drag (the fixture is the bug)', () => {
    const s = fakeSafari()
    let threw: unknown = null
    let last = s.url()
    try {
      for (const u of dragFrames()) {
        if (u !== last) s.env.history.replaceState(s.state(), '', u)
        last = u
        s.advance(1000 / 60)
      }
    } catch (e) {
      threw = e
    }
    expect((threw as DOMException | null)?.name).toBe('SecurityError')
  })

  it('a 10 s slider drag plus map pan makes fewer than 20 writes, and the address ends on the last slot', () => {
    const s = fakeSafari()
    const frames = dragFrames()
    for (const u of frames) {
      replaceUrl(u, undefined, s.env)
      s.advance(1000 / 60)
    }
    s.advance(URL_WRITE_DEBOUNCE_MS + 10)
    expect(s.writes()).toBeLessThan(20)
    expect(s.writes()).toBeGreaterThan(0)
    expect(s.url()).toBe(frames[frames.length - 1])
    /* The entry keeps its own state: the map's Back still knows it is the map's. */
    expect(s.state()).toEqual({ wmap: true })
    expect(s.logs).toEqual([])
  })

  it('waits at least 500 ms after the last change, and writes nothing when the drag comes back to where it began', () => {
    expect(URL_WRITE_DEBOUNCE_MS).toBeGreaterThanOrEqual(500)
    const s = fakeSafari()
    replaceUrl('/?layer=clouds&t=1765540800000', undefined, s.env)
    s.advance(400)
    expect(s.writes()).toBe(0)
    replaceUrl('/?layer=clouds&t=now', undefined, s.env)
    s.advance(URL_WRITE_DEBOUNCE_MS + 10)
    expect(s.writes()).toBe(0)
  })

  it('a push (real navigation) drops a replace still waiting, and so does a Back', () => {
    const s = fakeSafari()
    replaceUrl('/?layer=clouds&t=1765540800000', undefined, s.env)
    pushUrl('/settings', { page: 'settings' }, s.env)
    s.advance(URL_WRITE_DEBOUNCE_MS + 10)
    expect(s.url()).toBe('/settings')
    replaceUrl('/settings?x=1', undefined, s.env)
    cancelUrlWrite(s.env)
    expect(pendingUrl()).toBeNull()
    s.advance(URL_WRITE_DEBOUNCE_MS + 10)
    expect(s.url()).toBe('/settings')
  })

  it('a refused write never throws, is logged to Debug once, and the next write still goes', () => {
    const s = fakeSafari()
    for (let i = 0; i < 100; i += 1) s.env.history.replaceState(null, '', `/?n=${i}`)
    expect(() => replaceUrlNow('/?n=x', null, s.env)).not.toThrow()
    expect(() => pushUrl('/about', {}, s.env)).not.toThrow()
    expect(s.logs).toHaveLength(1)
    expect(s.logs[0]).toContain('SecurityError')
    s.advance(10_001)
    replaceUrlNow('/?n=after', null, s.env)
    expect(s.url()).toBe('/?n=after')
  })
})

const spot: Spot = {
  id: 'spot-1',
  name: 'Atlantic Park',
  savedAt: '2026-12-12T12:00:00.000Z',
  venue: { ...EMPTY_VENUE, latitude: '36.846580', longitude: '-75.976660', date: '2026-12-12', eventDescription: 'Atlantic Park surf' },
  kit: { bodyIds: ['a7iv'], lensIds: ['sony-70-200'], droneIds: [] } as unknown as Spot['kit'],
  positions: [],
  marks: [],
}

describe('the planner opens from a plan link (SIMPLE-8d-0, 1)', () => {
  it('opens the plan and clears the fragment', async () => {
    const s = fakeSafari()
    const hash = new URL(await shareLink('https://scoutngo.vercel.app/', spot)).hash
    expect(hash.startsWith(SHARE_PREFIX)).toBe(true)
    const plan = await openPlanLink(hash, () => replaceUrlNow('/', null, s.env))
    expect(plan?.name).toBe('Atlantic Park')
    expect(s.url()).toBe('/')
  })

  it('opens the plan even when Safari refuses the address write', async () => {
    const s = fakeSafari()
    for (let i = 0; i < 100; i += 1) s.env.history.replaceState(null, '', `/?n=${i}`)
    const hash = new URL(await shareLink('https://scoutngo.vercel.app/', spot)).hash
    const plan = await openPlanLink(hash, () => replaceUrlNow('/', null, s.env))
    expect(plan?.venue.latitude).toBe('36.846580')
    /* And a clear that throws on its own never stops it either. */
    const again = await openPlanLink(hash, () => {
      throw new DOMException('refused', 'SecurityError')
    })
    expect(again?.name).toBe('Atlantic Park')
  })

  it('round-trips: the link opens to the same plan', async () => {
    const link = await shareLink('https://scoutngo.vercel.app/', spot)
    const back = await readShareHash(new URL(link).hash)
    expect({ ...back, id: 'x' }).toEqual({ ...spot, id: 'x' })
    /* And a link made from what opened is the same link. */
    expect(await shareLink('https://scoutngo.vercel.app/', { ...back!, id: spot.id })).toBe(link)
  })
})
