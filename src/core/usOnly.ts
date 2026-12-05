/*
 * WHICH SOURCES ANSWER AT THIS POINT: THE US-ONLY ONES, DECIDED ON THE PHONE
 * (Batch SIMPLE-5, addendum B1).
 *
 * NOAA's tides and buoys, the National Weather Service, the FAA and the
 * Census geocoder cover the United States and nothing else. Asked from
 * Lisbon they answer with nothing, an error, or (worse) the nearest US thing
 * thousands of miles away, and the tile waits or says something about Maine.
 * So each of them is asked only when the point is in the US, and outside it
 * the tile says so in plain words instead.
 *
 * DECIDED FROM THE COORDINATE, IN CODE. No IP geolocation, ever, and nothing
 * leaves the phone to decide it: a point in a coarse outline of the US and
 * its territories. The outlines are generous at sea (tide stations and buoys
 * sit offshore) and follow the land borders to within roughly ten miles; a
 * town on the border can fall either side, which only changes whether a US
 * source is asked, never what a US source says.
 *
 * Worldwide sources (Open-Meteo's weather and marine, the sun and the moon,
 * the map) are not in this list and are asked everywhere.
 */

/** The sources that cover the US only. */
export type UsOnlySource = 'noaa-tide' | 'noaa-buoy' | 'nws' | 'faa-airspace' | 'census-geocoder' | 'cams'

/** The plain line a tile or page says where the source does not reach. */
export const OUTSIDE_US_WORDS: Readonly<Record<UsOnlySource, string>> = {
  'noaa-tide': 'Tide: no station data here',
  'noaa-buoy': 'Buoys: US only for now',
  nws: 'Weather alerts: US only for now',
  'faa-airspace': 'Airspace: US only for now · check your local aviation authority',
  'census-geocoder': 'Street addresses: US only for now',
  cams: 'Cams: US only for now',
}

/** The short form for a tile's one line. */
export const OUTSIDE_US_SHORT: Readonly<Record<UsOnlySource, string>> = {
  'noaa-tide': 'no station data here',
  'noaa-buoy': 'US only for now',
  nws: 'US only for now',
  'faa-airspace': 'US only for now',
  'census-geocoder': 'US only for now',
  cams: 'US only for now',
}

/**
 * The hosts behind each source, so a check (scripts/audit-abroad.mjs) can
 * name a request that should not have left the phone.
 */
export const US_ONLY_HOSTS: Readonly<Record<UsOnlySource, readonly string[]>> = {
  'noaa-tide': ['api.tidesandcurrents.noaa.gov'],
  'noaa-buoy': ['www.ndbc.noaa.gov'],
  nws: ['api.weather.gov'],
  'faa-airspace': ['services6.arcgis.com', 'tfr.faa.gov'],
  'census-geocoder': ['geocoding.geo.census.gov'],
  cams: [],
}

/** [lon, lat] rings. */
type Ring = readonly (readonly [number, number])[]

/*
 * THE LOWER 48, clockwise from the Pacific off Cape Flattery: the Strait of
 * Juan de Fuca and Haro Strait, the 49th parallel, the Northwest Angle, the
 * lakes along their middles, the St Lawrence, the Maine border, then out to
 * sea round the Atlantic and Gulf coasts (inside the Bahamas and Cuba), up
 * the Rio Grande and along the Mexican border to the Pacific.
 */
