import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { gridTiles } from '../src/core/bestSky.ts'
import { askBestSky, forgetBestSkyAsking, nextColorEvent } from '../src/lib/useBestSky.ts'

/*
 * ONE ASKING PER AREA AND EVENT (SIMPLE-8, 1.4; the 9 Dec "best sky" audit refused the parked Sky patch on
 * "14 questions for 7 tiles", and on page 2 and 3 read empty).
 *
 * The cause, as the audit walks it: Sky opens on Sunset at 4 PM and its Color card asks the grid for tonight's
 * sunset (7 tiles); the Sunrise tab's card asks for tomorrow's sunrise (7 more, another day in each question);
 * the card's door then opened Best Sky on the NEXT colour, so the page read a different answer from the card's.
 * Now the door opens the page on the card's own event, and the answer is held per area and event
 * (src/lib/useBestSky.ts askBestSky): card then page, each tile asked once.
 *
 * The empty pages: the card's compact map was a `.bsky__page`, and the Sky page stays under Color tonight, so
 * the audit counted 4 pages for 3 dots and read page 2 off the card. The compact map is no page now.
 */
const SPOT = { lat: 36.8435575, lon: -75.9713104 }
/* An hour before the 11 Nov sunset (4:57 PM EST): the audit's clock, inside the satellite's window. */
const NOW = new Date('2026-11-11T21:00:00Z')
const tiles = gridTiles(SPOT, 15)
const GRID = 'hourly=cloud_cover_low%2Ccloud_cover_mid%2Ccloud_cover_high%2Cwind_speed_500hPa'

let asked: string[] = []
beforeEach(() => {
  asked = []
  forgetBestSkyAsking()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  vi.stubGlobal('fetch', async (u: string | URL | Request) => {
    const href = String(u instanceof Request ? u.url : u)
    asked.push(href)
    if (!href.includes(GRID)) return new Response('', { status: 404 })
    const lat = new URL(href).searchParams.get('latitude') ?? ''
    const t = tiles.find((x) => x.points.map((p) => p.lat.toFixed(2)).join(',') === lat) ?? tiles[0]
    return new Response(readFileSync(`tests/data/bestsky-2026-11-11/tile-${t.spacing}-${t.south}-${t.west}.json`, 'utf8'), { headers: { 'content-type': 'application/json' } })
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
const grid = () => asked.filter((u) => u.includes(GRID))
const days = () => [...new Set(grid().map((u) => new URL(u).searchParams.get('start_date')))]

describe('the Color card and Color tonight share one asking', () => {
  it('card and page open together (both in flight): each tile asked once, one answer', async () => {
    const event = nextColorEvent(SPOT, NOW, 'sunset')!
    const [card, page] = await Promise.all([askBestSky(SPOT, 15, event), askBestSky(SPOT, 15, event)])
    expect(grid().length).toBe(tiles.length)
    expect(new Set(grid()).size).toBe(tiles.length)
    expect(page).toBe(card)
    expect(card.grid.length).toBeGreaterThan(0)
  })

  it('the page opened after the card asks nothing at all (grid, satellite, station)', async () => {
    const event = nextColorEvent(SPOT, NOW, 'sunset')!
    await askBestSky(SPOT, 15, event)
    const afterCard = asked.length
    expect(grid().length).toBe(tiles.length)
    await askBestSky(SPOT, 15, event)
    expect(asked.length).toBe(afterCard)
  })

  it('from the Sunrise tab: the card and the page it opens ask one day, 7 questions, where the next-colour page made it 14', async () => {
    const sunrise = nextColorEvent(SPOT, NOW, 'sunrise')!
    const next = nextColorEvent(SPOT, NOW)!
    expect(next.kind).toBe('sunset')
    /* Before: the card's tab's event, then the page on the next colour. */
    await askBestSky(SPOT, 15, sunrise)
    await askBestSky(SPOT, 15, next)
    console.log(`before: ${grid().length} grid questions for ${new Set(grid().map((u) => `${new URL(u).searchParams.get('latitude')}|${new URL(u).searchParams.get('longitude')}`)).size} tiles, days ${JSON.stringify(days())}`)
    expect(grid().length).toBe(2 * tiles.length)
    expect(days()).toEqual(['2026-11-12', '2026-11-11'])
    /* Now: the page opens on the card's event (src/App.tsx bestSkyKind → BestSkyPage only). */
    asked = []
    forgetBestSkyAsking()
    const { clearWeatherStore } = await import('../src/lib/weatherStore.ts')
    await clearWeatherStore()
    await askBestSky(SPOT, 15, sunrise)
    await askBestSky(SPOT, 15, nextColorEvent(SPOT, NOW, 'sunrise')!)
    console.log(`after: ${grid().length} grid questions, days ${JSON.stringify(days())}`)
    expect(grid().length).toBe(tiles.length)
    expect(days()).toEqual(['2026-11-12'])
  })

  it('a failed asking is not held: the next opening asks again', async () => {
    vi.stubGlobal('fetch', async (u: string | URL | Request) => {
      asked.push(String(u instanceof Request ? u.url : u))
      return new Response('', { status: 503 })
    })
    const event = nextColorEvent(SPOT, NOW, 'sunset')!
    expect((await askBestSky(SPOT, 15, event)).failed).toBe(true)
    const first = grid().length
    expect(first).toBe(tiles.length)
    const { clearWeatherStore } = await import('../src/lib/weatherStore.ts')
    await clearWeatherStore()
    await askBestSky(SPOT, 15, event)
    expect(grid().length).toBe(2 * first)
  })

  it('the wiring: the card opens Color tonight on its own tab, App hands that event to the page', () => {
    const sky = readFileSync('src/components/SkyPage.tsx', 'utf8')
    expect(sky).toMatch(/onOpen=\{onBestSky === undefined \? undefined : \(\) => onBestSky\(kind\)\}/)
    const app = readFileSync('src/App.tsx', 'utf8')
    expect(app).toMatch(/setBestSkyKind\(kind\)/)
    expect(app).toMatch(/only: bestSkyKind/)
    const page = readFileSync('src/components/BestSkyPage.tsx', 'utf8')
    expect(page).toMatch(/useBestSky\(venue, radius, now, saved, only\)/)
  })
  /* The compact map is no .bsky__page: src/components/skyGlassPage.test.tsx. */
})
