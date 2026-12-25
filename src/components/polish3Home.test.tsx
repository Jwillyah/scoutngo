/*
 * POLISH-3 1 and 2 (the source and stylesheet checks are tests/polish3HomeSrc.test.ts): the Surf home's Buoy and Cams tiles, the Sky tile while it
 * loads, one way to the map, and the week strip's marks (Today, Best, the day's
 * wind, no rating word that breaks over two lines).
 *
 * The 25 Dec buoy here is a FIXTURE BUILT FROM THE NUMBERS IN src/core/buoyCard.ts's
 * note (NDBC 44099 .spec, 15:26 UTC: SwH 0.8 m SwP 11.8 s SwD ESE, WWH 1.7 m
 * WWP 5.0 s WWD NW; the whole sea 1.8 m), not a file read here.
 */
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { homeBuoyWords, homeCams, HOME_CAMS } from '../core/homeBuoyTile.ts'
import { skyTileShows } from '../core/homeTiles.ts'
import type { CamAt, CamEntry } from '../core/camPick.ts'
import { dayAlertLine, stripWind, weekStrip, type StripDayIn } from '../core/surfWeekStrip.ts'
import { HomeBuoyTile, HomeCamsTile } from './HomeSurfTiles.tsx'
import { SurfWeekStrip } from './SurfWeekStrip.tsx'
import type { SurfSea } from '../lib/useSurfSea.ts'

const SANDBRIDGE_FACING = 73
const DEC25 = { waveM: 1.8, periodS: 5, fromDeg: 315, split: { swellM: 0.8, swellS: 11.8, swellFrom: 'ESE', windWaveM: 1.7, windWaveS: 5.0, windWaveFrom: 'NW' } }
const NOW = new Date('2026-12-25T16:15:00Z')

describe('POLISH-3 1: the Buoy tile reads the section 0 card', () => {
  it('25 Dec, Sandbridge: leads with the swell heading in, says the chop on its own line, and no verdict (the buoy does not speak for this beach)', () => {
    const w = homeBuoyWords({ name: 'Cape Henry', ...DEC25 }, SANDBRIDGE_FACING, 2.9, 'smaller than forecast')
    expect(w.value).toBe('2.6 ft')
    expect(w.detail).toBe('12 s ESE')
    expect(w.here).toBe('≈ 2.9 ft at this beach')
    expect(w.chop).toBe('+ 5.6 ft wind chop, blowing out to sea')
    expect(w.verdict).toBeNull()
  })
  it('a buoy whose sea heads for the beach says the verdict it is given; a part not given is left out, never filled', () => {
    const w = homeBuoyWords({ name: 'Duck', waveM: 1, periodS: 10, fromDeg: 80, split: null }, SANDBRIDGE_FACING, 3.1, 'matches the forecast')
    expect(w).toMatchObject({ value: '3.3 ft', detail: '10 s E', here: '≈ 3.1 ft at this beach', chop: null, verdict: 'matches the forecast' })
    expect(homeBuoyWords({ name: 'Duck', waveM: 1, periodS: null, fromDeg: null }, SANDBRIDGE_FACING, null, null)).toMatchObject({ detail: null, here: null, verdict: null })
  })
  const sea = (buoy: SurfSea['buoy']): SurfSea => ({ status: 'ready', marine: null, wind: null, facing: SANDBRIDGE_FACING, facingState: 'ok', buoy })
  it('the tile draws the lead, the beach number and the chop line; never a dash, never the verdict on 25 Dec', () => {
    const h = renderToStaticMarkup(<HomeBuoyTile read={{ week: [], series: [] }} sea={sea({ status: 'ok', buoy: { id: '44099', name: 'Cape Henry, VA (44099)' } as never, at: new Date('2026-12-25T15:26:00Z'), ...DEC25 })} now={NOW} onOpen={() => {}} />)
    expect(h).toContain('data-tile="buoy"')
    expect(h).toContain('>Cape Henry<')
    expect(h).toContain('data-buoy-lead="true">2.6 ft<')
    expect(h).toMatch(/data-buoy-here="true">≈ \d\.\d ft at this beach</)
    expect(h).toContain('+ 5.6 ft wind chop, blowing out to sea')
    expect(h).not.toContain('data-buoy-vs')
    expect(h).not.toContain('—')
  })
  it('a buoy not asked yet is the skeleton; one that did not answer says why, in words', () => {
    expect(renderToStaticMarkup(<HomeBuoyTile read={{ week: [], series: [] }} sea={sea(null)} now={NOW} onOpen={() => {}} />)).toMatch(/data-loading=""[\s\S]*class="hskel"/)
    const none = renderToStaticMarkup(<HomeBuoyTile read={{ week: [], series: [] }} sea={sea({ status: 'none', reason: 'No buoy reading near this beach' })} now={NOW} onOpen={() => {}} />)
    expect(none).toContain('No buoy reading near this beach')
    expect(none).not.toContain('—')
  })
})

