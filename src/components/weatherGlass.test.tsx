import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { WEATHER_AVERAGES_TILE, WEATHER_GLASS, WEATHER_HERO_SPOT, WEATHER_HOUR_HEADLINE } from '../config/flags.ts'
import { weatherDoor } from '../lib/weatherDoor.ts'
import { GLASS_TILE_OPENS, GLASS_TILES } from '../core/weatherGlass.ts'

/*
 * SIMPLE-7, W1: THE WEATHER PAGE IS SKY GLASS. Static markup (no forecast
 * has answered: every number is a dash, and the words say the forecast did
 * not say). The Weather tile's door from any persona's home lands on this
 * page; the fog door and an hour of the strip still land on the one page
 * behind the flag; no tile opens the planner; no ad or upsell anywhere.
 */
vi.mock('react-dom', async (orig) => ({ ...(await orig<object>()), createPortal: (node: unknown) => node }))
vi.stubGlobal('document', { body: {} })
vi.mock('../lib/useFogRain.ts', () => ({ useFogRain: () => ({ fog: null, fogAt: () => null, fogHigh: () => null, rain: null, rainLine: null, settled: true }) }))
vi.mock('../lib/blendData.ts', () => ({ useBlend: () => ({ state: null, reason: null }) }))
vi.mock('../lib/stormData.ts', () => ({ useNowcast: () => null }))
vi.mock('../lib/useStationObs.ts', () => ({ useStationObs: () => null }))
vi.mock('../lib/useLiveSky.ts', () => ({ useLiveSky: () => null }))
vi.mock('./RadarStrip.tsx', () => ({ RadarStrip: () => <div className="rstrip" /> }))
vi.mock('./MarineLine.tsx', () => ({ MarineLine: () => null }))
const { WeatherPage } = await import('./WeatherPage.tsx')
const { WindCompass, PressureGauge, COMPASS_HUB } = await import('./WeatherGlass.tsx')
/* SIMPLE-8, 3.1: nothing known, the Rain and Precipitation tiles are not drawn (never "— · the forecast did not say" for them). */
const SHOWN_EMPTY = GLASS_TILES.filter((k) => k !== 'rain' && k !== 'precip')

/* tests/noUpsell.test.ts's own rule. */
const UPSELL = /\b(?:upgrade|unlock|premium)|\bads?\b/i
const NOW = new Date(Date.UTC(2026, 11, 7, 17, 5))
const UNITS = { temperature: 'F', wind: 'mph', distance: 'ft', clock: 12 } as never
const page = (o: { focus?: 'fog' | null; at?: number | null; layout?: 'page' | 'home' } = {}) =>
  renderToStaticMarkup(<WeatherPage venue={{ lat: 36.85, lon: -75.98 }} placeName="Virginia Beach" timeZone="America/New_York" units={UNITS} now={NOW} onBack={() => {}} onRadar={() => {}} {...o} />)

