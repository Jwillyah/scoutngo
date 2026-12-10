import { getPosition, getTimes } from 'suncalc'
import { describe, expect, it } from 'vitest'
import { eventCall } from '../src/core/briefing.ts'
import type { FireVerdict } from '../src/core/fireOutlook.ts'
import { eventFace } from '../src/core/skyFace.ts'
import { colorHeadline } from '../src/core/skyPage.ts'
import { confidenceLine, skyStep } from '../src/core/skyStep.ts'
import { formatClock } from '../src/core/timezone.ts'

/*
 * 9 DEC, 4:33 PM, NEAR NORFOLK (Batch SIMPLE-8b, 1.10): the Sky page said
 * "A little ●●○○○ · could go 1–3" and "thin high cloud" over WHY "Clouds at
 * all 3 levels · not expected to light". The sky went solid overcast, no
 * colour (photo ~5:10): Flat. The page contradicted itself: the word was
 * lifted by one model of five, the why read the models' mean sky, which lit
 * nothing.
 *
 * ONE RULE (src/core/skyStep.ts): when the mean sky was read and lights
 * nothing, the step is Flat. The why and the word read the same field.
 * Nothing was recorded that evening but the page's words: the sky is built
 * to say exactly them.
 */
const TZ = 'America/New_York'
const venue = { lat: 36.85, lon: -76.29 }
const sunset = getTimes(new Date('2026-12-09T17:00:00Z'), venue.lat, venue.lon).sunset as Date
const sun = getPosition(sunset, venue.lat, venue.lon)
const at = (hhmm: string) => new Date(`2026-12-09T${hhmm}-05:00`)
const clock = (d: Date) => formatClock(d, TZ)

/* Cloud at all three levels, none lit; a part gap toward the sun under the high cloud (the lead layer). */
const layer = (l: 'low' | 'mid' | 'high', heightM: number, cover: number, fires: boolean) => ({
  layer: l,
  heightM,
  cover,
  canvas: cover >= 10,
  reachKm: null,
  strip: null,
  times: null,
  open: fires ? 0.7 : 0.3,
  gap: 'partial' as const,
  gapBy: null,
  pastPath: false,
  openBy: null,
  under: [],
  hiddenBy: null,
  fires,
  why: fires ? null : ('none' as const),
})
const verdictOf = (agree: number, fires: boolean, glowAgree = 0) =>
  ({
    word: 'unlikely',
    line: `Color unlikely: only ${agree} of 5 models see lit high cloud`,
    agree,
    of: 5,
    perLayer: [],
    models: [],
    sky: { model: 'sky', fires, layers: [layer('high', 8000, 60, fires), layer('mid', 3000, 50, false), layer('low', 1000, 40, false)] },
    why: null,
    station: null,
    afterglow: { sky: { cover: 40, canvas: 1, gap: 0.3, fires: false, belt: false, score: 0.1 }, agree: glowAgree, of: 5, best: false, counts: glowAgree >= 2, window: { from: new Date(sunset.getTime() + 2 * 60_000), to: new Date(sunset.getTime() + 15 * 60_000) }, sunAzDeg: sun.azimuth, overWater: false },
  }) as unknown as FireVerdict

const face = (v: FireVerdict) => {
  const read = eventCall(v, 'sunset', sunset, at('16:33:00'))
  return { read, f: eventFace({ kind: 'sunset', event: sunset, read, verdict: v, doubt: null, fog: null, sun, station: null, facingDeg: null, miles: true, loading: false, clock }) }
}

describe('9 Dec 4:33 PM: the word and its why are one rule', () => {
  it('the evening as the page showed it: one model of five lights the high cloud, the mean sky lights nothing', () => {
    const { read, f } = face(verdictOf(1, false, 1))
    expect(read.call).toBe('Skip')
    expect(read.meanLit).toBe(false)
    expect(f.why).toBe('Clouds at all 3 levels · not expected to light.')
    /* It said "A little" (step 2) over that why. Now Flat; the one model stays in the range. */
    expect(colorHeadline(read)).toBe('Flat')
    expect(skyStep(read)).toBe(1)
    expect(confidenceLine(read)).toBe('could go 1–2')
  })
  it('a why that says it will not light never sits under a word above Flat, whatever the models count', () => {
    let looked = 0
    for (const agree of [0, 1, 2])
      for (const glow of [0, 1, 2])
        for (const fires of [false, true]) {
          const { read, f } = face(verdictOf(agree, fires, glow))
          if (read.call !== 'Skip') continue
          looked += 1
          if (/not expected to light|no gap toward the sun expected/.test(f.why ?? '')) expect(skyStep(read), `${agree} ${glow} ${fires} ${f.why}`).toBe(1)
          /* A mean sky that lights keeps "A little" under a Skip (6 Dec's evening, tests/skyPage1206.test.ts). */
          if (fires) expect(skyStep(read)).toBe(2)
        }
    expect(looked).toBeGreaterThan(9)
  })
})
