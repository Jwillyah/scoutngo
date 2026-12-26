import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SURF_DETAIL_PAGE } from '../src/config/flags.ts'
import { leadSwell, OUT_TO_SEA, partKindWord, partRowWords, swellOf, TOWARD_BEACH_DEG, WIND_WAVES, type SwellPart } from '../src/core/surfReads.ts'
import type { WindTag } from '../src/core/briefing.ts'
import { STAYS_OFFSHORE, swellRows, windTileWords, windTurn } from '../src/lib/surfGlass.ts'
import type { RangeHour } from '../src/lib/surfPageData.ts'

/*
 * POLISH-3, SECTION 3 (the Surf pages), the parts worked in code: the swell
 * that matters, the wind card's turn, the hidden detail page, and the room
 * under the last card. A FIXTURE, NOT AN OBSERVATION: the 25 Dec 11:15
 * Sandbridge sea as the batch describes it (a 5.6 ft 5 s wind chop from the
 * WNW blowing out to sea, the 2.6 ft 12 s ESE swell), on a beach facing 100°.
 */

const FACING = 100
const CHOP: SwellPart = { name: WIND_WAVES, ft: 5.6, periodS: 5, fromDeg: 292.5 }
const SWELL: SwellPart = { name: 'Swell', ft: 2.6, periodS: 12, fromDeg: 112.5 }

describe('POLISH-3 3: the Swell tile leads with the swell that matters', () => {
  it('25 Dec: the 2.6 ft 12 s ESE swell leads, not the bigger wind chop blowing out to sea', () => {
    expect(leadSwell([CHOP, SWELL], FACING)).toBe(SWELL)
    const rows = swellRows([CHOP, SWELL], FACING)
    expect(rows.map((p) => p.ft)).toEqual([2.6, 5.6])
    /* The chop's row says what it is, and that it blows out to sea. */
    expect(partRowWords(rows[1], FACING)).toBe(`wind chop · ${OUT_TO_SEA}`)
    expect(partKindWord(rows[0])).toBe('groundswell')
  })
  it('the biggest of the parts heading for the beach, within 90° of its facing', () => {
    const small = { name: 'Swell 2', ft: 1.2, periodS: 14, fromDeg: 90 }
    const big = { name: 'Swell', ft: 2.0, periodS: 8, fromDeg: 100 + TOWARD_BEACH_DEG }
    const past = { name: 'Swell 3', ft: 3.0, periodS: 9, fromDeg: 100 + TOWARD_BEACH_DEG + 1 }
    expect(leadSwell([small, big, past], FACING)).toBe(big)
  })
  it('a wind sea heading for the beach can lead, and is said as chop', () => {
    const onshoreChop = { name: WIND_WAVES, ft: 3.0, periodS: 4, fromDeg: 60 }
    const lead = leadSwell([onshoreChop, SWELL], FACING)
    expect(lead).toBe(onshoreChop)
    expect(partKindWord(lead!)).toBe('wind chop')
  })
  it('no facing, or nothing heading in: the part that drives the call, as before', () => {
    expect(leadSwell([CHOP, SWELL], null)).toBe(swellOf([CHOP, SWELL], null))
    const out = [CHOP, { ...SWELL, fromDeg: 270 }]
    expect(leadSwell(out, FACING)).toBe(swellOf(out, FACING))
    expect(leadSwell([], FACING)).toBeNull()
  })
})

/* An hour of the series with only what windTurn reads: its time and its side. */
const hour = (iso: string, side: WindTag | null) => ({ at: new Date(iso), side }) as unknown as RangeHour
const TZ = 'America/New_York'

