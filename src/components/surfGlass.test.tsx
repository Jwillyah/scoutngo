import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { CamAt } from '../core/camPick.ts'
import { camRows } from '../core/camRows.ts'
import type { SpotStats } from '../core/spotSkill.ts'
import { buoyFaceFt } from '../core/spotSkill.ts'
import { SURF_QUALITY_STEPS, surfQualityStep, surfQualityTone } from '../core/surfWeekRows.ts'
import { CAM_HORIZON_ART, SURF_TAPIN_PAGE } from '../config/flags.ts'
import type { BuoyReading } from '../lib/buoy.ts'
import { glassHours, summaryWords, swellRows, weekLabelFit, weekPick, windTurn } from '../lib/surfGlass.ts'
import { surfCall } from '../core/surfCall.ts'
import type { Hourly } from '../lib/tideSheetData.ts'
import { callOf, surfNowFrom } from '../lib/useSurfNow.ts'
import type { SurfSea } from '../lib/useSurfSea.ts'
import type { WaterState } from '../lib/waterTemp.ts'

/*
 * THE SURF PAGE, SKY GLASS (SIMPLE-7, S2.3; mockup surf_A.png;
 * src/components/SurfGlass.tsx). The order of the page, the quality colours
 * from one source, no horizon drawing on a cam row, a cam one tap to its
 * owner's site, and no number the read does not hold.
 */

vi.mock('react-dom', async (orig) => ({ ...(await orig<object>()), createPortal: (node: unknown) => node }))
vi.stubGlobal('document', { body: {} })

const state: { water: WaterState; cams: CamAt[] | null; camsFrom: unknown; seaAt: number | null; rangeChart: boolean } = { water: { status: 'none' }, cams: null, camsFrom: null, seaAt: null, rangeChart: true }
/*
 * SIMPLE-8d-2c 1: the old 7-day range chart is hidden behind
 * SURF_WEEK_RANGE_CHART (off). This file's older tests hold the hidden chart
 * to its rules with the flag on; the SIMPLE-8d-2c tests below read the page
 * as it ships, the flag off.
 */
vi.mock('../config/flags.ts', async (orig) => ({
  ...(await orig<object>()),
  get SURF_WEEK_RANGE_CHART() {
    return state.rangeChart
  },
}))
/* SIMPLE-8d-2b, 4: the sea's freshness track, its dataAt the fetch time the "Updated" line says. */
vi.mock('../lib/freshness.ts', async (orig) => ({
  ...(await orig<object>()),
  freshTrack: () => (state.seaAt === null ? null : { askedAt: state.seaAt, dataAt: state.seaAt, asking: false, failed: null, status: 'ok', steady: false }),
}))
vi.mock('../lib/waterTemp.ts', async (orig) => ({ ...(await orig<object>()), useWaterTemp: () => state.water }))
vi.mock('../lib/useSurfCams.ts', () => ({
  useSurfCams: (from: unknown) => {
    state.camsFrom = from
    return { list: state.cams, picked: null, pick: () => undefined }
  },
}))
vi.mock('../lib/useBuoyPage.ts', () => ({ useBuoyPage: () => ({ board: { kind: 'none', reason: 'x' }, retry: () => undefined, marine: null, marineFailed: false, facing: null }) }))

const { SurfGlass, DayView } = await import('./SurfGlass.tsx')
const { CamRows } = await import('./SurfCams.tsx')
const { BarsPic } = await import('./HomePics.tsx')
const { WeekBars } = await import('./SurfWeekBars.tsx')

/* A FIXTURE SEA, NOT AN OBSERVATION (src/components/surfPageV2.test.tsx's): an east swell on a beach facing 100°, a light west wind, from 2 Nov 2026. */
const SPOT = { lat: 36.85, lon: -75.97 }
const FACING = 100
const START = Date.UTC(2026, 10, 2, 0)
const times = Array.from({ length: 24 * 8 }, (_, i) => START + i * 3_600_000)
const flat = (v: number) => times.map(() => v)
const marine: Hourly = {
  times,
  values: { swell_wave_height: flat(0.6), swell_wave_period: flat(8), swell_wave_direction: flat(100), wave_height: flat(0.8), wave_period: flat(7), wave_direction: flat(100), wind_wave_height: flat(0.3) },
}
/* The wind turns from the west (offshore) to the east (onshore) at 22:00 UTC, 5 PM in New York. */
const TURN = Date.UTC(2026, 10, 2, 22)
const wind: Hourly = { times, values: { wind_speed_10m: flat(4), wind_direction_10m: times.map((t) => (t >= TURN && t < TURN + 6 * 3_600_000 ? 90 : 270)) } }
const buoy: BuoyReading = { status: 'ok', buoy: { id: '44099', name: 'Cape Henry, VA', at: { lat: 36.92, lon: -75.72 }, km: 24 }, at: new Date('2026-11-02T14:56:00Z'), waveM: 1.5, periodS: 8, fromDeg: 100, split: null }
const NONE: SpotStats = { n: 0, biasFt: null, spreadFt: null, days: 0 }
const sea: SurfSea = { status: 'ready', marine, wind, facing: FACING, facingState: 'ok', buoy }
const NOW = new Date('2026-11-02T15:10:00Z')
const TZ = 'America/New_York'
const UNITS = { distance: 'ft', temperature: 'F', wind: 'kt' } as never
const cam = (id: string, km: number, access: 'free' | 'paid', facing: number | null): CamAt => ({
  cam: { id, name: `Cam ${id}`, lat: SPOT.lat, lon: SPOT.lon, source: 's', operator: 'Surfchex', url: `https://example.invalid/${id}`, access, tags: [], facing, facingIs: facing === null ? null : 'sea', embed: false },
  km,
})

