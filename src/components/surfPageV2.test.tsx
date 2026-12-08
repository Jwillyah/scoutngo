import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { correctedRange, type SkillSample, type SpotStats } from '../core/spotSkill.ts'
import { seaFaceFt } from '../core/surfTransform.ts'
import { rangeWords, SURF_SPREAD_SOURCE } from '../core/surfRange.ts'
import type { SkyCam } from '../core/skyCams.ts'
import type { BuoyReading } from '../lib/buoy.ts'
import type { Hourly } from '../lib/tideSheetData.ts'
import type { SurfSea } from '../lib/useSurfSea.ts'
import { SurfBody, SurfHow, type SurfBodyProps } from './SurfPageV2.tsx'
import { partWords, swellOf } from '../core/surfReads.ts'
import { seaNow, surfNowFrom } from '../lib/useSurfNow.ts'

/* 44099's significant height in the fixture, metres (2.3 ft raw). */
const BUOY_WAVE_M = 0.7

/*
 * A FIXTURE SEA, NOT AN OBSERVATION: a steady east swell on an east-facing
 * beach (Virginia Beach's facing, about 100°) with a light west (offshore)
 * wind, the week from 2 Nov 2026, so the page has every card to draw.
 */
const SPOT = { lat: 36.85, lon: -75.97 }
const FACING = 100
const START = Date.UTC(2026, 10, 2, 0)
const HOURS = 24 * 8
const times = Array.from({ length: HOURS }, (_, i) => START + i * 3_600_000)
const flat = (v: number) => times.map(() => v)
const SWELL_M = 0.6
const SWELL_S = 8
const WAVE_M = 0.8
const WAVE_S = 7
const marine: Hourly = {
  times,
  values: {
    swell_wave_height: flat(SWELL_M),
    swell_wave_period: flat(SWELL_S),
    swell_wave_direction: flat(100),
    wave_height: flat(WAVE_M),
    wave_period: flat(WAVE_S),
    wave_direction: flat(100),
    wind_wave_height: flat(0.3),
  },
}
const wind: Hourly = {
  times,
  values: { wind_speed_10m: flat(2), wind_direction_10m: flat(270) },
}
const buoy: BuoyReading = {
  status: 'ok',
  buoy: {
    id: '44099',
    name: 'Cape Henry, VA',
    at: { lat: 36.92, lon: -75.72 },
    km: 24,
  },
  at: new Date('2026-11-02T14:56:00Z'),
  waveM: BUOY_WAVE_M,
  periodS: 8,
  fromDeg: 100,
  split: null,
}
const NONE: SpotStats = { n: 0, biasFt: null, spreadFt: null, days: 0 }
const kept: SkillSample[] = [{ at: Date.UTC(2026, 10, 2, 12), forecastFt: 2, buoyFt: 2.2, rating: null }]
const sea: SurfSea = {
  status: 'ready',
  marine,
  wind,
  facing: FACING,
  facingState: 'ok',
  buoy,
}
const cam: SkyCam = {
  cam: {
    id: 'c1',
    name: 'Virginia Beach, 31st St',
    operator: 'x',
    at: SPOT,
    facing: 100,
    url: 'https://example.invalid/cam',
    access: 'free',
  },
  km: 0.4,
  where: 'here',
}
const NOW = new Date('2026-11-02T15:10:00Z')

const props = (over: Partial<SurfBodyProps> = {}): SurfBodyProps => ({
  now: NOW,
  timeZone: 'America/New_York',
  spot: SPOT,
  spotName: 'Virginia Beach',
  miles: true,
  away: null,
  sea,
  stats: NONE,
  kept,
  shoot: false,
  cam,
  ...over,
})
const render = (over: Partial<SurfBodyProps> = {}) => renderToStaticMarkup(<SurfBody {...props(over)} />)
const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')