describe('POLISH-3 1: the Cams tile, the nearest two facing the water, free first, each a link out', () => {
  const cam = (id: string, access: 'free' | 'paid', facing: number | null, facingIs: CamEntry['facingIs'] = 'sea'): CamEntry => ({ id, name: id, lat: 36.7, lon: -75.9, source: 's', operator: 'o', url: `https://example.org/${id}`, access, tags: ['surf'], facing, facingIs, embed: false })
  const at = (c: CamEntry, km: number): CamAt => ({ cam: c, km })
  it('free before paid, then the nearest; a cam with no facing on the water is left out; two at most', () => {
    const list = [at(cam('paid-near', 'paid', 90), 1), at(cam('free-far', 'free', 90), 20), at(cam('free-mid', 'free', 80), 9), at(cam('free-nofacing', 'free', null, null), 2)]
    expect(homeCams(list).map((c) => c.cam.id)).toEqual(['free-mid', 'free-far'])
    expect(HOME_CAMS).toBe(2)
    expect(homeCams([at(cam('paid-near', 'paid', 90), 1)]).map((c) => c.cam.id)).toEqual(['paid-near'])
  })
  it('while the list loads the tile is a skeleton, never a dash', () => {
    const h = renderToStaticMarkup(<HomeCamsTile spot={{ lat: 36.7, lon: -75.9 }} miles onOpen={() => {}} />)
    expect(h).toContain('data-tile="cams"')
    expect(h).toContain('hskel')
    expect(h).not.toContain('—')
  })
})

describe('POLISH-3 1: the Sky tile never says "—" while it loads', () => {
  it('a word: the word; none yet and not settled: the skeleton; settled with none: the line alone', () => {
    expect(skyTileShows({ word: 'Some color', hasLine: true, settled: false })).toBe('value')
    expect(skyTileShows({ word: null, hasLine: true, settled: false })).toBe('skeleton')
    expect(skyTileShows({ word: null, hasLine: false, settled: true })).toBe('skeleton')
    expect(skyTileShows({ word: null, hasLine: true, settled: true })).toBe('words')
  })
})

describe('POLISH-3 1: an NWS day is said on the Surf page\'s day, not tagged on the strip', () => {
  it('the day sheet line names the alerts; none seen, nothing said', () => {
    expect(dayAlertLine(['Small Craft Advisory', 'Gale Watch'])).toBe('NWS: Small Craft Advisory, Gale Watch')
    expect(dayAlertLine([])).toBeNull()
  })
})

describe('POLISH-3 2: the week strip, Home and Surf page', () => {
  const call = (words: string, quality: string) => ({ words, quality, confidence: 'firm' as const })
  const dates = ['2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31']
  /* Fri today Poor-Fair, Sat and Sun both 3–4 Fair (a tie on quality and size: still one best), the rest Poor. */
  const week: StripDayIn[] = dates.map((date, i) => ({
    date,
    call: i === 0 ? call('2–3 ft', 'Poor-Fair') : i === 1 || i === 2 ? call('3–4 ft', 'Fair') : call('1–2 ft', 'Poor'),
    centerFt: i === 1 || i === 2 ? 3.5 : 1.5,
    windFromDeg: i === 0 ? 270 : i === 1 ? 70 : i === 2 ? 160 : null,
  }))
  const strip = weekStrip(week, new Map(), SANDBRIDGE_FACING)
  const h = renderToStaticMarkup(<SurfWeekStrip strip={strip} onDay={() => {}} />)
  it('today says "Today", the best day is one day with its chip and its quality colour', () => {
    expect(h).toMatch(/data-today="true"[^>]*>(<!-- -->)?[^<]*<span class="hweek__name">Today</)
    expect(strip.days.filter((d) => d.best).length).toBe(1)
    expect(h.match(/data-best="true"/g)?.length).toBe(1)
    expect(h.match(/class="hweek__best"/g)?.length).toBe(1)
    expect(h).toMatch(/data-best="true"[^>]*data-sq="4"/)
  })
  it('never two bests, whatever the week: every called week has at most one', () => {
    for (let k = 0; k < 7; k += 1) {
      const all = week.map((d, i) => ({ ...d, call: call('3–4 ft', 'Fair'), centerFt: i === k ? 4 : 3.5 }))
      expect(weekStrip(all).days.filter((d) => d.best).length).toBeLessThanOrEqual(1)
    }
  })
  it('each day its wind arrow, pointing where it blows, tinted by its side of the beach; no direction, no arrow', () => {
    expect(stripWind(270, SANDBRIDGE_FACING)).toEqual({ towardDeg: 90, side: 'offshore', words: 'offshore' })
    expect(stripWind(70, SANDBRIDGE_FACING)).toMatchObject({ towardDeg: 250, side: 'onshore', words: 'onshore' })
    expect(stripWind(200, SANDBRIDGE_FACING)).toMatchObject({ side: 'offshore', words: 'cross-offshore' })
    expect(stripWind(160, SANDBRIDGE_FACING)).toMatchObject({ side: 'cross-shore', words: 'cross-shore' })
    expect(stripWind(null, SANDBRIDGE_FACING)).toBeNull()
    expect(stripWind(270, null)).toBeNull()
    expect(h.match(/data-wind-side="offshore"/g)?.length).toBe(1)
    expect(h.match(/data-wind-side="onshore"/g)?.length).toBe(1)
    expect(h.match(/data-arrow-deg=/g)?.length).toBe(3)
    expect(h).toContain('wind offshore; today')
  })
  it('"Poor–fair" is never printed in a day\'s column (it broke over two lines): the size and the dashes carry the colour', () => {
    expect(h).not.toContain('hweek__word')
    expect(h).not.toMatch(/>Poor[–-]fair</)
    expect(h).toMatch(/class="hweek__size num" data-sq="3">2–3</)
  })
})