const WATER_OK: WaterState = { status: 'ok', kept: false, reading: { site: { kind: 'coops', id: '8639168', name: 'Virginia Beach', at: SPOT, km: 1 }, at: NOW, c: 12 } } as WaterState
const page = (over: { sea?: SurfSea; read?: ReturnType<typeof surfNowFrom> } = {}) =>
  renderToStaticMarkup(
    <SurfGlass now={NOW} timeZone={TZ} venue={SPOT} spot={SPOT} placeName="Sandbridge" sea={over.sea ?? sea} stats={NONE} units={UNITS} station={null} tide={{ status: 'loading' }} how={<p>how</p>} onBack={() => {}} onMore={() => {}} {...(over.read === undefined ? {} : { read: over.read })} />,
  )
const text = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('the Surf page is the Sky Glass page', () => {
  it('the flag keeps the tap-in page behind it, off', () => {
    expect(SURF_TAPIN_PAGE).toBe(false)
  })
  it('draws the one sky engine, with ocean tones by day', () => {
    const h = page()
    expect(h).toContain('data-sky-glass="day"')
  })
})

describe('layout order (mockup surf_A.png)', () => {
  it('tabs Surf · Week · Cams · Buoys, then the hero, then the cards in order', () => {
    state.cams = [cam('a', 1, 'free', 90), cam('b', 9, 'paid', null)]
    state.water = WATER_OK
    const h = page()
    expect([...h.matchAll(/role="tab"[^>]*>([^<]+)</g)].map((m) => m[1])).toEqual(['Surf', 'Week', 'Cams', 'Buoys'])
    const hero = h.indexOf('data-surf-hero')
    const cards = [...h.matchAll(/data-sg-card="(\w+)"/g)].map((m) => m[1])
    /* POLISH-3 3: the Today range chart, moved from the hidden detail page, after the summary. */
    expect(cards).toEqual(['summary', 'range', 'week', 'wind', 'swell', 'buoy', 'water', 'cams', 'report'])
    expect(hero).toBeGreaterThan(0)
    expect(hero).toBeLessThan(h.indexOf('data-sg-card="summary"'))
    /* The hero: spot, size, the five steps, the word and body height, the swell and wind line. */
    const read = surfNowFrom(sea, NONE, NOW, TZ)
    const call = read.week[0].call!
    expect(h).toContain(`data-shared="surf" data-value="${call.words}"`)
    expect((h.match(/class="sglass__step"/g) ?? []).length).toBe(5)
    expect(text(h)).toMatch(/Sandbridge/)
    /* The summary: the 24 bars, the legend's five words in order. */
    expect((h.match(/class="sglass__hbar sbars__bar"/g) ?? []).length).toBe(24)
    expect([...h.matchAll(/class="sglass__key" data-sq="\d">([^<]+)</g)].map((m) => m[1])).toEqual(['Very poor', 'Poor', 'Poor–fair', 'Fair', 'Good'])
    expect((h.match(/class="sglass__wday"/g) ?? []).length).toBe(7)
  })
})