describe('Surf page v2 (Batch N, Section 1)', () => {
  it('heads with a range, the one computed from the forecast and the band, never one number', () => {
    /* Worked out here from the fixture, not read back from the page's own helper. */
    /* Batch DRONE, Section 1: the face as src/lib/surfDay.ts surfAt takes it, the sea's parts by the per-part transform: the swell, and the rest of the whole sea at its period (the wind waves give no period of their own, so are left out); the spread against the whole sea as one part. */
    const rest = Math.sqrt(WAVE_M ** 2 - SWELL_M ** 2 - 0.3 ** 2)
    const swellFace = seaFaceFt([{ heightM: SWELL_M, periodS: SWELL_S, fromDeg: 100 }, { heightM: rest, periodS: WAVE_S, fromDeg: 100 }], FACING, 1) as number
    const wholeFace = seaFaceFt([{ heightM: WAVE_M, periodS: WAVE_S, fromDeg: 100 }], FACING, 1) as number
    const want = rangeWords(correctedRange(swellFace, Math.abs(swellFace - wholeFace), NONE))
    /* Without the buoy: with it, the head leans to it (src/core/surfNowcast.ts), and since Batch TRUTH the band follows the leaned centre. */
    const html = render({ sea: { ...sea, buoy: null } })
    const big = /<p class="dhead__big" data-shared="surf">([^<]*)<\/p>/.exec(html)?.[1]
    expect(big).toBe(want)
    expect(big).toMatch(/^\d+–\d+ ft$/)
    expect(text(html)).toMatch(/Virginia Beach · now .*Calm · glassy · 8 s/)
  })

  it('draws the band, the line, the clean stretch, now, and the buoy readings as dots', () => {
    const html = render()
    expect(html).toContain('class="dsurf__band"')
    expect(html).toContain('class="dsurf__fline"')
    expect(html).toContain('class="dsurf__clean"')
    expect(html).toContain('class="dsurf__now"')
    /* The kept 7 AM check and the live 9:56 AM reading. */
    expect(html.match(/class="dsurf__dot"/g)?.length).toBe(2)
    expect(text(html)).toContain('forecast likely range buoy, as beach faces')
  })

  /* Batch Beach, Section 2: a reading outside the likely range is never shown without saying so. */
  it('a buoy reading outside the likely range is named, with why; one inside says nothing', () => {
    expect(render()).not.toContain('data-surf-outside')
    const big = text(render({ kept: [{ at: Date.UTC(2026, 10, 2, 12), forecastFt: 2, buoyFt: 7.5, rating: null }] }))
    expect(big).toMatch(/Buoy at 7:30 AM, 7\.5 ft, above the likely range \(\d+\.\d–\d+\.\d ft\)\. The range is the forecast’s; the buoy is what the sea did, and the forecast missed that hour\./)
  })

  it('says the buoy against the forecast, its name, number and time', () => {
    const t = text(render())
    expect(t).toMatch(/Buoy reads \d+\.\d ft · 8 s/)
    expect(t).toMatch(/As faces at this beach ≈ \d+\.\d ft( · (bigger than|smaller than) forecast)?/)
    expect(t).not.toContain('in line with forecast')
    expect(t).toContain('Cape Henry 44099 · 9:56 AM')
  })

  /* Batch MAP2, Section 1 (9 Nov 12:46 PM: "Buoy reads 5.5 ft" for 44099 reading 3.3 ft): "Buoy reads" is the buoy's own height, raw. */
  it('"Buoy reads" is the raw significant height; the beach-converted number has its own label', () => {
    const html = render()
    const raw = /data-buoy-raw="true">Buoy reads (\d+\.\d) ft/.exec(html)?.[1]
    expect(raw).toBe((BUOY_WAVE_M * 3.28084).toFixed(1))
    /* Batch QA, Section 0B: the faces are worked from it and never above it (src/core/surf.ts BEACH_CAP). */
    const faces = /data-buoy-faces="true">As faces at this beach ≈ (\d+\.\d) ft/.exec(html)?.[1]
    expect(faces).toBeDefined()
    expect(Number(faces)).toBeLessThanOrEqual(Number(raw))
  })

  it('shows the cam as a link out, and no card without one', () => {
    expect(render()).toContain('href="https://example.invalid/cam"')
    /* Batch DRONE, Section 6.7: a coast cam's position is its beach's (docs/cams.md): no distance said. */
    expect(text(render())).toContain('See it yourself Virginia Beach, 31st St · faces E')
    expect(text(render())).not.toMatch(/See it yourself[^›]* mi/)
    /* A cam whose own position is known says how far it is. */
    expect(text(render({ cam: { ...cam, cam: { ...cam.cam, atIs: 'cam' } } }))).toContain('See it yourself Virginia Beach, 31st St · 0.2 mi · faces E')
    expect(text(render({ cam: null }))).not.toContain('See it yourself')
  })

  it('seven days, each with a range, the last four faded', () => {
    const html = render()
    expect(html.match(/class="dsurf__day( dsurf__day--later)?"/g)?.length).toBe(7)
    expect(html.match(/dsurf__day--later/g)?.length).toBe(4)
    expect(html.match(/class="dsurf__drange"[^>]*>\d+–\d+</g)?.length).toBe(7)
  })

  it('the light on the face only for Shoot', () => {
    expect(text(render({ shoot: true }))).toContain('Light on the face')
    expect(text(render({ shoot: false }))).not.toContain('Light on the face')
  })

  it('names the nearest surf beach when the venue is not on one', () => {
    expect(
      text(
        render({
          away: { name: 'Virginia Beach', far: '12 mi' },
          spotName: 'Virginia Beach',
        }),
      ),
    ).toContain('nearest surf beach, 12 mi')
  })

  it('a dash and the fact, never a number, with no forecast', () => {
    const t = text(render({ sea: { ...sea, status: 'ready', marine: null } }))
    expect(t).toContain('—')
    expect(t).toContain("The sea forecast didn't load · retrying")
    expect(t).not.toMatch(/\d+–\d+ ft/)
  })

  it('never calls the water safe or clear, in any state', () => {
    const all = [render(), render({ shoot: true }), render({ sea: { ...sea, marine: null } }), renderToStaticMarkup(<SurfHow sea={sea} stats={NONE} away={null} placeName="Here" />)]
    for (const html of all) expect(text(html)).not.toMatch(/\b(safe|clear|clears|all clear)\b/i)
  })

  it('how we got this: the model, the buoy check, the spread source and this spot record', () => {
    const t = text(renderToStaticMarkup(<SurfHow sea={sea} stats={NONE} away={null} placeName="Here" />))
    expect(t).toContain('Open-Meteo Marine')
    expect(t).toContain('NDBC 44099')
    expect(t).toContain(SURF_SPREAD_SOURCE)
    expect(t).toContain('This spot: no history here yet')
  })

  it('how we got this names the region’s factor and the 6 h lean to the buoy (Batch Beach, Section 2)', () => {
    const t = text(renderToStaticMarkup(<SurfHow sea={{ ...sea, factor: 2.5 / 3 }} stats={NONE} away={null} placeName="Here" spot={SPOT} />))
    expect(t).toContain('times 0.83: Virginia Beach, from 1 look at the beach set against the buoy, provisional until 3')
    expect(t).toContain('the forecast leans to the buoy')
    expect(t).toContain('6 h after it')
  })
})