describe('the Weather page is Sky Glass (W1)', () => {
  it('the flag is on', () => {
    expect(WEATHER_GLASS).toBe(true)
  })
  it('the Weather tile from any persona (the door "home-tile", and the menu) lands on it', () => {
    for (const door of ['home-tile', 'menu', 'event'] as const) {
      const l = weatherDoor(door)
      const h = page({ at: l.at, focus: l.focus })
      expect(h, door).toContain('data-sky-glass=')
      expect(h, door).toContain('class="dpage ppage wpage wpage--one wglass')
    }
  })
  it('in the mockup’s order: the spot, the temperature, the summary and 48 hours, the 7 days, the radar, the tiles, the promise', () => {
    const h = page()
    const at = (n: string) => {
      const i = h.indexOf(n)
      expect(i, n).toBeGreaterThanOrEqual(0)
      return i
    }
    /* SIMPLE-8b, 1.11: the header names the spot ("Virginia Beach · now"); the hero no longer says it again. */
    expect(h).not.toContain('data-spot-name')
    expect(h.replace(/<[^>]+>/g, ' ').match(/Virginia Beach/g)?.length).toBe(1)
    const order = [at('wglass__temp'), at('data-condition'), at('data-summary'), at('wpage__hours--48'), at('wpage__note'), at('rstrip'), at('wglass__tiles'), at('No ads. No account. Your spots stay on your phone.')]
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(h.match(/class="hstrip__step wglass__hour"/g)?.length).toBe(48)
    expect([...h.matchAll(/wtile wglass__tile wtile--([a-z]+)/g)].map((m) => m[1])).toEqual(SHOWN_EMPTY)
    expect(h).toContain('How we got this')
  })
  it('nothing known yet: dashes and "the forecast did not say", never a zero', () => {
    const h = page()
    expect(h).toContain('the forecast did not say')
    expect(h).toContain('H:— L:—')
    expect(h).not.toMatch(/>0°</)
    expect(h).not.toMatch(/>0%</)
  })
  it('no ad or upsell in any word (H1.4); the promise is the only "ads"', () => {
    for (const layout of ['page', 'home'] as const) {
      const text = page({ layout }).replace(/<[^>]+>/g, ' ').replace(/\bno ads\b/gi, '')
      expect(text.match(UPSELL), layout).toBeNull()
    }
  })
  it('every tile opens its own page, never the planner', () => {
    expect(Object.keys(GLASS_TILE_OPENS)).toEqual([...GLASS_TILES])
    for (const to of Object.values(GLASS_TILE_OPENS)) expect(['wind', 'sky', 'sky-night', 'radar', 'details']).toContain(to)
    const h = page()
    expect([...h.matchAll(/data-tile-open="([a-z-]+)"/g)].map((m) => m[1])).toEqual(SHOWN_EMPTY.map((k) => GLASS_TILE_OPENS[k]))
    expect(h).not.toMatch(/planner|Plan a shoot/i)
  })
  it('the fog door still opens the one page behind the flag (its fog window)', () => {
    expect(page({ focus: 'fog' })).toContain('data-focus="fog"')
    expect(page({ focus: 'fog' })).not.toContain('data-sky-glass=')
  })
  /*
   * SIMPLE-8 item 3 (8 Dec 7:59: the header at 10 AM, the tiles at now): an
   * hour of the home's strip opens THIS page, the hour highlighted in its
   * strip with its values said there; the header is now, and there is no
   * "Back to now" anywhere.
   */
  it('an hour of the home\'s strip: the glass page, that hour picked in the strip, the header at now, no "Back to now"', () => {
    expect(WEATHER_HOUR_HEADLINE).toBe(false)
    const later = Math.floor(NOW.getTime() / 3_600_000) * 3_600_000 + 3 * 3_600_000
    for (const layout of ['page', 'home'] as const) {
      const h = page({ at: later, layout })
      expect(h, layout).toContain('data-sky-glass=')
      expect(h, layout).not.toMatch(/Back to now/i)
      expect(h, layout).not.toContain('wpage__back')
      /* The hour is picked inside the strip, and only there. */
      const picked = [...h.matchAll(/<li class="hstrip__step wglass__hour wglass__hour--picked" data-weather-at="(\d+)"/g)].map((m) => Number(m[1]))
      expect(picked, layout).toEqual([later])
      expect(h.indexOf('data-weather-at'), layout).toBeGreaterThan(h.indexOf('wpage__hours--48'))
      expect(h, layout).toContain(`data-hour-picked="${later}"`)
      expect(h, layout).toMatch(/class="wglass__picked"[^>]*>3 PM: /)
      /* The header is the same as with no hour at all: now. */
      const head = (x: string) => x.slice(x.indexOf('data-weather-head'), x.indexOf('</section>', x.indexOf('data-weather-head')))
      expect(head(h), layout).toBe(head(page({ layout })))
    }
  })
  it('with no hour opened nothing is picked, and every hour of the strip is a button', () => {
    const h = page()
    expect(h).not.toContain('data-weather-at')
    expect(h).not.toContain('data-hour-picked')
    expect(h.match(/class="wglass__hourbtn"/g)?.length).toBe(48)
  })
  /* SIMPLE-8b (decided 10 Dec): the header's spot name stays the way to change the spot (the hero's button went with its name in 1.11). */
  it('the header\'s spot name is a button with a chevron that changes the spot; the spot is still said once', () => {
    const h = renderToStaticMarkup(<WeatherPage venue={{ lat: 36.85, lon: -75.98 }} placeName="Virginia Beach" timeZone="America/New_York" units={UNITS} now={NOW} onBack={() => {}} onRadar={() => {}} onSpot={() => {}} />)
    const top = /<div class="ppage__top">([\s\S]*?)<div class="dpage__body/.exec(h)?.[1] ?? ''
    expect(top).toMatch(/<button type="button" class="ppage__sub ppage__subbtn" data-spot-change="true" aria-label="Virginia Beach · now: change the spot">/)
    expect(top).toContain('<span class="ppage__subwords">Virginia Beach · now</span>')
    expect(top).toContain('class="ppage__chev"')
    expect(h.replace(/<[^>]+>/g, ' ').match(/Virginia Beach/g)?.length).toBe(1)
    expect(h).not.toContain('data-spot-name')
    /* Without a way to change the spot, the words stay words (never a button that does nothing). */
    expect(page()).not.toContain('data-spot-change')
    expect(page()).toContain('<p class="ppage__sub">Virginia Beach · now</p>')
  })
  it('the home layout: no page shell, no spot name of its own (the home’s header has it)', () => {
    const h = page({ layout: 'home' })
    expect(h).toContain('data-weather-home')
    expect(h).not.toContain('ppage')
    expect(h).not.toContain('data-spot-name')
  })
  /* SIMPLE-8, 3.1 (8 Dec 10:12 PM) and 4.3: the hour icons were black on navy; the Rain tile said a dash for nothing known. */
  it('every sky icon on the page is the filled, coloured kind (never the browser\'s black)', () => {
    for (const layout of ['page', 'home'] as const) {
      const h = page({ layout })
      /* SIMPLE-8d-2i, 8: the sunrise or sunset slot is Home's horizon sun (SunSlotIcon, stroked in the sun's colour), not a sky icon. */
      const icons = [...h.matchAll(/<svg class="([^"]*wglass__(?:icon|dayicon|sunslot)[^"]*)"/g)].map((m) => m[1])
      expect(icons.length, layout).toBeGreaterThan(0)
      for (const c of icons) expect(c, layout).toMatch(/^skyfill |^wglass__sunslot$/)
      expect(h, layout).not.toMatch(/<svg class="wglass__icon"/)
    }
  })
  it('no Averages tile: the app fetches no climate normals (9 Dec, skipped for v1)', () => {
    expect(WEATHER_AVERAGES_TILE).toBe(false)
    expect(WEATHER_HERO_SPOT).toBe(false)
    expect(page()).not.toContain('wtile--averages')
  })
  it('nothing known: no Rain tile, and never "last 6 h: the forecast did not say"', () => {
    const h = page()
    expect(h).not.toContain('wtile--rain')
    expect(h).not.toContain('last 6 h: the forecast did not say')
  })
  it('every tile header has its line icon (src/components/LineIcons.tsx)', () => {
    const h = page()
    const heads = [...h.matchAll(/<span class="wtile__label wglass__label">(.*?)<\/span>/g)].map((m) => m[1])
    expect(heads.length).toBe(SHOWN_EMPTY.length)
    for (const x of heads) expect(x).toMatch(/data-line-icon="[a-z]+"/)
  })
  it('Wind across both columns, its wind, gusts and direction rows; Pressure a gauge', () => {
    const h = page()
    expect(h).toMatch(/wtile--wind wglass__tile--wide/)
    for (const w of ['Wind', 'Gusts', 'Direction']) expect(h).toContain(`<span>${w}</span>`)
    expect(h).toContain('wglass__gauge')
  })
})

