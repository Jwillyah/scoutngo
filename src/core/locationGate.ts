/*
 * THE LOCATION GATE (SIMPLE-8d-1d, Section 5; docs/design/privacy-location.md).
 *
 * The one place a coordinate is turned into the text of a request. Two grids:
 *
 *   CELL   0.02° (about 2 km): a direct request (weather.gov, the search
 *          bias) carries the CENTRE of the pin's 0.02° cell, never the pin.
 *          Everyone in that cell sends the identical request.
 *   EDGE   0.05° (about 5 km, Batch N): what this app's forecast function
 *          (api/forecast.ts, api/home.ts) receives and caches. Coarser than
 *          the cell, so every Open-Meteo request (weather and waves) leaves
 *          on it, whatever its builder rounded first.
 *
 * Waves ask the offshore handoff cells (src/core/surfHandoff.ts), never the
 * pin; stations, buoys, gauges and tides go by their ids.
 *
 * WHAT LEAVES is the list below: every service, what it learns, and whether it
 * goes through this app's functions. The About page's "What leaves your phone"
 * prints its lines and tests/locationGate.test.ts holds the code to it, with
 * the services still asked directly (NOT_YET) each with its reason; that list
 * can only shrink. docs/privacy/requests.md is the audit with file:line.
 */

/** The direct-request cell, in degrees. */
export const CELL_DEG = 0.02
/** The forecast function's grid, in degrees (api/forecast.ts onGrid). */
export const EDGE_GRID_DEG = 0.05

/** The centre of the 0.02° cell holding `v`: 36.8457 → 36.85, 36.8412 → 36.85, 36.8399 → 36.83. */
export function cellCentre(v: number): number {
  const i = Math.floor(v / CELL_DEG + 1e-9)
  return Number((i * CELL_DEG + CELL_DEG / 2).toFixed(2))
}

/** A coordinate as a direct request may carry it: its cell's centre, 2 decimals. */
export const urlCoord = (v: number): string => cellCentre(v).toFixed(2)

/** "lat,lon" for a path or a point= parameter: both cell centres. */
export const urlPoint = (at: { lat: number; lon: number }): string => `${urlCoord(at.lat)},${urlCoord(at.lon)}`

/** On the forecast function's 0.05° grid: 36.8457 → "36.85", 36.82 → "36.80". */
export function snapEdge(v: number): string {
  return (Math.round(v / EDGE_GRID_DEG) * EDGE_GRID_DEG).toFixed(2)
}

/* ------------------------------------------------------------------------ */

export type ServiceKind = 'weather' | 'ocean' | 'geocode' | 'faa' | 'tiles' | 'other'

export interface Service {
  id: string
  /** The plain line on About › What leaves your phone. */
  line: string
  /** The hosts the phone itself asks for it ("this app (/api/x)" for our functions). */
  hosts: readonly string[]
  kind: ServiceKind
  /** Through this app's functions: the provider sees our server, not the phone. */
  viaFunction: boolean
  /** The most decimals of a coordinate it ever carries (0: none sent). */
  decimals: 0 | 1 | 2 | 3 | 5 | 6
  /** Map tiles: a map cell (z/x/y or a tile box), exempt from the decimals rule only when marked here. */
  tiles?: true
  /** Asked directly although it is a weather, ocean, geocode or FAA host, or carries more than 2 decimals: why, and that it is not done. */
  notYet?: string
}

