import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { SKY_GLASS_PAGE } from '../config/flags.ts'
import { lightBar } from '../core/skyLightBar.ts'
import { darkOf, nightHead } from '../core/skyNightHead.ts'
import type { LightSegment } from '../core/skyPage.ts'

/*
 * SIMPLE-7, S2.10: THE SKY PAGE = mockups sky_A.png (Sunset / Sunrise) and
 * sky_night_A.png (Night), in the Sky Glass style. Static markup with no
 * forecast, no station and no kept Color tonight answer: the page must still
 * be in the mockup's order, every unknown a dash or plain words, never an
 * invented number. More details' contents: tests/skyGlassMore.test.ts.
 */
vi.mock('react-dom', async (orig) => ({ ...(await orig<object>()), createPortal: (node: unknown) => node }))
vi.stubGlobal('document', { body: {} })
vi.mock('../lib/useBriefing.ts', () => ({ useBriefing: () => ({ wx: null, facing: null, status: 'loading', drama: null }), satFor: () => null, gapClosingAt: () => null }))
vi.mock('../lib/useStationNow.ts', () => ({ useStationNow: () => null, stationNowAnswered: () => false }))
vi.mock('../lib/useSkyCalls.ts', () => ({ useSkyCalls: () => ({ sunset: null, sunrise: null, now: null }), skyPlace: () => 'here' }))
vi.mock('../lib/useFogRain.ts', () => ({ useFogRain: () => ({ fog: null }) }))
vi.mock('../lib/useLiveSky.ts', () => ({ useLiveSky: () => null }))
vi.mock('../lib/bestSkyKept.ts', () => ({ useKeptBestSky: () => ({ event: null, ranked: [], here: null }), useKeptBestSkyFull: () => null }))
const { SkyPage } = await import('./SkyPage.tsx')

/* 7 Dec 2026, 4:44 PM EST, near Norfolk: the mockup's own minute. */
const NOW = new Date(Date.UTC(2026, 11, 7, 21, 44))
const page = (initialTab: 'now' | 'sunrise' | 'sunset' | 'night') =>
  renderToStaticMarkup(<SkyPage venue={{ lat: 36.85, lon: -76.29 }} placeName="Norfolk" timeZone="America/New_York" now={NOW} onBack={() => {}} onCalendar={() => {}} onBestSky={() => {}} onViewfinder={() => {}} initialTab={initialTab} />)
const order = (html: string, marks: string[]) => {
  const at = marks.map((m) => html.indexOf(m))
  marks.forEach((m, i) => expect(at[i], m).toBeGreaterThan(-1))
  for (let i = 1; i < at.length; i += 1) expect(at[i], `${marks[i - 1]} before ${marks[i]}`).toBeGreaterThan(at[i - 1])
}
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('Sky › Sunset and Sunrise (mockup sky_A.png)', () => {
  it('the flag is on', () => expect(SKY_GLASS_PAGE).toBe(true))
  for (const tab of ['sunset', 'sunrise'] as const) {
    it(`${tab}: the call, Color tonight, The light, the tiles, then More details; the drawn sky behind`, () => {
      const html = page(tab)
      expect(html).toContain('class="skyglass"')
      order(html, ['tipage__hero', 'data-color-card', 'data-light-bar', 'data-sky-tile="why"', 'data-sky-tile="moon"', 'data-sky-tile="cams"', 'tipage__more'])
      /* The light rows and the drawing are not on the page until More details opens. */
      expect(html).not.toMatch(/data-sky-scene|data-sky-more/)
      expect(html).not.toMatch(/>Golden<|>Blue hour</)
      /*
       * SIMPLE-8, 1.4 and 4.4: nothing kept from Color tonight, and still the map: the card reads the area itself
       * (it was the sentence "Where the color shows nearby, on the map: …", data-color-card="door"). Reading, it
       * names no spot, word or time it was not given.
       */
      expect(html).toContain('data-color-card="loading"')
      expect(html).toContain('bsky__map')
      /* SIMPLE-8, 1.4: the card's compact map is no page of Color tonight's (the Sky page stays under it: the best sky audit read "4 pages for 3 dots"). */
      expect(html).toContain('data-color-map')
      expect(html).not.toContain('bsky__page')
      expect(html).toContain('Reading the cloud over the area')
      expect(text(html)).not.toMatch(/Where the color shows nearby|read when you open it/)
      expect(html).not.toContain('data-color-best')
      expect(html).toContain('data-color-open')
      /* The light is the sun's alone: with no call it still has its four times (suncalc), and the moon its tile. */
      expect(html).toContain(`data-light-tick="${tab}"`)
      expect(text(html)).toMatch(/Moon \d+% · (up|down)/)
    })
  }
  it('no forecast: no peak, no step, no invented number; no Call today tile until two calls are kept (SIMPLE-8, 1.4)', () => {
    const html = page('sunset')
    const t = text(html)
    expect(t).not.toMatch(/Peak ~/)
    expect(t).not.toMatch(/\b0 (ft|mi|min|kt)\b|NaN|undefined/)
    expect(html).not.toContain('data-sky-tile="call"')
    expect(t).not.toMatch(/no earlier call kept on this phone/)
    expect(t).not.toMatch(/\bclear\b|\bsafe\b/i)
  })
})

