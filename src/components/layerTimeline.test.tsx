import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { barSpan, KT_PER_MPS, type WindHour } from '../core/layerTimeline.ts'
import { WIND_BAR_FIVE_DAY } from '../config/flags.ts'
import { LayerMarker } from './LayerMarker.tsx'
import { LayerMenu, LayerTimeline } from './LayerTimeline.tsx'

/* Batch DRONE, Section 3 (boards Wind_Bar_7, Map_Timeline_Wind, Map_Timeline_Tide): one bar for every layer, one marker. */
const TZ = 'America/New_York'
const NOW = new Date('2026-11-16T16:05:00Z')
const span = barSpan(NOW, TZ)
const SPOT = { lat: 36.8222, lon: -75.9743 }
const noop = () => {}
const hours: WindHour[] = Array.from({ length: span.hours }, (_, i) => ({ mps: (8 + (i % 24 === 14 ? 6 : 0)) / KT_PER_MPS, gustMps: 13 / KT_PER_MPS, fromDeg: 337.5 }))

const wind = (limitMps: number | null) =>
  renderToStaticMarkup(
    <LayerTimeline
      layer="wind"
      span={span}
      at={NOW}
      now={NOW}
      timeZone={TZ}
      lat={SPOT.lat}
      lon={SPOT.lon}
      onAt={noop}
      onHold={noop}
      onPick={noop}
      wind={{ hours, unit: 'kt', limitMps, levelFt: 0, onLevel: noop, model: 'blend', onModel: noop }}
    />,
  )

describe('the timeline bar, wind', () => {
  const html = wind(23 / KT_PER_MPS)
  it('the row: play, the time, now, the layer chips', () => {
    expect(html).toContain('aria-label="Play the wind"')
    expect(html).toMatch(/class="ltl__time"[^>]*>Mon 11:05 AM</)
    expect(html).toContain('<span class="ltl__now">now</span>')
  })
  /* Batch SIMPLE-2, Section 5 (board Wind_Map): Wind · Radar · Clouds as one pill, the one on in white; ⋯ for the height, the model, the tide and Layers off. */
  it('the chips: Wind · Radar · Clouds in that order, Wind on, and ⋯ with the height', () => {
    const chips = [...html.matchAll(/data-layer-pick="(\w+)"[^>]*>(\w+)</g)].map((m) => `${m[1]}:${m[2]}`)
    /* SIMPLE-8c decisions, 1: Off is the row's last chip, never the one on. */
    expect(chips).toEqual(['wind:Wind', 'radar:Radar', 'clouds:Clouds', 'off:Off'])
    expect(html).toMatch(/aria-checked="true" class="ltl__chip ltl__chip--on" data-layer-pick="wind"/)
    expect(html.match(/ltl__chip--on/g)?.length).toBe(1)
    expect(html).toMatch(/data-layer-more[^>]*data-level-chip[^>]*aria-label="More: height surface, model Blend, other layers"/)
    /* The menu is closed until ⋯ is tapped: no tide in the row; Off is its chip (SIMPLE-8c decisions, 1). */
    expect(html).not.toContain('data-layer-pick="tide"')
    expect(html.match(/data-wind-off/g)?.length).toBe(1)
    expect(html).toMatch(/aria-checked="false" class="ltl__chip ltl__chip--off" data-layer-pick="off" data-wind-off=""/)
  })
  /* Batch SIMPLE-3, 5b (board Wind_Bar_8): day tabs under one day of 24 hourly bars. */
  it('day tabs Mon to Fri with each day’s top wind, a slider, a 44 px handle', () => {
    const tabs = [...html.matchAll(/data-day-tab="(\d)"[^>]*><span class="dbar__tabday">(\w+)<\/span><span class="dbar__tabsub num">([^<]+)</g)].map((m) => `${m[2]} ${m[3]}`)
    expect(tabs).toEqual(['Mon max 14 kt', 'Tue max 14 kt', 'Wed max 14 kt', 'Thu max 14 kt', 'Fri max 14 kt'])
    expect(html).toContain('role="slider"')
    expect(html).toContain('aria-selected="true" class="dbar__tab dbar__tab--on" data-day-tab="0"')
    expect(html).toContain('data-timeline-thumb')
    expect(html).toContain('data-timeline-handle')
  })
  it('the header: the time, and under it the hour’s value, direction and gusts', () => {
    expect(html).toMatch(/data-bar-value[^>]*>8 kt NNW · gusts 13</)
  })
  it('one day only: 24 bars, 8 arrows every third hour, caps, the limit at the right end, no flag, no key line', () => {
    expect(html.match(/class="ltl__arrow"/g)?.length).toBe(8)
    expect(html.match(/class="ltl__bar ltl__bar--b1"/g)?.length).toBe(23)
    expect(html.match(/class="ltl__bar ltl__bar--b2"/g)?.length).toBe(1)
    /* No cap where the gust said (13) is under the wind: the 14 kt hour. */
    expect(html.match(/class="ltl__cap"/g)?.length).toBe(23)
    expect(html).toContain('class="ltl__limit"')
    expect(html).toMatch(/data-drone-limit="true" data-side="right"[^>]*>drone limit 23</)
    expect(html).not.toContain('data-time-flag')
    expect(html).not.toContain('data-timeline-legend')
  })
  it('no limit line without a drone with a rating', () => {
    const h = wind(null)
    expect(h).not.toContain('ltl__limit')
    expect(h).not.toContain('drone limit')
  })
  it('the old five-day bar is behind WIND_BAR_FIVE_DAY, off', () => {
    expect(WIND_BAR_FIVE_DAY).toBe(false)
  })
  it('the colours are tokens, never a literal', () => {
    expect(html).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(/i)
  })
})