const LOWER_48: Ring = [
  [-125.3, 48.55], [-124.0, 48.4], [-123.25, 48.24], [-123.18, 48.6], [-123.05, 48.83], [-122.76, 49.0],
  [-95.15, 49.0], [-95.15, 49.38], [-94.83, 49.32], [-94.6, 48.72], [-93.2, 48.6], [-91.4, 48.05],
  [-89.6, 48.0], [-88.4, 48.3], [-84.9, 46.9], [-84.15, 46.45], [-83.6, 46.1], [-82.45, 45.3],
  [-82.45, 43.0], [-82.52, 42.6], [-83.08, 42.3], [-83.15, 42.05], [-82.6, 41.68], [-81.0, 42.25],
  [-79.76, 42.5], [-78.92, 42.9], [-79.05, 43.27], [-78.0, 43.6], [-76.45, 43.65], [-76.45, 44.2],
  [-75.8, 44.42], [-75.3, 44.85], [-74.75, 45.0], [-71.5, 45.01], [-71.08, 45.3], [-70.85, 45.25],
  [-70.25, 45.95], [-70.0, 46.7], [-69.23, 47.45], [-68.3, 47.35], [-67.8, 47.07], [-67.78, 45.7],
  [-67.4, 45.58], [-67.0, 45.0], [-66.9, 44.6],
  /* Atlantic, offshore: Nantucket, Hatteras, inside Grand Bahama and Bimini, round the Keys. */
  [-69.3, 40.8], [-73.0, 39.0], [-74.9, 35.0], [-78.5, 31.5], [-79.7, 28.5], [-79.85, 26.2],
  [-80.0, 24.9], [-81.0, 24.3], [-83.2, 24.3],
  /* The Gulf, to the mouth of the Rio Grande. */
  [-96.9, 25.95], [-97.4, 25.85], [-98.3, 26.1], [-99.1, 26.4], [-99.5, 27.45], [-100.3, 28.2],
  [-100.6, 28.85], [-101.4, 29.75], [-102.4, 29.8], [-103.1, 28.97], [-104.5, 29.6], [-104.9, 30.4],
  [-106.45, 31.75], [-108.2, 31.78], [-108.2, 31.33], [-111.07, 31.33], [-114.81, 32.49],
  [-114.72, 32.72], [-117.12, 32.53],
  /* The Pacific, offshore: San Clemente Island, the Channel Islands, Cape Mendocino. */
  [-117.5, 32.4], [-119.2, 32.3], [-121.3, 33.6], [-124.3, 37.3], [-125.2, 40.3], [-125.2, 46.5],
]

/* Alaska: west of 141°W, the panhandle down to Dixon Entrance, the Aleutians to 180°. */
const ALASKA: Ring = [
  [-180, 50.8], [-180, 72.0], [-141.0, 72.0], [-141.0, 60.3], [-139.0, 60.0], [-137.5, 59.0],
  [-135.5, 59.8], [-133.4, 58.4], [-131.0, 56.1], [-130.0, 55.9], [-130.0, 54.6], [-133.8, 54.3],
  [-140.0, 57.5], [-150.0, 55.5], [-165.0, 52.5], [-172.0, 51.0],
]

const box = (w: number, s: number, e: number, n: number): Ring => [[w, s], [e, s], [e, n], [w, n]]

const US_AREAS: readonly Ring[] = [
  LOWER_48,
  ALASKA,
  /* The Aleutians west of 180°. */
  box(172.0, 51.0, 180.0, 53.5),
  /* Hawaii and the Northwestern Hawaiian Islands. */
  box(-178.5, 18.5, -154.5, 29.0),
  /* Puerto Rico and the US Virgin Islands (east edge short of Tortola). */
  box(-68.0, 17.6, -64.65, 18.6),
  /* Guam and the Northern Marianas. */
  box(144.5, 13.2, 146.2, 20.6),
  /* American Samoa. */
  box(-171.2, -14.6, -168.0, -11.0),
]

function inRing(ring: Ring, lon: number, lat: number): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** In the US or one of its territories, by the outlines above. A point that is not a number is not in it. */
export function inUs(lat: number, lon: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false
  return US_AREAS.some((r) => inRing(r, lon, lat))
}

/**
 * Whether a US-only source answers at this point. Every source in the list
 * covers the same country today; the source is named so that a caller says
 * which one it means and the words can be the right ones.
 */
export function isUsOnlySourceAvailableAt(_source: UsOnlySource, lat: number, lon: number): boolean {
  return inUs(lat, lon)
}
