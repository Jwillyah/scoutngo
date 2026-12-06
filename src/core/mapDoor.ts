/*
 * WHICH MAP A PAGE'S MAP CONTROL OPENS (Batch SIMPLE-5, addendum 4, E3: 6 Dec,
 * the map icon on Sky color and the Surf tabs opened the old planner map:
 * satellite, the Shadow/Sun lines, the planner's layer sheet). A page about
 * the weather opens the Weather map (src/core/weatherMapRoute.ts, ?layer=…)
 * on the layer that fits it; the planner map stays for planning a shoot and
 * the Drone page.
 *
 * Tide: the Weather map has no tide layer (Wind | Radar | Clouds). The Tide
 * page is one of the Surf · Tide · Wind · Buoys tabs, and its map is the same
 * one theirs is: Wind, the thing that turns a tide's water good or bad.
 */
import type { WeatherMapLayer } from './weatherMapRoute.ts'

export type MapDoorPage = 'surf' | 'tides' | 'wind' | 'buoys' | 'sky-fire' | 'sky-night' | 'weather' | 'drone'

/** The Weather map's layer for a page's map control, or 'planner' for the planner map. */
export function mapDoor(page: MapDoorPage): WeatherMapLayer | 'planner' {
  switch (page) {
    case 'surf':
    case 'tides':
    case 'wind':
    case 'buoys':
      return 'wind'
    case 'sky-fire':
      return 'clouds'
    case 'weather':
      return 'radar'
    case 'sky-night':
    case 'drone':
      return 'planner'
  }
}