describe('the compass ring and the gauge (SIMPLE-8, 3.1 + 4.3)', () => {
  it('the ring has its ticks and N E S W; the arrow never enters the hub, where the speed is', () => {
    for (const toward of [0, 45, 200, 315]) {
      const h = renderToStaticMarkup(<WindCompass toward={toward} speed="5" unit="mph" />)
      expect(h.match(/class="wglass__tick/g)?.length).toBe(68)
      for (const w of ['N', 'E', 'S', 'W']) expect(h).toContain(`>${w}</text>`)
      const arrow = /<g transform="rotate\([^"]+\)" data-arrow="[^"]*">(.*?)<\/g>/.exec(h)?.[1] ?? ''
      const ys = [...arrow.matchAll(/y[12]="([\d.]+)"/g)].map((m) => Number(m[1]))
      expect(ys.length).toBe(4)
      for (const y of ys) expect(Math.abs(y - 50), String(y)).toBeGreaterThanOrEqual(COMPASS_HUB)
      expect(h).toContain('<span class="wglass__speed num">5</span>')
    }
  })
  it('no wind known: the ring, no arrow, a dash', () => {
    const h = renderToStaticMarkup(<WindCompass toward={null} speed="—" unit="mph" />)
    expect(h).not.toContain('data-arrow')
    expect(h).toContain('>—<')
  })
  it('the gauge: the needle at its angle, the trend\'s arrow over the value', () => {
    const h = renderToStaticMarkup(<PressureGauge needle={12} arrow="↑" trend="rising" value="30.12" unit="inHg" />)
    expect(h).toContain('rotate(12 50 54)')
    expect(h).toContain('>↑<')
    expect(h).toContain('>30.12<')
    expect(renderToStaticMarkup(<PressureGauge needle={null} arrow={null} trend={null} value="—" unit="" />)).not.toContain('data-needle')
  })
})
