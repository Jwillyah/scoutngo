/*
 * EVERY WAY INTO THE WEATHER PAGE (Addendum 5, F5). 6 Dec 2026 a tap on the
 * home's fog line went through a tap-in page ("Now · 18 h line"), then its
 * "More details ›" (the tile grid), before it reached anything about fog.
 * Now there is one Weather page, and every door opens it; this says only
 * where on it a door lands:
 *
 *   the fog line (the alert strip, its sheet's "Fog … · Weather ›", the
 *   home's fog moment)            → the page, scrolled to the chart's fog window
 *   an hour of the home's strip   → the page, the headline at that hour
 *   everything else (the home's Weather tile and temperature, the menu, the
 *   old home, the Sky sheet's event)          → the page, at now, at its top
 *
 * App.tsx opens the page through this alone (tests/weatherDoor.test.ts reads
 * App.tsx and holds it to that), so a new door cannot open a second page.
 */
export type WeatherDoor = 'home-tile' | 'home-hour' | 'alert-fog' | 'menu' | 'old-home' | 'event'

export const WEATHER_DOORS: readonly WeatherDoor[] = ['home-tile', 'home-hour', 'alert-fog', 'menu', 'old-home', 'event']

/** Where on the one page: the hour the headline opens on (ms; null is now) and what it scrolls to. */
export interface WeatherLanding {
  page: 'weather'
  at: number | null
  focus: 'fog' | null
}

export function weatherDoor(door: WeatherDoor, at?: number | null): WeatherLanding {
  if (door === 'alert-fog') return { page: 'weather', at: null, focus: 'fog' }
  if (door === 'home-hour') return { page: 'weather', at: at ?? null, focus: null }
  return { page: 'weather', at: null, focus: null }
}