describe('POLISH-3 3: the wind card says the turn, or that it stays offshore all day', () => {
  /* 25 Dec 2026, EST (UTC-5): 11 AM local is 16:00 UTC; the hours sit at half past. */
  const NOW = new Date('2026-12-25T16:10:00Z')
  const day = (sides: (WindTag | null)[]) => sides.map((s, k) => hour(new Date(Date.UTC(2026, 11, 25, 15, 30) + k * 3_600_000).toISOString(), s))

  it('offshore every hour left in the day, and the forecast runs past midnight: stays offshore all day', () => {
    const series = day(Array.from({ length: 18 }, () => 'Offshore' as WindTag))
    expect(windTurn(series, NOW, TZ)).toEqual({ side: 'offshore', turn: null, allDay: true })
    const w = windTurn(series, NOW, TZ)
    expect(windTileWords(9, '9 kt W', w.side, w.turn, FACING, 270, 'Cape Henry', w.allDay)).toEqual({ lead: null, side: 'offshore', small: 'Cape Henry · stays offshore all day' })
    expect(windTileWords(9, '9 kt W', w.side, w.turn, FACING, 270, null, w.allDay).small).toBe(STAYS_OFFSHORE)
  })
  it('it turns onshore: the hour it begins, worked from the series, "turns onshore ~2 PM"', () => {
    /* 15:30 UTC is 10:30 AM; the fifth hour, 19:30 UTC, is 2:30 PM local, said at 2 PM. */
    const series = day(['Offshore', 'Offshore', 'Offshore', 'Cross-offshore', 'Onshore', 'Onshore', ...Array.from({ length: 12 }, () => 'Onshore' as WindTag)])
    const w = windTurn(series, NOW, TZ)
    expect(w).toEqual({ side: 'offshore', turn: 'turns onshore ~2 PM', allDay: false })
    expect(windTileWords(9, '9 kt W', w.side, w.turn, FACING, 270, 'Cape Henry', w.allDay).small).toBe('Cape Henry · turns onshore ~2 PM')
  })
  it('cross-shore later, or a forecast that stops before the day ends: never "stays offshore all day"', () => {
    const cross = day(['Offshore', 'Offshore', 'Cross', ...Array.from({ length: 15 }, () => 'Cross' as WindTag)])
    expect(windTurn(cross, NOW, TZ).allDay).toBe(false)
    expect(windTileWords(9, '9 kt W', 'offshore', null, FACING, 270, 'Cape Henry', false).small).toBe('Cape Henry · no onshore turn')
    const short = day(['Offshore', 'Offshore', 'Offshore', 'Offshore'])
    expect(windTurn(short, NOW, TZ)).toEqual({ side: 'offshore', turn: null, allDay: false })
  })
})

describe('POLISH-3 3: the blue Surf page is hidden, the Surf page keeps what it had', () => {
  it('the flag is off, and the page opens the glass page with no way to the detail page', () => {
    expect(SURF_DETAIL_PAGE).toBe(false)
    const src = readFileSync('src/components/SurfPageV2.tsx', 'utf8')
    expect(src).toMatch(/useState\(SURF_PAGE_OLD_FIRST && SURF_DETAIL_PAGE\)/)
    expect(src).toMatch(/const openMore = SURF_DETAIL_PAGE \? \(\) => setMore\(true\) : null/)
    expect(src).toMatch(/<SurfGlass [^\n]*onMore=\{openMore\}/)
    /* The chart is the detail page's own component, one file, both pages (no second copy). */
    expect(src).toMatch(/import \{ TodayChart \} from '\.\/SurfRangeChart\.tsx'/)
    expect(src).not.toMatch(/function TodayChart/)
  })
  it('the foot never covers the last tile: a spacer the home bar\'s inset tall, and the Today chart\'s words at 12 px or more', () => {
    const css = readFileSync('src/styles/surf-glass.css', 'utf8')
    expect(css).toMatch(/\.sglass \.ppage__body::after \{\n {2}flex: none;\n {2}height: calc\(var\(--safe-bottom\) \+ 12px\);\n {2}content: '';\n\}/)
    expect(css).toMatch(/scroll-padding-bottom: calc\(var\(--safe-bottom\) \+ 24px\)/)
    /* 13 in the 340-wide drawing at about 324 px across is 12.4 px on screen. */
    const px = Number(/\.sglass \.dsurf__axis \{\n {2}font-size: (\d+)px;/.exec(css)?.[1])
    expect((px * 324) / 340).toBeGreaterThanOrEqual(12)
  })
})
