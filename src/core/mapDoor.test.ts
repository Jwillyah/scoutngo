import { describe, expect, it } from 'vitest'
import { mapDoor, type MapDoorPage } from './mapDoor.ts'
import { WEATHER_MAP_LAYERS } from './weatherMapRoute.ts'

/*
 * Addendum 4, E3: the map icon on Sky color and the Surf tabs opened the old
 * planner map. Each page's map control: the Weather map on the layer that
 * fits the page; the planner only for the Drone page and the sun-and-moon page.
 */
describe("a page's map control opens the right map", () => {
  it('Surf, Tide, Wind and Buoys: the Weather map on Wind', () => {
    for (const p of ['surf', 'tides', 'wind', 'buoys'] as const) expect(mapDoor(p)).toBe('wind')
  })
  it('Sky color: the Weather map on Clouds', () => {
    expect(mapDoor('sky-fire')).toBe('clouds')
  })
  it("the Weather page (its rain): the Weather map on Radar", () => {
    expect(mapDoor('weather')).toBe('radar')
  })
  it('Drone and Sun, moon, night keep the planner map (its sun and moon lines)', () => {
    expect(mapDoor('drone')).toBe('planner')
    expect(mapDoor('sky-night')).toBe('planner')
  })
  it('every Weather-map answer is one of its layers, and none is Fish', () => {
    const pages: MapDoorPage[] = ['surf', 'tides', 'wind', 'buoys', 'sky-fire', 'sky-night', 'weather', 'drone']
    for (const p of pages) {
      const d = mapDoor(p)
      if (d !== 'planner') expect(WEATHER_MAP_LAYERS).toContain(d)
    }
    expect(WEATHER_MAP_LAYERS.map(String)).not.toContain('fish')
  })
})