describe('the timeline bar, tide', () => {
  const high0 = Date.parse('2026-11-16T13:12:00Z')
  const curve = Array.from({ length: 6 * 24 * 10 }, (_, i) => {
    const t = span.from.getTime() - 12 * 3_600_000 + i * 6 * 60_000
    return { at: new Date(t), feet: 1.75 + 1.25 * Math.cos(((t - high0) / (12.42 * 3_600_000)) * 2 * Math.PI) }
  })
  const extremes = [
    { at: new Date('2026-11-16T13:12:00Z'), feet: 3.0, kind: 'high' as const },
    { at: new Date('2026-11-16T19:24:00Z'), feet: 0.5, kind: 'low' as const },
  ]
  const html = renderToStaticMarkup(<LayerTimeline layer="tide" span={span} at={NOW} now={NOW} timeZone={TZ} lat={SPOT.lat} lon={SPOT.lon} onAt={noop} onHold={noop} onPick={noop} tide={{ curve, extremes, problem: null }} />)
  it('a filled curve, the nights shaded, the day’s high and low under it', () => {
    expect(html).toContain('class="ltl__water"')
    expect(html).toContain('class="ltl__waterline"')
    expect(html.match(/class="ltl__night"/g)?.length).toBe(6)
    expect(html).toContain('High 3.0 ft 8:12a · Low 0.5 ft 2:24p · shaded = night')
    /* The tide is under ⋯: none of the three chips is on, and ⋯ has no height (the tide has none). */
    expect(html).not.toContain('ltl__chip--on')
    expect(html).toContain('aria-label="More layers"')
    expect(html).not.toContain('Surface')
  })
  it('says why when there is no curve', () => {
    const h = renderToStaticMarkup(<LayerTimeline layer="tide" span={span} at={NOW} now={NOW} timeZone={TZ} lat={SPOT.lat} lon={SPOT.lon} onAt={noop} onHold={noop} onPick={noop} tide={{ curve: [], extremes: [], problem: 'No tide station near here' }} />)
    expect(h).toContain('No tide station near here')
  })
})