export const SERVICES: readonly Service[] = [
  { id: 'forecast', line: 'Weather and sea forecasts: the 5 km square you are in and the hour, through our server.', hosts: ['this app (/api/forecast)', 'this app (/api/home)'], kind: 'weather', viaFunction: true, decimals: 2 },
  { id: 'waves', line: 'Waves: points 5 to 40 km offshore of the beach, on the same 5 km grid, through our server.', hosts: ['this app (/api/forecast)'], kind: 'ocean', viaFunction: true, decimals: 2 },
  { id: 'forecast-direct', line: 'Open-Meteo directly, only if our server does not answer: the 1 km area, to 2 decimals.', hosts: ['api.open-meteo.com', 'marine-api.open-meteo.com', 'air-quality-api.open-meteo.com', 'ensemble-api.open-meteo.com', 'previous-runs-api.open-meteo.com'], kind: 'weather', viaFunction: false, decimals: 2, notYet: 'Only when this app\u2019s forecast function is not there (404 or 405: a dev server); the phone then asks Open-Meteo at 2 decimals.' },
  { id: 'nws', line: 'National Weather Service: the 2 km area you are in, for its forecast, marine zone and alerts. Asked by your phone.', hosts: ['api.weather.gov'], kind: 'weather', viaFunction: false, decimals: 2, notYet: 'No function on our server for weather.gov yet: the phone asks it, with the 0.02° cell centre from this gate, never the pin.' },
  { id: 'storm-maps', line: 'Storm outlooks, watches and radar: the national maps, whole, and radar or lightning map cells. Asked by your phone.', hosts: ['www.spc.noaa.gov', 'mesonet.agron.iastate.edu', 'nowcoast.noaa.gov', 'services.swpc.noaa.gov'], kind: 'weather', viaFunction: false, decimals: 1, notYet: 'Whole national files, station ids and map cells; the lightning map asks a box to 1 decimal (about 10 km). Not yet through a function.' },
  { id: 'rain-tiles', line: 'Rain and cloud layers: which map tiles, while the layer is on.', hosts: ['api.librewxr.net', 'gibs.earthdata.nasa.gov'], kind: 'tiles', viaFunction: false, decimals: 0, tiles: true },
  { id: 'tides', line: 'Tides: a NOAA station number and dates. Never where you are.', hosts: ['api.tidesandcurrents.noaa.gov'], kind: 'ocean', viaFunction: false, decimals: 0, notYet: 'A station id only, no position; not yet through a function, so NOAA sees the phone.' },
  { id: 'buoys', line: 'Buoys: a buoy number, through our server.', hosts: ['this app (/api/buoy)'], kind: 'ocean', viaFunction: true, decimals: 0 },
  { id: 'gauges', line: 'River gauges: gauge numbers, never where you are.', hosts: ['waterservices.usgs.gov'], kind: 'ocean', viaFunction: false, decimals: 0, notYet: 'Gauge ids only, no position; not yet through a function.' },
  { id: 'stations', line: 'Airport weather and pilot reports: a station id, through our server.', hosts: ['this app (/api/metar)', 'this app (/api/pirep)'], kind: 'weather', viaFunction: true, decimals: 0 },
  { id: 'hurricanes', line: 'Hurricanes: the active storms, the same for everyone, through our server.', hosts: ['this app (/api/nhc)'], kind: 'weather', viaFunction: true, decimals: 0 },
  { id: 'uv', line: 'UV: the ZIP code, through our server.', hosts: ['this app (/api/uv)'], kind: 'weather', viaFunction: true, decimals: 0 },
  { id: 'airspace', line: 'Drone airspace: the whole country’s map, no place sent. Restrictions (TFRs) through our server.', hosts: ['services6.arcgis.com', 'this app (/api/tfr)'], kind: 'faa', viaFunction: false, decimals: 0, notYet: 'The FAA map data is asked whole, nationwide, with no place; not yet through a function, so the FAA’s ArcGIS sees the phone.' },
  { id: 'search', line: 'Search and place names: the words you type, or the 2 km area of a pin to name, through our server.', hosts: ['this app (/api/geocode)', 'this app (/api/census)', 'this app (/api/search)'], kind: 'geocode', viaFunction: true, decimals: 2 },
  { id: 'calendar', line: 'Calendar feed: the spot to 2 decimals, only if you subscribe, through our server.', hosts: ['this app (/api/calendar)'], kind: 'weather', viaFunction: true, decimals: 2 },
  { id: 'map-tiles', line: 'Maps, terrain and aerial photos: which map tiles you are looking at.', hosts: ['server.arcgisonline.com', 'tiles.openfreemap.org', 's3.amazonaws.com', 'vginmaps.vdem.virginia.gov', 'services.nconemap.gov', 'mdgeodata.md.gov', 'enterprise.firstmap.delaware.gov', 'tiles.arcgis.com', 'imagery.nationalmap.gov', 's3-us-west-2.amazonaws.com', 'overturemaps-extras-us-west-2.s3.amazonaws.com'], kind: 'tiles', viaFunction: false, decimals: 0, tiles: true },
  { id: 'ground-photo', line: 'The Wind page’s ground picture: a 2 km square round the spot, to Esri.', hosts: ['server.arcgisonline.com'], kind: 'tiles', viaFunction: false, decimals: 5, notYet: 'The Wind page asks Esri a box to 5 decimals round a centre rounded to 3; not yet on a map-tile grid.' },
  { id: 'street-view', line: 'Street View, only when you open it: the spot, through our server, to Google.', hosts: ['this app (/api/streetview)'], kind: 'other', viaFunction: true, decimals: 6, notYet: 'The Street View card sends the spot to 6 decimals (in the body), which Google needs for the picture; not yet snapped.' },
  { id: 'map-data', line: 'Trees, buildings and hazards: a box round the spot, to OpenStreetMap’s Overpass.', hosts: ['overpass.kumi.systems', 'overpass.private.coffee', 'overpass-api.de'], kind: 'other', viaFunction: false, decimals: 6, notYet: 'The Overpass box round the spot is not rounded; not yet snapped or through a function.' },
  { id: 'updates', line: 'Update check: the app’s public repository name. Nothing about you.', hosts: ['api.github.com'], kind: 'other', viaFunction: false, decimals: 0 },
  { id: 'call-sheet', line: 'Call sheet writing: what you ask, with your own key, only when you press Write.', hosts: ['api.anthropic.com'], kind: 'other', viaFunction: false, decimals: 0 },
]

