import { describe, expect, it } from 'vitest'
import { pinExtrasShown, sunMoonLinesShown, type MapWeatherLayer } from './mapLines.ts'

/* Batch SIMPLE-2, Section 5.4 (Trey and Jwilly): no dashed sun or moon line over the radar or the clouds. */
describe('the sun and moon lines and a weather layer', () => {
  it('radar and clouds: no lines', () => {
    expect(sunMoonLinesShown('radar')).toBe(false)
    expect(sunMoonLinesShown('clouds')).toBe(false)
  })
  it('wind and tide, the other layers of the bar: no lines either', () => {
    expect(sunMoonLinesShown('wind')).toBe(false)
    expect(sunMoonLinesShown('tide')).toBe(false)
  })
  it('no layer: the lines as the shooter set them', () => {
    expect(sunMoonLinesShown('off')).toBe(true)
  })
  it('every layer the map has is decided (the type and the list agree)', () => {
    const all: MapWeatherLayer[] = ['off', 'radar', 'wind', 'clouds', 'tide']
    expect(all.filter(sunMoonLinesShown)).toEqual(['off'])
  })
})

/*
 * Batch SIMPLE-4, Section 2.4: the sun line, the shadow lines, the moon lines and the
 * planner's circles, hidden whenever any weather layer is on. Before, the shadows and
 * the positions had their own switches and stayed over the radar, and the storm layers
 * (lightning, warnings, tracks) were not counted at all.
 */
describe('everything drawn from the pin and a weather layer', () => {
  const all: MapWeatherLayer[] = ['off', 'radar', 'wind', 'clouds', 'tide']
  it('any layer of the bar: nothing from the pin', () => {
    expect(all.filter((l) => pinExtrasShown(l, false))).toEqual(['off'])
  })
  it('a storm layer alone (lightning, warnings, tracks): nothing from the pin either', () => {
    expect(all.filter((l) => pinExtrasShown(l, true))).toEqual([])
  })
})