describe('the timeline bar, clouds', () => {
  it('the same bar with a % band', () => {
    const html = renderToStaticMarkup(<LayerTimeline layer="clouds" span={span} at={new Date(NOW.getTime() + 3 * 3_600_000)} now={NOW} timeZone={TZ} lat={SPOT.lat} lon={SPOT.lon} onAt={noop} onHold={noop} onPick={noop} percent={Array.from({ length: 120 }, (_, i) => (i % 3 === 0 ? null : 40))} />)
    /* One day of it (Tue's hours at 3 of 3 are null, so 16 of 24 on Monday); the value line says the hour. */
    expect(html.match(/class="ltl__pct"/g)?.length).toBe(16)
    expect(html).toContain('data-day-bar="clouds"')
    expect(html).toMatch(/data-bar-value[^>]*>(40% cloud cover|cloud cover: the forecast did not say)</)
    expect(html).toContain('>40% cloud<')
    expect(html).not.toMatch(/\bavg\b/)
    /* Away from now: "now" is a button back to it, 44 px (timeline.css). */
    expect(html).toContain('aria-label="Back to now"')
  })
  it('SIMPLE-8, 1.5: a high-only hour says the readout\'s words, "Thin high cloud · sky shows through", never "100% cloud cover"', () => {
    const at = new Date(NOW.getTime() + 3 * 3_600_000)
    const n = span.hours
    const html = renderToStaticMarkup(
      <LayerTimeline layer="clouds" span={span} at={at} now={NOW} timeZone={TZ} lat={SPOT.lat} lon={SPOT.lon} onAt={noop} onHold={noop} onPick={noop} percent={Array.from({ length: n }, () => 100)} cloudLayers={[Array.from({ length: n }, () => 0), Array.from({ length: n }, () => 5), Array.from({ length: n }, () => 100)]} />,
    )
    expect(html).toMatch(/data-bar-value[^>]*>Thin high cloud · sky shows through</)
    expect(html).not.toContain('100% cloud cover')
  })
  it('SIMPLE-8, 1.5: the clouds readout wraps between its parts ("Thin high cloud ·" over "sky shows through"), never cut', () => {
    const html = renderToStaticMarkup(<LayerMarker map={null} at={SPOT} lines={['Thin high cloud · sky shows through', 'low 0% · mid 0% · high 100%']} layer="clouds" atSpot />)
    expect(html).toContain('<span class="lmark__seg">Thin high cloud ·</span> <span class="lmark__seg">sky shows through</span>')
    expect(html).not.toContain('…')
    /* SIMPLE-8 3.4: wind wraps the same way ("8 kt NNE ·" over "gusts 12"), once gusts are spelled out. */
    expect(renderToStaticMarkup(<LayerMarker map={null} at={SPOT} lines={['5 kt SSW · gusts 9']} layer="wind" atSpot />)).toContain('<span class="lmark__seg">5 kt SSW ·</span> <span class="lmark__seg">gusts 9</span>')
  })
})

describe('the one marker', () => {
  it('a ring at the point and its readout beside it', () => {
    const html = renderToStaticMarkup(<LayerMarker map={null} at={SPOT} lines={['9 kt NNW · gusts 13', 'swell 0.7 ft 12 s ENE', 'KNTU 13 kt N · 1 h ago']} layer="wind" atSpot />)
    expect(html).toContain('data-layer-marker="wind"')
    expect(html).toContain('data-marker-readout="wind"')
    expect(html).toContain('<p class="lmark__line lmark__line--value"><span class="lmark__seg">9 kt NNW ·</span> <span class="lmark__seg">gusts 13</span></p>')
    expect(html).toContain('lmark__line--second">swell 0.7 ft 12 s ENE')
    expect(html).toContain('lmark__line--third">KNTU 13 kt N · 1 h ago')
  })
  it('nothing without a point', () => {
    expect(renderToStaticMarkup(<LayerMarker map={null} at={null} lines={['x']} layer="tide" atSpot={false} />)).toBe('')
  })
})

/*
 * Batch SIMPLE-4, Section 2.1 (gate 30 Nov, from the home-screen icon: "Surface … cannot be
 * tapped: at [223,47,353,91], under button.pill-venue"). The ⋯ menu was seven items in one
 * column, opening upward to the top bar; its groups sit side by side now, so it is three
 * items high at most and fits at the foot of any phone (tests/layerMenu.test.ts holds where).
 */
describe('the ⋯ menu', () => {
  const groups = (html: string) => html.split('class="ltl__menucol"').slice(1).map((g) => (g.match(/class="ltl__item/g) ?? []).length)
  it('with the wind: Height, Model and Layers side by side, never more than three items high', () => {
    const html = renderToStaticMarkup(<LayerMenu layer="wind" wind={{ levelFt: 0, onLevel: noop, model: 'blend', onModel: noop }} onPick={noop} onClose={noop} />)
    expect(groups(html)).toEqual([2, 3, 1])
    expect(html).toMatch(/data-level-pick="0"[^>]*>Surface</)
    expect(html).toMatch(/data-model-pick="hrrr"[^>]*>HRRR</)
    /* SIMPLE-8c decisions, 1: "remove More › Off"; the chip row has it. */
    expect(html).not.toContain('data-wind-off')
    expect(html).not.toContain('Layers off')
  })
  it('without the wind (clouds, tide): one group, Tide (Layers off is the chip row\'s Off now)', () => {
    const html = renderToStaticMarkup(<LayerMenu layer="clouds" onPick={noop} onClose={noop} />)
    expect(groups(html)).toEqual([1])
    expect(html).not.toContain('data-wind-off')
  })
})