/** The kinds that must go through a function (design: weather, ocean, geocode, FAA). */
export const GATED_KINDS: readonly ServiceKind[] = ['weather', 'ocean', 'geocode', 'faa']

/** The plain lines, in order, for About. */
export const whatLeavesLines = (): string[] => SERVICES.map((s) => s.line)

/* ------------------------------------------------------------------------ */

/** Every number in `text` with more than 2 decimals that could be a coordinate (within ±180). */
export function fineCoordinates(text: string): string[] {
  let decoded = text
  try {
    decoded = decodeURIComponent(text)
  } catch {
    /* as it is */
  }
  return [...decoded.matchAll(/(?<![\d.])-?\d{1,3}\.\d{3,}(?![\d.])/g)].map((m) => m[0]).filter((v) => Math.abs(Number(v)) <= 180)
}

/** The service a request belongs to, by its host (this app's functions by their path). */
export function serviceOf(url: string, ownOrigin: string): Service | null {
  let u: URL
  try {
    u = new URL(url, ownOrigin)
  } catch {
    return null
  }
  const host = u.origin === ownOrigin ? `this app (${u.pathname.split('/').slice(0, 3).join('/')})` : u.hostname
  return SERVICES.find((s) => s.hosts.includes(host)) ?? null
}

/** Why this request may not leave, or null. A request to a host no service names is a problem too. */
export function requestProblem(url: string, body: string, ownOrigin: string): string | null {
  const svc = serviceOf(url, ownOrigin)
  if (svc === null) return `no service in SERVICES asks ${url.slice(0, 80)}`
  const fine = fineCoordinates(`${url} ${body}`)
  if (fine.length > 0 && svc.tiles !== true && svc.notYet === undefined) return `${svc.id}: ${fine.join(', ')} has more than 2 decimals`
  if (GATED_KINDS.includes(svc.kind) && !svc.viaFunction && svc.notYet === undefined) return `${svc.id}: a ${svc.kind} host asked without this app's function`
  return null
}