/*
 * ONE SURF SERIES (Batch DRONE, Section 1.6; 16 Nov 11:02 AM the map's
 * crosshair said "swell 1.6 ft 4 s", the page "0.7 ft 12 s"). The map at the
 * spot now reads swellOf(seaNow(...)) (src/components/WindLayerV3.tsx); the
 * page draws that same part. The reading is 44099's at 15:26Z that day
 * (tests/data/surf-2026-11-16/44099.spec), on this file's forecast.
 */
describe('one surf series (Batch DRONE, Section 1.6)', () => {
  /* SIMPLE-7b: the part that drives the call is 44099's 5.6 s NE wind sea (3.6 ft), not its 0.7 ft 12 s swell (tests/surfVb8Dec.test.ts). */
  it('the Surf page draws the part the map says at the spot, 44099\'s own 3.6 ft · 6 s', () => {
    const b: BuoyReading = { ...buoy, waveM: 1.2, periodS: 6, fromDeg: 44, split: { swellM: 0.2, swellS: 11.8, swellFrom: 'ENE', windWaveM: 1.1, windWaveS: 5.6, windWaveFrom: 'NE' } }
    const now = new Date((buoy as { at: Date }).at.getTime() + 36 * 60_000)
    const s16: SurfSea = { ...sea, buoy: b, buoys: [] }
    const swell = swellOf(seaNow(s16, now).parts, s16.facing)
    expect(swell === null ? null : partWords(swell)).toBe('3.6 ft · 6 s')
    const html = renderToStaticMarkup(<SurfBody now={now} timeZone="America/New_York" spot={SPOT} spotName="Virginia Beach" away={null} sea={s16} stats={NONE} kept={[]} shoot={false} cam={null} miles />)
    expect(html).toContain('3.6 ft · 6 s')
  })
})

/*
 * Batch FIX, Section 3.3: the page's head is the call every screen reads
 * (src/lib/useSurfNow.ts surfNowFrom), with the same station's wind near now.
 * A fixture report: 15 kt from the NE, ten minutes old, over this file's
 * light-offshore forecast.
 */
describe('one surf series (Batch FIX, Section 3.3)', () => {
  const station = { at: new Date(NOW.getTime() - 10 * 60_000), mps: 15 * 0.514444, fromDeg: 45, gustMps: null }
  it('with the station the head says what surfNowFrom says with it: chopped, never clean', () => {
    const read = surfNowFrom(sea, NONE, NOW, 'America/New_York', station)
    const call = read.week[0].call
    expect(call?.quality).not.toBe(null)
    const html = render({ station })
    expect(html).toContain(`data-shared="surf">${call?.words}<`)
    expect(html).toContain(`>${call?.quality}<`)
    expect(read.now?.clean).toBe(false)
  })
  it('without it, the forecast’s light offshore wind: no chop words', () => {
    expect(surfNowFrom(sea, NONE, NOW, 'America/New_York').week[0].call?.choppy).toBe(false)
    expect(render()).not.toContain('Poor · choppy')
  })
  /* SIMPLE-7, S2.5: one surf object. Given the home's read (useSurfNow), the page prints it, never a sum of its own. */
  it('given the one surf read, the head prints that read, not one worked again from the sea', () => {
    const own = surfNowFrom(sea, NONE, NOW, 'America/New_York')
    const call = own.week[0].call!
    const read = { ...own, week: [{ ...own.week[0], call: { ...call, words: '7–9 ft', quality: 'Good' as const } }, ...own.week.slice(1)] }
    const html = render({ read })
    expect(html).toContain('data-shared="surf">7–9 ft<')
    expect(html).toContain('>Good<')
  })
})

/* Batch FIX, Section 4: the header carries the water line (src/components/WaterLine.tsx), under the size line. */
describe('the water line in the header', () => {
  it('sits under the size', () => {
    const html = render({ water: <span className="dhead__line" data-water="coops">Water 58° · 4/3</span> })
    const size = html.indexOf('class="dhead__line"')
    expect(size).toBeGreaterThan(-1)
    expect(html.indexOf('Water 58° · 4/3')).toBeGreaterThan(size)
  })
})
