import { describe, expect, it } from 'vitest'
import { inUs, isUsOnlySourceAvailableAt, OUTSIDE_US_WORDS, type UsOnlySource } from './usOnly.ts'

/* Batch SIMPLE-5, addendum B1: the US-only sources are asked only in the US, decided from the coordinate. */
const IN: [string, number, number][] = [
  ['Coach House, Norfolk', 36.8894, -76.2952],
  ['Virginia Beach oceanfront', 36.85, -75.98],
  ['Sandbridge', 36.726, -75.94],
  ['Key West', 24.555, -81.78],
  ['Miami Beach', 25.79, -80.13],
  ['Cape Hatteras', 35.25, -75.53],
  ['Nantucket', 41.28, -70.1],
  ['Bar Harbor', 44.39, -68.2],
  ['Seattle', 47.61, -122.33],
  ['Port Angeles', 48.12, -123.43],
  ['Cape Flattery', 48.38, -124.71],
  ['San Diego', 32.72, -117.16],
  ['Detroit', 42.35, -83.06],
  ['Buffalo', 42.89, -78.88],
  ['Duluth', 46.79, -92.1],
  ['El Paso', 31.78, -106.45],
  ['Brownsville', 25.93, -97.48],
  ['Honolulu', 21.31, -157.86],
  ['Anchorage', 61.22, -149.9],
  ['Juneau', 58.3, -134.42],
  ['Ketchikan', 55.34, -131.64],
  ['San Juan, Puerto Rico', 18.47, -66.11],
  ['Guam', 13.44, 144.79],
]
const OUT: [string, number, number][] = [
  ['Lisbon', 38.7223, -9.1393],
  ['Bali', -8.7184, 115.1686],
  ['Sydney', -33.8688, 151.2093],
  ['Toronto', 43.65, -79.38],
  ['Vancouver', 49.28, -123.12],
  ['Victoria, BC', 48.43, -123.37],
  ['Montreal', 45.5, -73.57],
  ['Tijuana', 32.5, -117.0],
  ['Ciudad Juárez', 31.69, -106.42],
  ['Nassau', 25.05, -77.35],
  ['Bimini', 25.73, -79.28],
  ['Havana', 23.11, -82.37],
  ['Whitehorse', 60.72, -135.06],
  ['Tortola', 18.43, -64.62],
  ['London', 51.5, -0.12],
]

describe('inUs: a point in a coarse outline of the US and its territories', () => {
  it.each(IN)('%s is in the US', (_name, lat, lon) => {
    expect(inUs(lat, lon)).toBe(true)
  })
  it.each(OUT)('%s is not', (_name, lat, lon) => {
    expect(inUs(lat, lon)).toBe(false)
  })
  it('a point that is not a number is not in it', () => {
    expect(inUs(Number.NaN, -76)).toBe(false)
  })
})

describe('every US-only source, at the three cities of B1', () => {
  const SOURCES: UsOnlySource[] = ['noaa-tide', 'noaa-buoy', 'nws', 'faa-airspace', 'census-geocoder', 'cams']
  it.each(OUT.slice(0, 3))('%s: none of them is asked, each has its plain words', (_name, lat, lon) => {
    for (const s of SOURCES) {
      expect(isUsOnlySourceAvailableAt(s, lat, lon)).toBe(false)
      expect(OUTSIDE_US_WORDS[s].length).toBeGreaterThan(5)
    }
  })
  it('the words B1 asks for, and never "safe", "clear" or "legal"', () => {
    expect(OUTSIDE_US_WORDS['faa-airspace']).toBe('Airspace: US only for now · check your local aviation authority')
    expect(OUTSIDE_US_WORDS['noaa-tide']).toBe('Tide: no station data here')
    for (const w of Object.values(OUTSIDE_US_WORDS)) expect(w).not.toMatch(/\b(safe|clear|legal)\b/i)
  })
})