describe('the quality colours, one source', () => {
  it('five steps, red to blue', () => {
    expect(SURF_QUALITY_STEPS.map((s) => s.word)).toEqual(['Very poor', 'Poor', 'Poor–fair', 'Fair', 'Good'])
    expect(SURF_QUALITY_STEPS.map((s) => s.token)).toEqual(['--sq-1', '--sq-2', '--sq-3', '--sq-4', '--sq-5'])
  })
  it('every quality the call can say has its step', () => {
    expect(['Poor · choppy', 'Poor', 'Poor-Fair', 'Fair · textured', 'Fair', 'Good'].map(surfQualityStep)).toEqual([1, 2, 3, 4, 4, 5])
    expect(surfQualityStep(null)).toBeNull()
    expect(surfQualityTone('Good')).toBe('q5')
  })
  it('the home tile, the week and the Surf page all write the same step', () => {
    const tile = renderToStaticMarkup(<BarsPic values={[{ v: 1, on: false, tone: surfQualityTone('Poor') }, { v: 2, on: true, tone: surfQualityTone('Good') }]} floor={3} tone="surf" ticks={[{ x: 0, text: 'now' }]} />)
    expect([...tile.matchAll(/data-sq="(\d)"/g)].map((m) => m[1])).toEqual(['2', '5'])
    const read = surfNowFrom(sea, NONE, NOW, TZ)
    const week = renderToStaticMarkup(<WeekBars week={read.week} />)
    const want = read.week.filter((d) => d.call !== null && d.hour !== null).map((d) => String(surfQualityStep(d.call!.quality)))
    expect([...week.matchAll(/class="dsurf__bar[^"]*"[^>]*data-sq="(\d)"/g)].map((m) => m[1])).toEqual(want)
    const h = page()
    const hours = glassHours(read.series, NOW).hours
    const bars = [...h.matchAll(/<rect class="sglass__hbar sbars__bar"[^>]*>/g)].map((m) => /data-sq="(\d)"/.exec(m[0])?.[1] ?? null)
    expect(bars).toEqual(hours.map((x) => (x.step === null ? null : String(x.step))))
    expect(hours.every((x, i) => x.step === surfQualityStep(callOf(read.series.find((s) => s.at === x.at)!, 0)?.quality ?? null) && i >= 0)).toBe(true)
  })
})

describe('cams', () => {
  it('no horizon drawing on a row, here or on the tap-in list', () => {
    expect(CAM_HORIZON_ART).toBe(false)
    state.cams = [cam('a', 1, 'free', 90)]
    expect(page()).not.toContain('data-cam-horizon')
    const rows = camRows(state.cams, null, NOW, true, null)
    expect(rows[0].horizon).not.toBeNull()
    expect(renderToStaticMarkup(<CamRows rows={rows} onOpen={() => {}} />)).not.toContain('data-cam-horizon')
  })
  it('each row is one link, the owner’s site in a new tab: name · owner · free/paid · faces · distance ↗', () => {
    state.cams = [cam('a', 1, 'free', 90), cam('b', 9.7, 'paid', null)]
    const h = page()
    const links = [...h.matchAll(/<a class="sglass__cam" href="([^"]+)" target="_blank" rel="noreferrer noopener" data-cam-row="(\w)"/g)].map((m) => [m[1], m[2]])
    expect(links).toEqual([
      ['https://example.invalid/a', 'a'],
      ['https://example.invalid/b', 'b'],
    ])
    expect(text(h)).toContain('Cam a Surfchex · free · faces E 0.6 mi ↗')
    expect(text(h)).toContain('Cam b Surfchex · paid 6.0 mi ↗')
    for (const m of h.matchAll(/<a class="sglass__cam"[^]*?<\/a>/g)) expect(m[0]).not.toMatch(/<button|<a .*<a /)
  })
})

describe('the tiles say what the read says', () => {
  it('buoy: the raw reading, "≈ X ft at this beach" from the buoy-to-beach code, and against the forecast', () => {
    const h = text(page())
    const face = buoyFaceFt(buoy as Extract<BuoyReading, { status: 'ok' }>, FACING)!
    expect(h).toContain('4.9 ft')
    expect(h).toContain(`≈ ${face.toFixed(1)} ft at this beach`)
    expect(h).toMatch(/matches the forecast|bigger than forecast|smaller than forecast/)
  })
  it('wind: land and sea by the facing, the arrow where the wind blows TO, and the turn onshore', () => {
    const h = page()
    expect(h).toContain(`data-facing="${FACING}"`)
    expect(h).toContain('rotate(10 50 40)')
    /* From the west (270): the arrow points east (90). */
    expect(h).toContain('data-wind-to="90"')
    const read = surfNowFrom(sea, NONE, NOW, TZ)
    /* POLISH-3 3: the turn said with its hour, "turns onshore ~5 PM"; it turns, so never "stays offshore all day". */
    expect(windTurn(read.series, NOW, TZ)).toEqual({ side: 'offshore', turn: 'turns onshore ~5 PM', allDay: false })
    expect(text(h)).toContain('turns onshore ~5 PM')
    expect(text(h)).not.toContain('stays offshore all day')
  })
  it('swell: up to three parts, the one that drives the call first', () => {
    const parts = [
      { name: 'Wind waves', ft: 3, periodS: 4, fromDeg: 250 },
      { name: 'Swell', ft: 2, periodS: 9, fromDeg: 150 },
      { name: 'Swell 2', ft: 1, periodS: 7, fromDeg: 90 },
      { name: 'Swell 3', ft: 0.5, periodS: 12, fromDeg: 120 },
    ]
    expect(swellRows(parts).map((p) => p.name)).toEqual(['Swell', 'Wind waves', 'Swell 2'])
  })
})

describe('no invented numbers: dashes when unknown', () => {
  it('no sea forecast, no buoy, no water: dashes and words, never a zero', () => {
    state.cams = []
    state.water = { status: 'none' }
    const h = page({ sea: { ...sea, marine: null, buoy: null, wind: null } })
    const t = text(h)
    expect(h).toContain('data-shared="surf" data-value=""')
    expect(t).toMatch(/Surf · Week · Cams · Buoys|Surf Week Cams Buoys/)
    expect(t).toContain('—')
    expect(t).not.toMatch(/\b0(\.0)? ft\b/)
    expect(t).not.toMatch(/\b0 kt\b/)
    expect(t).toContain('Asking the nearest buoy…')
    /* SIMPLE-7b, item 4: no reading, no Water tile, never its lone dash. */
    expect(h).not.toContain('data-sg-card="water"')
    expect(t).not.toContain('no reading near here')
    expect(t).toContain('the forecast did not say')
  })
  it('never says safe or clear', () => {
    expect(text(page())).not.toMatch(/\b(safe|clear)\b/i)
  })
})

/* SIMPLE-7b, items 2 and 4 (the 8 Dec 7:56 AM phone check, against S2.3's page). */
describe('SIMPLE-7b: the week chart and the Water tile', () => {
  const weekSvg = (h: string) => h.slice(h.indexOf('class="sglass__week"'), h.indexOf('</svg>', h.indexOf('class="sglass__week"')))
  it('a real y axis, every foot to the week\'s top (the fixture\'s 3–4 ft Monday: 0 / 1 / 2 / 3 / 4 ft)', () => {
    state.water = WATER_OK
    const w = weekSvg(page())
    expect(w).toContain('data-week-top="4"')
    expect([...w.matchAll(/data-ytick="(\d+)">([^<]+)</g)].map((m) => `${m[1]}:${m[2]}`)).toEqual(['0:0', '1:1', '2:2', '3:3', '4:4 ft'])
  })
  it('every bar in its quality colour (data-sq), never the plain grey', () => {
    const w = weekSvg(page())
    const bars = [...w.matchAll(/<rect class="sglass__wbar"[^>]*>/g)].map((m) => m[0])
    expect(bars.length).toBe(7)
    for (const b of bars) expect(b).toMatch(/data-sq="[1-5]"/)
  })
  it('a better day is marked (the fixture: Monday Fair among Poor-Fair days)', () => {
    expect(weekSvg(page())).toMatch(/data-day="2026-11-02" data-best="true"/)
  })
  it('every day one quality: no Best mark and no "pick" sentence (8 Dec: Sat "Best" among seven 0–1 Poor days)', () => {
    const read = surfNowFrom(sea, NONE, NOW, TZ)
    const allPoor = read.week.map((d) => (d.call === null ? d : { ...d, call: { ...d.call, quality: 'Poor' as const } }))
    expect(weekPick(allPoor)).toBeNull()
    expect(summaryWords(null, null, allPoor, NOW, TZ).pick).toBeNull()
  })
  it('size labels never meet: every label the call can make fits its column, and a wider one is squeezed', () => {
    const col = (330 - 22) / 7
    for (let ft = 0; ft <= 30; ft += 0.25) {
      const words = surfCall({ centerFt: ft, shape: null, side: null }, 0)?.words.replace(/ ft$/, '') ?? '—'
      expect(weekLabelFit(words, col, 10), words).toBeNull()
    }
    expect(weekLabelFit('100–150', col, 10)).toBe(col - 4)
  })
  it('the Water tile is there while asking (no dash) and with a reading', () => {
    state.water = { status: 'loading' }
    const h = page()
    const card = h.slice(h.indexOf('data-sg-card="water"'), h.indexOf('</section>', h.indexOf('data-sg-card="water"')))
    expect(card).toContain('asking…')
    expect(text(card)).not.toContain('—')
    state.water = WATER_OK
    expect(page()).toContain('data-sg-card="water"')
  })
})

describe('SIMPLE-8, 1.3: the cams are measured from the spot the page reads', () => {
  it('8 Dec, Sandbridge: the page asks the cams near the spot, not near the phone\'s place', () => {
    const PHONE = { lat: 36.85, lon: -75.98 }
    renderToStaticMarkup(<SurfGlass now={NOW} timeZone={TZ} venue={PHONE} spot={SPOT} placeName="Sandbridge" sea={sea} stats={NONE} units={UNITS} station={null} tide={{ status: 'loading' }} how={<p>how</p>} onBack={() => {}} onMore={() => {}} />)
    expect(state.camsFrom).toEqual(SPOT)
  })
})

describe('SIMPLE-8, 1.2: the wind tile', () => {
  it('under 5 kt it leads with Calm, the speed on the small line; never "the side not known"', () => {
    const still: Hourly = { times, values: { wind_speed_10m: flat(1.3), wind_direction_10m: flat(340) } }
    const h = page({ sea: { ...sea, wind: still } })
    const card = h.slice(h.indexOf('data-sg-card="wind"'), h.indexOf('</section>', h.indexOf('data-sg-card="wind"')))
    /* SIMPLE-8b, 1.12: and calm claims no side. SIMPLE-8c, 6: the speed said once, in the lead ("Calm · 3 kt NNW"), nothing under it. */
    expect(card).toContain('data-wind-lead="Calm · 3 kt NNW"')
    expect(card).not.toContain('data-wind-small')
    expect(text(card)).not.toMatch(/offshore|onshore|cross/)
    expect(text(card)).toMatch(/Calm/)
    expect(text(card)).toMatch(/3 kt/)
    expect(card).not.toMatch(/side not known/)
    /* The direction is known at 2.5 kt in the forecast: the arrow is drawn on the land and sea. */
    expect(card).toContain('data-arrow')
    expect(card).toContain('data-sea')
  })
  it('at 7.8 kt the speed leads and the side follows', () => {
    const card = page().slice(page().indexOf('data-sg-card="wind"'))
    expect(card).toContain('data-wind-lead=""')
    expect(card).not.toMatch(/side not known/)
  })
  it('no swell parts: no empty Swell tile beside the wind', () => {
    const none: Hourly = { times, values: { wind_speed_10m: flat(4), wind_direction_10m: flat(270) } }
    const h = page({ sea: { ...sea, marine: { times, values: { wave_height: flat(0), wave_period: flat(7), wave_direction: flat(100) } }, buoy: null, wind: none } })
    expect(h).not.toContain('data-sg-card="swell"')
  })
})

describe('SIMPLE-8, 3.2: Surf page polish', () => {
  const card = (h: string, k: string) => h.slice(h.indexOf(`data-sg-card="${k}"`), h.indexOf('</section>', h.indexOf(`data-sg-card="${k}"`)))
  it('a line icon beside each tile\'s label, from the one set', () => {
    state.water = WATER_OK
    const h = page()
    expect(card(h, 'wind')).toContain('data-line-icon="wind"')
    expect(card(h, 'swell')).toContain('data-line-icon="wave"')
    expect(card(h, 'buoy')).toContain('data-line-icon="buoy"')
    expect(card(h, 'water')).toContain('data-line-icon="water"')
    state.water = { status: 'none' }
  })
  it('the Buoy tile is one tap, with a chevron', () => {
    const h = page()
    expect(h).toMatch(/data-sg-card="buoy" role="button" tabindex="0" aria-label="Buoys, at Cape Henry"/)
    expect(card(h, 'buoy')).toContain('class="sglass__chev" aria-hidden="true"')
  })
  it('the week: thin rounded range bars from each day\'s low to its high, the size and the quality word under each day, today outlined', () => {
    const h = page()
    const bars = [...h.matchAll(/<rect class="sglass__wbar" x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)" rx="([^"]+)"/g)]
    expect(bars.length).toBeGreaterThan(0)
    for (const b of bars) {
      expect(Number(b[3])).toBeLessThan(20)
      expect(Number(b[5])).toBeCloseTo(Number(b[3]) / 2, 5)
    }
    const words = [...h.matchAll(/data-wq="true"[^>]*>([^<]*)</g)].map((m) => m[1])
    expect(words.length).toBe(7)
    for (const w of words) expect(['', 'Very poor', 'Poor', 'Poor–fair', 'Fair', 'Good']).toContain(w)
    /* The quality word stays inside today's outline and clear of the next day's: squeezed to the column less 4 (the outline is 1.5 in). */
    const col = (330 - 22) / 7
    for (const m of h.matchAll(/class="sglass__wq"[^>]*textLength="([^"]+)"/g)) expect(Number(m[1])).toBeLessThanOrEqual(col - 8)
    /* SIMPLE-8b, 1.12: the fixture's 1–2 ft days now read "Poor", which fits; a wider word ("Poor–fair") is squeezed. */
    for (const m of h.matchAll(/<text class="sglass__wq"([^>]*)>([^<]*)</g)) if (weekLabelFit(m[2], col - 4, 10) !== null) expect(m[1]).toMatch(/textLength=/)
    expect(weekLabelFit('Poor–fair', col - 4, 10)).not.toBeNull()
    /* SIMPLE-8d-2i, 6: today marked once in the week drawing and once in the day strip above it, the same mark's meaning. */
    expect(h.match(/<rect class="sglass__wtoday"[^>]*data-today="true"/g)?.length).toBe(1)
    expect(h.match(/class="hweek__day"[^>]*data-today="true"/g)?.length ?? 0).toBeLessThanOrEqual(1)
    expect(h).toMatch(/<rect class="sglass__wtoday"[^>]*data-today="true"/)
  })
})

/* SIMPLE-8b, 1.4: the hero's quality word says why (src/core/surfWhy.ts), and the body word reads the header's own centre. */
describe('SIMPLE-8b, 1.4: the hero says why', () => {
  it('the word, its two reasons from the hour the header reads, then the body word', async () => {
    const { surfWhy } = await import('../core/surfWhy.ts')
    const { surfBodyWords } = await import('../core/surfSizeWords.ts')
    const { sideWord } = await import('../lib/useSurfNow.ts')
    const read = surfNowFrom(sea, NONE, NOW, TZ)
    const h0 = read.week[0].hour!
    const c = read.week[0].call!
    const why = surfWhy({ centerFt: h0.centerFt, chop: h0.chop, shape: h0.shape, windKt: h0.windKt, side: sideWord(h0), periodS: h0.periodS, drivingS: h0.drivingS }).words
    const hero = /<p class="sglass__word"[^>]*>([^<]*)</.exec(page())![1]
    expect(hero.startsWith(SURF_QUALITY_STEPS[surfQualityStep(c.quality)! - 1].word)).toBe(true)
    if (why !== null) expect(hero).toContain(` · ${why}`)
    if (h0.centerFt >= 1.5) expect(hero.endsWith(` · ${surfBodyWords(h0.centerFt, c.lowFt, c.highFt)}`)).toBe(true)
  })
})

describe('SIMPLE-8c, 6: the week in parts, the watch up top, the swell rows named', () => {
  it('each called day has three marks under its bar, AM / midday / PM, each its own step', () => {
    const h = page()
    const read = surfNowFrom(sea, NONE, NOW, TZ)
    for (const d of read.week.filter((x) => x.call !== null)) {
      const g = h.slice(h.indexOf(`data-parts="${d.date}"`), h.indexOf('</g>', h.indexOf(`data-parts="${d.date}"`)))
      expect(g.match(/data-part="(AM|midday|PM)"/g)).toEqual(['data-part="AM"', 'data-part="midday"', 'data-part="PM"'])
      for (const pt of d.parts ?? []) if (pt.step !== null) expect(g).toContain(`data-part="${pt.name}" data-sq="${pt.step}"`)
    }
  })
  it('the swell rows say what they are; POLISH-3 3: no "drives the forecast" line', () => {
    /* No buoy: the forecast's parts, an 8 s swell and its wind waves (no period given: named by the forecast). */
    const h = page({ sea: { ...sea, buoy: null } })
    const card = text(h.slice(h.indexOf('data-sg-card="swell"'), h.indexOf('</section>', h.indexOf('data-sg-card="swell"'))))
    expect(card).toMatch(/swell/)
    expect(card).not.toMatch(/drives the forecast/)
    expect(card).toMatch(/wind chop/)
  })
  it('the big-swell watch is in the summary, not under the week', () => {
    const read = { ...surfNowFrom(sea, NONE, NOW, TZ), watch: { date: '2026-11-05', topFt: 8, models: 2, words: 'Big swell possible Thu · models disagree' } }
    const h = page({ read })
    const summary = h.slice(h.indexOf('data-sg-card="summary"'), h.indexOf('</section>', h.indexOf('data-sg-card="summary"')))
    expect(summary).toContain('Big swell possible Thu · models disagree')
    const week = h.slice(h.indexOf('data-sg-card="week"'), h.indexOf('</section>', h.indexOf('data-sg-card="week"')))
    expect(week).not.toContain('data-swell-watch')
  })
})

/*
 * SIMPLE-8d-2, 3 + 4: THE PAGE ON A DAY. A tap on the home's strip asks for a
 * day (src/lib/surfDayAsk.ts); the page opens on the Week tab with that day's
 * view: the strip on top with the day picked, its header, three part cards,
 * its hours, and the model-run line (a dash: the marine forecast gives no run time).
 */
describe('SIMPLE-8d-2: the Surf page on the day the home asked for', async () => {
  const { askSurfDay, clearSurfDay } = await import('../lib/surfDayAsk.ts')
  it('opens on the Week tab, the asked day picked on the strip and outlined on the range chart', () => {
    askSurfDay('2026-11-04')
    const h = page()
    clearSurfDay()
    expect(h).toMatch(/aria-selected="true"[^>]*>Week</)
    expect(h).toContain('data-day-view="2026-11-04"')
    expect(h).toMatch(/data-strip-day="2026-11-04"[^>]*data-picked="true"/)
    expect(h).toContain('data-picked-day')
    expect(h).toMatch(/data-day-head="true">Wednesday · /)
    expect(h.match(/data-part-card=/g)?.length).toBe(3)
    expect(h).toContain('data-day-bars')
  })
  it('opened any other way: today; no fetch time yet: "Updated —", never a made-up time', () => {
    const h = page()
    expect(h).toContain('data-day-view="2026-11-02"')
    expect(h).toMatch(/data-day-head="true">Today · /)
    expect(text(h)).toContain('Updated —')
  })
})

/*
 * SIMPLE-8d-2b, 4 (Jwilly, 21 Dec): the picked day's Swell / Tide / Water /
 * Light tiles; one cursor that moves the wind, tide and light rows; "Updated
 * h:mm", the fetch time, in place of "Forecast from — · ...". A FIXTURE TIDE,
 * NOT AN OBSERVATION: Wednesday 4 Nov high 7:10 AM, low 1:20 PM; Monday's
 * and Tuesday's turns around it.
 */
describe('SIMPLE-8d-2b: the picked day\'s tiles, the cursor, the fetch time', () => {
  const turn = (iso: string, feet: number, kind: 'high' | 'low') => ({ at: new Date(iso), feet, kind })
  const extremes = [turn('2026-11-02T12:00:00Z', 3.1, 'high'), turn('2026-11-04T05:00:00Z', 0.2, 'low'), turn('2026-11-04T12:10:00Z', 3.4, 'high'), turn('2026-11-04T18:20:00Z', 0.3, 'low')]
  const curve = Array.from({ length: 72 }, (_, i) => ({ at: new Date(Date.UTC(2026, 10, 2, 0) + i * 3_600_000), feet: 1.5 + Math.sin(i / 2) }))
  const TIDE_OK = { status: 'ok', station: { id: '8638863', name: 'Chesapeake Bay Bridge Tunnel' }, distanceKm: 12, distant: false, predictions: { extremes, curve, curveSource: 'noaa' } } as never
  const read = surfNowFrom(sea, NONE, NOW, TZ)
  const view = (day: string, over: { tide?: never; water?: WaterState; startCursor?: number | null } = {}) =>
    renderToStaticMarkup(<DayView week={read.week} series={read.series} day={day} onDay={() => undefined} timeZone={TZ} units={UNITS} now={NOW} sea={sea} tide={over.tide ?? TIDE_OK} water={over.water ?? WATER_OK} spot={SPOT} startCursor={over.startCursor ?? null} />)
  const tile = (h: string, name: string) => text(h.slice(h.indexOf(`data-day-tile="${name}"`), h.indexOf('</div>', h.indexOf(`data-day-tile="${name}"`))))
  it('the four tiles are the picked day\'s: Wednesday\'s own highs and lows, never Monday\'s', () => {
    const h = view('2026-11-04')
    expect(h).toContain('data-day-tiles="2026-11-04"')
    expect(tile(h, 'tide')).toContain('High 7:10a · 3.4 ft')
    expect(tile(h, 'tide')).toContain('Low 1:20p · 0.3 ft')
    /* 05:00Z on the 4th is 12:00 AM Wednesday, its own low; Monday's 7:00 AM high is not Wednesday's. */
    expect(tile(h, 'tide')).toContain('Low 12:00a')
    expect(tile(h, 'tide')).not.toContain('3.1 ft')
  })
  it('the swell tile: the day\'s primary swell from the page\'s own selectors (seaNow, swellRows)', () => {
    expect(tile(view('2026-11-04'), 'swell')).toMatch(/\d+\.\d ft 8 s E/)
  })
  it('the water: today\'s reading on today; on Wednesday a dash and "not known", never today\'s number', () => {
    expect(tile(view('2026-11-02'), 'water')).toContain('54°')
    expect(tile(view('2026-11-04'), 'water')).toContain('— not known')
    expect(tile(view('2026-11-04'), 'water')).not.toContain('54')
  })
  it('the light: first light, sunrise, sunset and last light of the picked day; POLISH-3 3: one row each', () => {
    const h = view('2026-11-04')
    expect(tile(h, 'light')).toMatch(/First light 6:\d\da Sunrise 6:\d\da Sunset 5:\d\dp Last light 5:\d\dp/)
    const light = h.slice(h.indexOf('data-day-tile="light"'))
    for (const w of ['First light', 'Sunrise', 'Sunset', 'Last light']) expect(light).toMatch(new RegExp(`data-light-row="${w}">${w} \\d{1,2}:\\d\\d[ap]</span>`))
  })
  it('no NOAA station within 50 km: the tide tile says "No tide station nearby" and the tide row is gone', () => {
    const h = view('2026-11-04', { tide: { status: 'no-station', nearestName: 'Far', nearestKm: 80 } as never })
    expect(tile(h, 'tide')).toContain('No tide station nearby')
    expect(h).not.toContain('data-tide-cell')
  })
  it('one cursor moves every row: the wind cell, the tide at that hour, where it sits in the light', () => {
    const none = view('2026-11-04')
    expect(none).not.toContain('data-on="true"')
    expect(none).not.toContain('data-tide-at')
    expect(none).not.toContain('data-light-at')
    /* Index 4 is 9 AM (the hours start at 5 AM). */
    const h = view('2026-11-04', { startCursor: 4 })
    const on = h.slice(h.indexOf('data-on="true"'), h.indexOf('</span></span>', h.indexOf('data-on="true"')) + 300)
    expect(on).toContain('data-wind-cell')
    expect(on).toMatch(/data-tide-cell="\d\.\d"/)
    expect(on).toContain('data-light-cell="in-daylight"')
    const ft = /data-on="true"[\s\S]*?data-tide-cell="(\d\.\d)"/.exec(h)![1]
    expect(text(h)).toContain(`9a: ${ft} ft`)
    expect(h).toMatch(/data-day-cursor="true"[^>]*>9a · [^<]* · wind [^<]* · tide \d\.\d ft · in daylight</)
    expect(h).toMatch(/data-light-at="0\.\d\d"/)
    /* An earlier hour moves the light marker back (the fixture's series ends Wednesday morning). */
    const later = view('2026-11-04', { startCursor: 2 })
    expect(text(later)).toContain('7a ·')
    const share = (x: string) => Number(/data-light-at="([\d.]+)"/.exec(x)![1])
    expect(share(later)).toBeLessThan(share(h))
  })
  /* SIMPLE-8d-2d, 6.3: the line is the shared freshness line now, an age ("Updated 58 min ago"), not the clock ("Updated 9:12 AM"). */
  it('"Updated 58 min ago" is the fetch time from the sea\'s own track, as an age; no "Forecast from", no next update', () => {
    state.seaAt = Date.parse('2026-11-02T14:12:00Z')
    const h = page()
    state.seaAt = null
    expect(text(h)).toContain('Updated 58 min ago')
    expect(text(h)).not.toContain('Updated 9:12 AM')
    expect(h).not.toMatch(/Forecast from|next update/)
  })
})

/*
 * SIMPLE-8d-2c 1 (Jwilly, 22 Dec): "the week strip replaces the old 7-day
 * chart on the Surf page. Keep the old chart behind a flag." And "any Tide
 * tile that's still 'Asking for the tide…' after 5 s, or has no station, says
 * 'No tide station nearby'" (the abroad audit: "Bali: the surf page still
 * says "Asking for the tide…" after 8 s").
 */
describe('SIMPLE-8d-2c 1: one week view; the Tide tile never waits for ever', async () => {
  const flags = await vi.importActual<typeof import('../config/flags.ts')>('../config/flags.ts')
  const { tideOutsideUs, NO_TIDE_STATION } = await import('../lib/useTide.ts')
  const week = (h: string) => h.slice(h.indexOf('data-sg-card="week"'), h.indexOf('data-sg-card="wind"'))
  it('the flag ships off', () => {
    expect(flags.SURF_WEEK_RANGE_CHART).toBe(false)
  })
  it('the Week card is the strip and the day: no range chart', () => {
    state.rangeChart = false
    const w = week(page())
    state.rangeChart = true
    expect(w).toContain('data-week-strip')
    expect((w.match(/class="hweek__day"/g) ?? []).length).toBe(7)
    expect(w).toContain('data-day-view="2026-11-02"')
    expect(w).not.toContain('class="sglass__week"')
    expect(w).not.toContain('sglass__wbar')
    expect(w).not.toContain('sglass__wday')
  })
  it('the old chart is kept, not deleted: the flag on draws it under the day view', () => {
    const w = week(page())
    expect(w).toContain('class="sglass__week"')
    expect(w.indexOf('data-day-view')).toBeLessThan(w.indexOf('class="sglass__week"'))
  })
  const read = surfNowFrom(sea, NONE, NOW, TZ)
  const dayTide = (tide: never) => {
    const h = renderToStaticMarkup(<DayView week={read.week} series={read.series} day="2026-11-03" onDay={() => undefined} timeZone={TZ} units={UNITS} now={NOW} sea={sea} tide={tide} water={WATER_OK} spot={SPOT} />)
    return text(h.slice(h.indexOf('data-day-tile="tide"'), h.indexOf('</div>', h.indexOf('data-day-tile="tide"'))))
  }
  it('Bali: outside the US the day\'s Tide tile says "No tide station nearby", never "Asking for the tide…"', () => {
    const t = dayTide(tideOutsideUs(-8.72, 115.17) as never)
    expect(t).toContain(NO_TIDE_STATION)
    expect(t).not.toContain('Asking for the tide')
  })
  it('still asking: the waiting words, then after the wait "No tide station nearby"', () => {
    expect(dayTide({ status: 'loading' } as never)).toContain('Asking for the tide…')
    expect(dayTide({ status: 'loading', waited: true } as never)).toContain(NO_TIDE_STATION)
  })
})

/*
 * SIMPLE-8d-2h, 5 (23 Dec 12:24, Virginia Beach: the Surf page's buoy tile
 * said "≈ 2.3 ft at this beach · matches the forecast", the Buoys page "Bigger
 * than forecast · forecast ≈ 1.4 ft at this beach", the header 2–3 ft). The
 * Buoys page set the buoy against the raw model's hour at the reading by a
 * centre; the tile against the header's range. Now one selector
 * (src/lib/surfGlass.ts buoyVsForecastNow) for both, one threshold (the
 * range's ends, src/core/buoyHeadline.ts buoyVerdict).
 */
describe('SIMPLE-8d-2h, 5: the buoy against the forecast, one answer on both screens', () => {
  const vsOf = (h: string, cls: string) => {
    const m = new RegExp(`class="${cls}[^"]*" data-buoy-vs="([^"]*)" data-buoy-forecast="([^"]*)"`).exec(h)
    return m === null ? null : { word: m[1], forecast: m[2] }
  }
  it('the same data gives the same verdict and the same forecast figure on the Surf tile and the Buoys page', async () => {
    const { BuoysBody } = await import('./BuoysPageV2.tsx')
    const words = new Set<string>()
    /* SIMPLE-8d-2i, 4: a 20 s period is far from the forecast swell's, so the buoy does not anchor the header (src/core/surfAnchor.ts) and the verdict can walk. */
    for (const waveM of [0.2, 0.6, 1.5, 3]) {
      const b = { ...buoy, waveM, periodS: 20 } as Extract<BuoyReading, { status: 'ok' }>
      const s: SurfSea = { ...sea, buoy: b }
      const read = surfNowFrom(s, NONE, NOW, TZ)
      const surfH = page({ sea: s, read })
      const head = /data-shared="surf" data-value="([^"]*)"/.exec(surfH)?.[1] ?? null
      const tile = vsOf(surfH, 'sglass__small sglass__vs')
      const buoysH = renderToStaticMarkup(
        <BuoysBody venue={SPOT} placeName="Sandbridge" timeZone={TZ} units={UNITS} board={{ kind: 'data', readings: [b] }} marine={marine} marineFailed={false} facing={FACING} now={NOW} surf={{ week: read.week, series: read.series, sea: s }} />,
      )
      const onPage = vsOf(buoysH, 'dhead__line dbuoy__vs')
      expect(tile).not.toBeNull()
      expect(onPage).toEqual(tile)
      /* The forecast figure is the Surf header's own. */
      expect(tile?.forecast).toBe(head)
      expect(text(buoysH)).toContain(`forecast ${head} at this beach`)
      /* The beach number is one too. */
      const face = /≈ (\d+\.\d) ft at this beach/.exec(text(surfH))?.[1]
      expect(text(buoysH)).toContain(`≈ ${face} ft at this beach`)
      words.add(tile?.word ?? '')
    }
    /* The fixture walks the verdict across more than one word. */
    expect(words.size).toBeGreaterThan(1)
  })

  it('SIMPLE-8d-2i, 4: a buoy that anchors the header matches it, on both screens', async () => {
    const { BuoysBody } = await import('./BuoysPageV2.tsx')
    const b = { ...buoy, waveM: 3 } as Extract<BuoyReading, { status: 'ok' }>
    const s: SurfSea = { ...sea, buoy: b }
    const read = surfNowFrom(s, NONE, NOW, TZ)
    const tile = vsOf(page({ sea: s, read }), 'sglass__small sglass__vs')
    const buoysH = renderToStaticMarkup(
      <BuoysBody venue={SPOT} placeName="Sandbridge" timeZone={TZ} units={UNITS} board={{ kind: 'data', readings: [b] }} marine={marine} marineFailed={false} facing={FACING} now={NOW} surf={{ week: read.week, series: read.series, sea: s }} />,
    )
    expect(tile?.word).toBe('matches the forecast')
    expect(vsOf(buoysH, 'dhead__line dbuoy__vs')).toEqual(tile)
  })
})

describe('SIMPLE-8d-2h, 6: a part of today already over says "passed"', () => {
  it('at 1:10 PM the morning card says passed, never "not forecast"; midday and afternoon keep their words', () => {
    const read = surfNowFrom(sea, NONE, NOW, TZ)
    const at = new Date('2026-11-02T18:10:00Z')
    const h = renderToStaticMarkup(<DayView week={read.week} series={read.series} day={read.week[0].date} onDay={() => undefined} timeZone={TZ} units={UNITS} now={at} sea={sea} tide={{ status: 'loading' } as never} water={WATER_OK} spot={SPOT} />)
    const card = (name: string) => text(h.slice(h.indexOf(`data-part-card="${name}"`), h.indexOf('</div>', h.indexOf(`data-part-card="${name}"`))))
    expect(card('Morning')).toContain('passed')
    expect(card('Morning')).not.toContain('not forecast')
    expect(h).toMatch(/data-part-card="Morning" data-part-passed=""/)
    expect(card('Midday')).not.toContain('passed')
    expect(card('Afternoon')).not.toContain('passed')
  })
})

/* POLISH-3 3: the blue detail page hidden; its Today chart on this page; one disclaimer. */
describe('POLISH-3 3: the Surf page without the detail page', () => {
  const bare = () =>
    renderToStaticMarkup(<SurfGlass now={NOW} timeZone={TZ} venue={SPOT} spot={SPOT} placeName="Sandbridge" sea={sea} stats={NONE} units={UNITS} station={null} tide={{ status: 'loading' }} how={<p>how</p>} onBack={() => {}} />)
  it('no "More details ›" when there is no page to open; with one, the button as before', () => {
    expect(bare()).not.toContain('More details')
    expect(page()).toContain('More details')
  })
  it('the Today chart, the range and the buoy as dots, drawn from the read the page has', () => {
    const h = bare()
    const card = h.slice(h.indexOf('data-sg-card="range"'), h.indexOf('</section>', h.indexOf('data-sg-card="range"')))
    expect(text(card)).toContain('Today · range, not a promise')
    expect(card).toContain('class="dsurf__fline"')
    expect(card).toContain('class="dsurf__band"')
    expect(text(card)).toContain('buoy, as beach faces · ft')
  })
  it('one disclaimer: the foot\'s, not a second one in the scroll', () => {
    const t = text(bare())
    expect(t.match(/Forecasts can be wrong/g)).toHaveLength(1)
    expect(t).not.toContain('paddle out')
    expect(t).toContain('No ads. No account. Your spots stay on your phone.')
  })
})
