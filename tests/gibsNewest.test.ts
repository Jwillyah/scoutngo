import { afterEach, describe, expect, it, vi } from 'vitest'
import { forgetNewestGibs, newestGibsFrame, probeUrl } from '../src/lib/gibsNewest.ts'
import { snapToFrame } from '../src/lib/goesLayer.ts'
import { skySourceFor } from '../src/core/skyTime.ts'
import { sourceTag } from '../src/core/weatherMapV3.ts'
import { expectMiss, netEntries, watchNet } from '../src/lib/netLog.ts'

/*
 * SIMPLE-8d-0, 3: THE SATELLITE ASKS FOR A SLOT GIBS HAS PUBLISHED. Phone 12 Dec
 * 4:05 PM: ~25 failed GOES requests, the map blank navy with satellite in
 * scraps. Probed 14 Dec 22:21Z: the visible band's newest slot 21:40Z, the
 * infrared's 21:50Z, and 21:40Z missing from the infrared, so no fixed delay
 * is right. The slot is probed, newest first, until both bands answer.
 */
const TZ = 'America/New_York'
const NOW = new Date('2026-12-14T21:52:00Z') // 4:52 PM in Virginia Beach

/** GIBS as probed: 21:50Z not out yet, 21:40Z out on both bands. */
function gibs(published: readonly string[]) {
  const asked: string[] = []
  const f = (async (u: string) => {
    asked.push(u)
    return new Response('', { status: published.some((p) => u.includes(`/${p}/`)) ? 200 : 404 })
  }) as unknown as typeof fetch
  return { f, asked }
}

afterEach(() => {
  forgetNewestGibs()
  vi.unstubAllGlobals()
})

describe('the newest published slot', () => {
  it('with now not yet published the layer shows the previous slot, and the tag says "SATELLITE · 4:40p"', async () => {
    const g = gibs(['2026-12-14T21:40:00Z'])
    const published = await newestGibsFrame(NOW, g.f)
    expect(published?.toISOString()).toBe('2026-12-14T21:40:00.000Z')
    /* 21:50Z asked first, then 21:40Z on both bands; a z2 tile, nothing about the spot in it. */
    expect(g.asked[0]).toBe(probeUrl('visible', new Date('2026-12-14T21:50:00Z')))
    expect(g.asked.every((u) => u.endsWith('/2/1/1.png'))).toBe(true)
    const src = skySourceFor(NOW, NOW, snapToFrame, undefined, published)
    expect(src.kind === 'satellite' ? src.frameAt.toISOString() : null).toBe('2026-12-14T21:40:00.000Z')
    const tag = sourceTag({ layer: 'clouds', range: 'live', satellite: true, satelliteAt: src.kind === 'satellite' ? src.frameAt : null, timeZone: TZ })
    expect(tag).toMatchObject({ text: 'SATELLITE · 4:40p', kind: 'live' })
    /* SIMPLE-8d-1d 4: the tag carries the frame's own time, which the big time says. */
    expect(tag.frameAt).toBe(Date.parse('2026-12-14T21:40:00Z'))
  })

  it('a slot only one band has is skipped: both bands must answer', async () => {
    /* 14 Dec: infrared had 21:50Z, visible did not; both had 21:30Z. */
    const g = gibs(['GOES-East_ABI_Band13_Clean_Infrared/default/2026-12-14T21:50:00Z', '2026-12-14T21:30:00Z'])
    expect((await newestGibsFrame(NOW, g.f))?.toISOString()).toBe('2026-12-14T21:30:00.000Z')
  })

  it('is held for 5 minutes: a second ask inside them asks nothing', async () => {
    const g = gibs(['2026-12-14T21:50:00Z'])
    await newestGibsFrame(NOW, g.f)
    const n = g.asked.length
    await newestGibsFrame(new Date(NOW.getTime() + 4 * 60_000), g.f)
    expect(g.asked.length).toBe(n)
    await newestGibsFrame(new Date(NOW.getTime() + 6 * 60_000), g.f)
    expect(g.asked.length).toBeGreaterThan(n)
  })
})

describe('Requests that failed', () => {
  it("a zoom's cancelled tiles (AbortError) and the probe's expected misses are not failures; a real 404 still is", async () => {
    const kept: string[] = []
    const answers: Record<string, () => Promise<Response>> = {
      'https://gibs.earthdata.nasa.gov/wmts/a.png': async () => {
        throw new DOMException('cancelled', 'AbortError')
      },
      'https://gibs.earthdata.nasa.gov/wmts/probe.png': async () => new Response('', { status: 404 }),
      'https://gibs.earthdata.nasa.gov/wmts/real.png': async () => new Response('', { status: 404 }),
    }
    const win = Object.assign(new EventTarget(), { fetch: (u: string) => answers[u](), location: { origin: 'https://scoutngo.com' } })
    vi.stubGlobal('window', win)
    vi.stubGlobal('location', win.location)
    vi.stubGlobal('navigator', { onLine: true, serviceWorker: { controller: {} } })
    vi.stubGlobal('performance', { now: () => 0 })
    vi.stubGlobal('localStorage', { getItem: () => (kept.length === 0 ? null : JSON.stringify(kept.map((p) => ({ at: 0, host: 'gibs', path: p, status: 404, online: true })))), setItem: (_k: string, v: string) => kept.splice(0, kept.length, ...JSON.parse(v).map((e: { path: string }) => e.path)), removeItem: () => undefined })
    watchNet()
    expectMiss('https://gibs.earthdata.nasa.gov/wmts/probe.png')
    for (const u of Object.keys(answers)) await win.fetch(u).catch(() => null)
    expect(netEntries().map((e) => e.kind)).toEqual(['abort', 'http', 'http'])
    expect(kept).toEqual(['/wmts/real.png'])
  })
})