describe('Sky › Night (mockup sky_night_A.png)', () => {
  it('one computed answer, the next moment, the two weeks, then Dark nights · Meteors · Milky Way · Full moon', () => {
    const html = page('night')
    order(html, ['data-night-head', 'Next moment', 'snight__strip', 'data-sky-tile="dark"', 'data-sky-tile="meteors"', 'data-sky-tile="milkyway"', 'data-sky-tile="full"'])
    const t = text(html)
    expect(t).toMatch(/(Darkest sky|Dark sky|Moonlit sky|Bright moon)/)
    expect(t).not.toMatch(/\bclear\b|\bsafe\b|NaN|undefined/i)
  })
  it('the words come from the moon and the sun only', () => {
    const clock = (d: Date) => d.toISOString().slice(11, 16)
    const rows = { darkest: { from: '2026-12-07', to: '2026-12-11', newMoon: new Date(0) } } as never
    const newMoon = { lit: 0.01, waxing: true, up: false, rise: null, set: null }
    expect(nightHead({ tonight: newMoon, rows } as never, '2026-12-08', new Date(Date.UTC(2026, 11, 8, 23, 15)), clock)).toEqual({ word: 'Darkest sky', line: 'New moon · dark after 23:15' })
    expect(nightHead({ tonight: { ...newMoon, lit: 0.99, up: true }, rows } as never, '2026-12-24', 'now', clock).word).toBe('Bright moon')
    expect(nightHead({ tonight: { ...newMoon, lit: 0.5 }, rows } as never, '2026-12-17', null, clock).line).toBe('Moon 50% lit · never fully dark tonight')
    const night = new Date(Date.UTC(2026, 11, 7, 23, 15))
    const nightEnd = new Date(Date.UTC(2026, 11, 7, 10, 30))
    expect(darkOf(new Date(Date.UTC(2026, 11, 7, 21, 0)), { night, nightEnd })).toBe(night)
    expect(darkOf(new Date(Date.UTC(2026, 11, 8, 1, 0)), { night, nightEnd })).toBe('now')
    expect(darkOf(new Date(Date.UTC(2026, 11, 7, 6, 0)), { night, nightEnd })).toBe('now')
    expect(darkOf(new Date(), {})).toBeNull()
  })
})

describe('Sky › Now', () => {
  it('the same glass; "Rare light" only when it fires', () => {
    const html = page('now')
    expect(html).toContain('class="skyglass"')
    expect(text(html)).not.toMatch(/Rare light/)
    order(html, ['tipage__hero', '>Clouds<', '>Moving<', '>Next<'])
  })
})

describe('The light (src/core/skyLightBar.ts)', () => {
  const t = (h: number, m: number) => new Date(Date.UTC(2026, 11, 7, h, m))
  const segs: LightSegment[] = [
    { key: 'golden', label: 'golden', from: t(21, 9), to: t(21, 47) },
    { key: 'color', label: 'color', from: t(21, 47), to: t(22, 8) },
    { key: 'blue', label: 'blue', from: t(22, 8), to: t(22, 19) },
    { key: 'dark', label: 'dark', from: t(22, 19), to: t(22, 49) },
  ]
  it('golden → sunset → blue → dark, from the sun times only; the peak marked when it is on the bar', () => {
    const b = lightBar('sunset', t(21, 47), segs, t(21, 55))!
    expect(b.ticks.map((x) => x.label)).toEqual(['golden', 'sunset', 'blue', 'dark'])
    expect(b.ticks.map((x) => x.at.getTime())).toEqual([t(21, 9), t(21, 47), t(22, 8), t(22, 19)].map((d) => d.getTime()))
    expect(b.ticks[0].x).toBe(0)
    expect(b.ticks[3].x).toBe(1)
    expect(b.peak?.at.getTime()).toBe(t(21, 55).getTime())
    expect(lightBar('sunset', t(21, 47), segs, t(23, 0))?.peak).toBeNull()
    expect(lightBar('sunset', t(21, 47), segs, null)?.peak).toBeNull()
  })
  it('a time not known is left off, never guessed; too few, no bar', () => {
    const b = lightBar('sunset', t(21, 47), segs.filter((s) => s.key !== 'dark'), null)!
    expect(b.ticks.map((x) => x.label)).toEqual(['golden', 'sunset', 'blue'])
    expect(lightBar('sunset', t(21, 47), [segs[1]], null)).toBeNull()
  })
})
