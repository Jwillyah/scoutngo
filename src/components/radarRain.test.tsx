import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { HOUR_MS, RAIN_AHEAD_H, RAIN_PAST_H, rainSpan } from '../core/layerTimeline.ts'
import { hoursOnBar } from '../lib/useLayerHours.ts'
import { RadarLegend } from './WeatherLayerCard.tsx'
import { radarFrames } from '../core/radarFrames.ts'

/*
 * Batch FIX, Section 2.5: radar on the bar. Under the radar's own frames, the
 * chance of rain at the spot by the hour, the past 2 h and the next 24, from
 * the briefing's answer (precipitation_probability) the app already asks.
 */
const NOW = new Date('2026-11-17T12:05:00Z')

describe("radar's rain strip", () => {
  it('spans the past 2 h and the next 24, from the hour, with now along it', () => {
    const { span, nowX } = rainSpan(NOW)
    expect(span.from.toISOString()).toBe('2026-11-17T10:00:00.000Z')
    expect(span.hours).toBe(RAIN_PAST_H + RAIN_AHEAD_H)
    expect(nowX).toBeCloseTo((2 * 60 + 5) / (26 * 60))
  })

  it('a bar for each hour the forecast said, none where it did not, never a zero for a gap', () => {
    const { span, nowX } = rainSpan(NOW)
    /* The briefing's hours from midnight GMT; 40% from 11:00, nothing said at 13:00. */
    const times = Array.from({ length: 48 }, (_, i) => Date.parse('2026-11-17T00:00:00Z') + i * HOUR_MS)
    const pp = times.map((t) => (t === Date.parse('2026-11-17T13:00:00Z') ? null : t >= Date.parse('2026-11-17T11:00:00Z') ? 40 : 10))
    const values = hoursOnBar({ times, values: { precipitation_probability: pp } }, 'precipitation_probability', span)
    expect(values.slice(0, 4)).toEqual([10, 40, 40, null])
    const html = renderToStaticMarkup(<RadarLegend frames={null} calls={[]} strikes={[]} timeZone="America/New_York" rain={{ values, span, nowX }} />)
    expect(html).toContain('data-rain-band="25"')
    /* Batch SIMPLE-5 (SIMPLE-4 leftover): the forecast's chance at the spot, named as the forecast's, never "Rain up to". */
    expect(html).toContain('Chance of rain next 24 h: 40%')
    expect(html).not.toContain('Rain up to')
    /* B3.5: the legend has its units and its numbers. */
    expect(html).toContain('data-legend-unit="in/h"')
    expect(html).toMatch(/class="wlay__unit"[^>]*>in\/h</)
    expect(html).toContain('class="wlay__rainnow"')
    expect(html).not.toMatch(/safe|clear/i)
  })

  it("Batch SIMPLE-4 2.2: the slider is the list's frames, starts on the newest scan with its own time, and says how many are in hand", () => {
    const newest = 1_796_091_000
    const frames = radarFrames(
      {
        host: 'https://api.librewxr.net',
        past: Array.from({ length: 12 }, (_, i) => ({ time: newest - (11 - i) * 600, path: `/v2/radar/${newest - (11 - i) * 600}` })),
        nowcast: Array.from({ length: 6 }, (_, i) => ({ time: newest + (i + 1) * 600, path: `/v2/radar/${newest + (i + 1) * 600}` })),
      },
      null,
    )
    const ready = frames.map((_, i) => i >= 9 && i <= 11)
    const html = renderToStaticMarkup(<RadarLegend frames={frames} ready={ready} calls={[]} strikes={[]} timeZone="America/New_York" />)
    expect(html).toContain('data-radar-frames="18"')
    expect(html).toContain('data-radar-ready="3"')
    expect(html).toContain('3/18 in')
    /* 02:10 GMT is 9:10 PM in Virginia Beach on 30 Nov. */
    expect(html).toContain(`data-radar-frame="${new Date(newest * 1000).toISOString()}"`)
    expect(html).toMatch(/9:10\s?PM · radar, latest/)
    expect(html).toContain('max="17"')
    expect(html).not.toMatch(/safe|clear/i)
    /* Every frame in hand: no count. And no list yet, or an empty one, says so. */
    expect(renderToStaticMarkup(<RadarLegend frames={frames} ready={frames.map(() => true)} calls={[]} strikes={[]} timeZone="America/New_York" />)).not.toContain(' in<')
    expect(renderToStaticMarkup(<RadarLegend frames={[]} calls={[]} strikes={[]} timeZone="America/New_York" />)).toContain('data-radar-frames="0"')
  })

  it('says so when the forecast said nothing, and shows no strip before the answer', () => {
    const { span, nowX } = rainSpan(NOW)
    const html = renderToStaticMarkup(<RadarLegend frames={null} calls={[]} strikes={[]} timeZone="America/New_York" rain={{ values: Array.from({ length: span.hours }, () => null), span, nowX }} />)
    expect(html).toContain('data-rain-band="0"')
    expect(html).toContain('Chance of rain next 24 h: —')
    expect(html).toContain('the forecast did not say')
    expect(renderToStaticMarkup(<RadarLegend frames={null} calls={[]} strikes={[]} timeZone="America/New_York" />)).not.toContain('wlay__rain')
  })
})
