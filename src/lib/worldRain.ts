/*
 * RAIN OVER THE WHOLE WORLD (Batch Map, Section 5; board MapChrome). Radar
 * where open radar data exists, a satellite rain estimate everywhere else,
 * from LibreWXR (open source, AGPL-3.0; its public tiles CC-BY-4.0), which
 * merges NOAA MRMS (US), Canada's MSC GeoMet, EUMETNET OPERA (Europe), JMA
 * (Japan), CWA (Taiwan), Malaysia and the Philippines, and fills the gaps
 * with NOAA RRQPE satellite rainfall (60°S to 70°N). docs/data-sources.md
 * has each source's licence.
 *
 * The client speaks the RainViewer v2 tile API (weather-maps.json, then
 * {host}{path}/{size}/{z}/{x}/{y}/{colour}/{smooth}_{snow}.png), so the
 * public server or a copy run by this app work alike: RAIN_HOST is the one
 * line to change. Not RainViewer's own free API (personal use only since
 * 2026, zoom capped at 7, no forecast).
 *
 * The phone sends nothing but which tiles it draws, like any map tile.
 */
import { N0Q_PALETTE, n0qDbz } from '../data/n0qPalette.ts'
import { nexradTileShares } from '../core/nexradCoverage.ts'
export const RAIN_HOST = 'https://api.librewxr.net'
export const RAIN_MAPS = `${RAIN_HOST}/public/weather-maps.json`
/*
 * The colour scheme: RainViewer's 0, the reflectivity itself as grey (dBZ =
 * value - 32), smoothed, no snow flag. The phone paints it (recolourRain
 * below) in the same colours as Iowa State's radar and the legend, light rain
 * nearly clear (Batch SIMPLE-4, Section 2.3). It was 2, "universal blue",
 * drawn as served under the radar in another palette.
 *
 * The formula is read from the live service against its own scheme 2 bands
 * and Iowa State's composite on the same pixels (scripts/measure-radar-frames.mjs).
 * MEASURED in measurements/2026-11-30-radar-frames.md: scheme 2's bands are
 * scheme 0's values 42 to 46, 47 to 51 ... 72 to 75, 5 dB each from 10 dBZ.
 */
export const RAIN_COLOUR = 0
export const RAIN_OPTIONS = '1_0'
export const RAIN_MAX_ZOOM = 10

export interface RainFrame {
  time: number
  path: string
}

export interface RainMaps {
  host: string
  past: RainFrame[]
  nowcast: RainFrame[]
}

export function parseRainMaps(payload: unknown): RainMaps | null {
  const p = payload as { host?: unknown; radar?: { past?: unknown; nowcast?: unknown } }
  const frames = (x: unknown): RainFrame[] =>
    Array.isArray(x) ? x.flatMap((f: { time?: unknown; path?: unknown }) => (typeof f?.time === 'number' && typeof f?.path === 'string' ? [{ time: f.time, path: f.path }] : [])) : []
  const past = frames(p?.radar?.past)
  if (past.length === 0) return null
  return { host: typeof p.host === 'string' && /^https:\/\//.test(p.host) ? p.host : RAIN_HOST, past, nowcast: frames(p?.radar?.nowcast) }
}

/** The frame for a moment: the nearest past frame, or a nowcast frame when the moment is ahead of the last scan. */
export function frameFor(maps: RainMaps, at: Date): RainFrame {
  const t = at.getTime() / 1000
  const all = [...maps.past, ...maps.nowcast]
  return all.reduce((a, b) => (Math.abs(b.time - t) < Math.abs(a.time - t) ? b : a))
}

/**
 * A frame's tile template, by its host and path: through the phone's painter
 * (rainMaskProtocol), which fetches it from LibreWXR. `estimate` (Batch
 * SIMPLE-6, H8: off unless the shooter turns it on) is said by the address's
 * scheme, so turning it on or off is a new address and the map paints again.
 */
export const rainTemplate = (host: string, path: string, estimate = false): string =>
  `${host.replace(/^https:\/\//, `${estimate ? RAIN_PROTOCOL_ESTIMATE : RAIN_PROTOCOL}://`)}${path}/256/{z}/{x}/{y}/${RAIN_COLOUR}/${RAIN_OPTIONS}.png`
/** The tile URL the map asks for a frame of the list. */
export const rainTileUrl = (maps: RainMaps, frame: RainFrame, estimate = false): string => rainTemplate(maps.host, frame.path, estimate)

let cached: { at: number; maps: RainMaps | null } | null = null
/** The frame list, asked at most every 5 minutes. */
export async function fetchRainMaps(fetchImpl: typeof fetch = fetch): Promise<RainMaps | null> {
  if (cached !== null && Date.now() - cached.at < 5 * 60_000) return cached.maps
  try {
    const r = await fetchImpl(RAIN_MAPS, { signal: AbortSignal.timeout(8000) })
    const maps = r.ok ? parseRainMaps(await r.json()) : null
    cached = { at: Date.now(), maps }
    return maps
  } catch {
    return null
  }
}

/*
 * WHERE THERE IS RADAR. Coarse boxes round the open radar networks LibreWXR
 * merges; outside them the rain is the satellite estimate, and the map
 * hatches it ("hatched = satellite estimate, no radar here"). Boxes, not
 * the networks' exact ranges: the hatching says "estimate" a little early
 * at a coast rather than a little late. They never overlap (a test holds it):
 * each is one hole in the world's polygon.
 */
export const RADAR_COVER: readonly { name: string; west: number; south: number; east: number; north: number }[] = [
  { name: 'United States (MRMS)', west: -125, south: 24, east: -66.5, north: 49.5 },
  { name: 'Canada (MSC)', west: -140, south: 49.5, east: -52, north: 60 },
  { name: 'Alaska (MRMS)', west: -168, south: 54, east: -140, north: 71 },
  { name: 'Hawaii (MRMS)', west: -161, south: 18.5, east: -154.5, north: 22.5 },
  { name: 'Puerto Rico (MRMS)', west: -68, south: 17.5, east: -65, north: 19 },
  { name: 'Europe (OPERA)', west: -11, south: 35, east: 32, north: 71 },
  { name: 'Japan (JMA)', west: 127, south: 24, east: 146, north: 46 },
  { name: 'Taiwan (CWA)', west: 119, south: 21.5, east: 122.5, north: 25.5 },
]

/*
 * DROPPED, BY THEIR OWN TERMS (Batch MAP2, Section 3, checked 9 Nov):
 * MetMalaysia's open data page does not list its radar among its open
 * datasets, and PAGASA marks its radar "All Rights Reserved" with no public
 * redistribution. LibreWXR merges every source into one tile, so these
 * boxes are cleared from the tiles on the phone (rainMaskProtocol below):
 * no rain is drawn there at all, and they are hatched with the rest of
 * the world without radar.
 */
export const DROPPED: readonly { name: string; west: number; south: number; east: number; north: number }[] = [
  { name: 'Malaysia (MetMalaysia)', west: 99.5, south: 0.8, east: 116.5, north: 7.5 },
  { name: 'the Philippines (PAGASA)', west: 116.5, south: 4.5, east: 127, north: 19.5 },
]

/* The tile's corners, degrees. */
function tileBounds(z: number, x: number, y: number) {
  const n = 2 ** z
  const lon = (i: number) => (i / n) * 360 - 180
  const lat = (j: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * j) / n))) * 180) / Math.PI
  return { west: lon(x), east: lon(x + 1), north: lat(y), south: lat(y + 1) }
}

/** The dropped boxes a tile touches, as pixel rectangles in the tile (256 px). */
export function droppedPixels(z: number, x: number, y: number, size = 256): { x0: number; y0: number; x1: number; y1: number }[] {
  const b = tileBounds(z, x, y)
  const n = 2 ** z
  const px = (lon: number) => (((lon + 180) / 360) * n - x) * size
  const py = (lat: number) => (((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n - y) * size
  return DROPPED.filter((d) => d.west < b.east && d.east > b.west && d.south < b.north && d.north > b.south).map((d) => ({
    x0: Math.max(0, Math.floor(px(d.west))),
    x1: Math.min(size, Math.ceil(px(d.east))),
    y0: Math.max(0, Math.floor(py(d.north))),
    y1: Math.min(size, Math.ceil(py(d.south))),
  }))
}

/** The radar boxes a tile touches, as pixel rectangles in the tile: outside them its rain is the satellite's estimate. */
export function radarPixels(z: number, x: number, y: number, size = 256): { x0: number; y0: number; x1: number; y1: number }[] {
  const b = tileBounds(z, x, y)
  const n = 2 ** z
  const px = (lon: number) => (((lon + 180) / 360) * n - x) * size
  const py = (lat: number) => (((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n - y) * size
  return RADAR_COVER.filter((d) => d.west < b.east && d.east > b.west && d.south < b.north && d.north > b.south).map((d) => ({
    x0: Math.max(0, Math.floor(px(d.west))),
    x1: Math.min(size, Math.ceil(px(d.east))),
    y0: Math.max(0, Math.floor(py(d.north))),
    y1: Math.min(size, Math.ceil(py(d.south))),
  }))
}

/** Of the satellite estimate's own alpha, what is kept: softer than radar. */
export const ESTIMATE_ALPHA = 0.55
/**
 * THE SATELLITE'S ESTIMATE, SOFTER, WITH A THIN DOTTED EDGE (Batch Polish 2,
 * Section 1; it was a hatching over the whole world without radar, raining
 * or not). Outside the radar rectangles, rain pixels keep ESTIMATE_ALPHA of
 * their alpha, and a rain pixel at the edge of its patch is a white dot on
 * every other pair: only where it is raining, and never looking like radar.
 * Returns how many pixels it changed.
 */
export function softenEstimate(rgba: Uint8ClampedArray, w: number, h: number, radar: readonly { x0: number; y0: number; x1: number; y1: number }[], weight: Float32Array | null = null): number {
  const alpha = new Uint8ClampedArray(w * h)
  for (let k = 0; k < w * h; k += 1) alpha[k] = rgba[k * 4 + 3]
  /* How much of a pixel is the estimate, 0 (radar) to 1: the feathered weight when given, else in or out of the rectangles. */
  const share = (x: number, y: number) => (weight !== null ? weight[y * w + x] : radar.some((r) => x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1) ? 0 : 1)
  const dry = (x: number, y: number) => x < 0 || y < 0 || x >= w || y >= h ? false : alpha[y * w + x] === 0
  let changed = 0
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const k = y * w + x
      const s = share(x, y)
      if (alpha[k] === 0 || s <= 0) continue
      const edge = dry(x - 1, y) || dry(x + 1, y) || dry(x, y - 1) || dry(x, y + 1)
      /* The dotted edge only where it is wholly the estimate: never across the feather. */
      if (s >= 1 && edge && ((x + y) >> 1) % 2 === 0) rgba.set([255, 255, 255, 210], k * 4)
      else rgba[k * 4 + 3] = Math.round(alpha[k] * (1 - s * (1 - ESTIMATE_ALPHA)))
      changed += 1
    }
  }
  return changed
}

/**
 * THE ESTIMATE OFF (Batch SIMPLE-6, H8; the default): radar alone. Any pixel
 * with a share of the estimate (past a radar's reach, the feather included)
 * is cleared, so nothing the radars did not see is drawn. Returns how many
 * pixels it cleared.
 */
export function clearEstimate(rgba: Uint8ClampedArray, weight: Float32Array): number {
  let changed = 0
  for (let k = 0; k < weight.length; k += 1) {
    if (weight[k] <= 0 || rgba[k * 4 + 3] === 0) continue
    rgba.fill(0, k * 4, k * 4 + 4)
    changed += 1
  }
  return changed
}

/*
 * NO SEAM WHERE RADAR GIVES WAY TO THE ESTIMATE (Batch SIMPLE-4, Section 2.3).
 * The estimate's softening used to start at the radar box's edge: a rain band
 * crossing it changed its strength along a ruler-straight line. Now it comes
 * in over FEATHER_DEG outside the box, by the distance from the nearest box,
 * so a tile's edge pixels agree with its neighbour's and the line is gone.
 */
export const FEATHER_DEG = 1.5

/*
 * NOT A BOX ROUND THE UNITED STATES (Batch SIMPLE-6, H8). The MRMS boxes
 * (the US, Alaska, Hawaii, Puerto Rico) called everything in them radar, out
 * to 66.5° W. There the radars' own reach decides (src/core/nexradCoverage.ts);
 * the other networks keep their boxes and FEATHER_DEG.
 */
const BOXED = RADAR_COVER.filter((b) => !/\(MRMS\)/.test(b.name))
/* Held for the last tiles asked (every frame asks the same ones): a tile all one share is held as that number, a mixed one as its array (1 MB at 512 px, so only a few). */
const WEIGHTS_HELD = 128
const MIXED_HELD = 12
const weightsHeld = new Map<string, number | Float32Array>()

/** How much of each pixel of a tile is the satellite's estimate, 0 (under radar) to 1, row by row. Read only: it may be held for the next frame. */
export function estimateWeights(z: number, x: number, y: number, size = 256): Float32Array {
  const key = `${z}/${x}/${y}/${size}`
  const got = weightsHeld.get(key)
  if (typeof got === 'number') return new Float32Array(size * size).fill(got)
  if (got !== undefined) return got
  const out = boxWeights(z, x, y, size)
  const nexrad = nexradTileShares(z, x, y, size)
  for (let k = 0; k < out.length; k += 1) out[k] = Math.min(out[k], nexrad[k])
  const flat = out.every((v) => v === out[0])
  weightsHeld.set(key, flat ? out[0] : out)
  for (const [k, v] of weightsHeld) {
    if (weightsHeld.size <= WEIGHTS_HELD && [...weightsHeld.values()].filter((w) => typeof w !== 'number').length <= MIXED_HELD) break
    if (k !== key || typeof v === 'number') weightsHeld.delete(k)
  }
  return out
}

/** The share by the other networks' boxes alone. */
function boxWeights(z: number, x: number, y: number, size: number): Float32Array {
  const n = 2 ** z
  const out = new Float32Array(size * size)
  const lons = new Float64Array(size)
  for (let i = 0; i < size; i += 1) lons[i] = ((x + (i + 0.5) / size) / n) * 360 - 180
  for (let j = 0; j < size; j += 1) {
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + (j + 0.5) / size)) / n))) * 180) / Math.PI
    for (let i = 0; i < size; i += 1) {
      const lon = lons[i]
      let d = Infinity
      for (const b of BOXED) {
        const dx = Math.max(b.west - lon, 0, lon - b.east)
        const dy = Math.max(b.south - lat, 0, lat - b.north)
        d = Math.min(d, Math.hypot(dx, dy))
        if (d === 0) break
      }
      out[j * size + i] = Math.min(1, d / FEATHER_DEG)
    }
  }
  return out
}

/*
 * ONE LOOK FOR ALL RAIN (Batch SIMPLE-4, Section 2.3; "like Storm Radar").
 * Every rain tile, LibreWXR's and Iowa State's alike, is painted on the
 * phone from its reflectivity: the colour is Iowa State's n0q palette (the
 * legend's), and the alpha rises with the rain, so the drizzle and ground
 * clutter that covered the map in pale speckle are nearly clear and the
 * cores are solid. Display only: no number is read from these pixels.
 */
const N0Q_INDEX = new Map(N0Q_PALETTE.map((rgb, i) => [rgb, i]))
/** Below this nothing is drawn: drizzle, clutter and clear-air echo. */
export const RAIN_CLEAR_BELOW_DBZ = 12
/** Light rain (about 1 mm an hour) is this opaque; from RAIN_SOLID_DBZ it is solid. */
export const RAIN_LIGHT_DBZ = 20
export const RAIN_LIGHT_ALPHA = 0.35
export const RAIN_SOLID_DBZ = 35

/** How opaque rain of a reflectivity is drawn, 0 to 1. */
export function rainAlpha(dbz: number): number {
  if (!(dbz >= RAIN_CLEAR_BELOW_DBZ)) return 0
  if (dbz < RAIN_LIGHT_DBZ) return (RAIN_LIGHT_ALPHA * (dbz - RAIN_CLEAR_BELOW_DBZ)) / (RAIN_LIGHT_DBZ - RAIN_CLEAR_BELOW_DBZ)
  if (dbz < RAIN_SOLID_DBZ) return RAIN_LIGHT_ALPHA + ((1 - RAIN_LIGHT_ALPHA) * (dbz - RAIN_LIGHT_DBZ)) / (RAIN_SOLID_DBZ - RAIN_LIGHT_DBZ)
  return 1
}

export type RainSource = 'librewxr' | 'iem'

/** A pixel's reflectivity, or null where the tile says no rain: LibreWXR's scheme 0 grey, or an n0q palette colour. */
export function rainDbz(source: RainSource, r: number, g: number, b: number, a: number): number | null {
  if (a === 0) return null
  if (source === 'librewxr') return (r & 127) - 32
  const i = N0Q_INDEX.get((r << 16) | (g << 8) | b)
  return i === undefined || i === 0 ? null : n0qDbz(i)
}

/** The palette's colour for a reflectivity, as [r, g, b]. */
export function rainColour(dbz: number): [number, number, number] {
  const i = Math.max(1, Math.min(N0Q_PALETTE.length - 1, Math.round((dbz + 32.5) * 2)))
  const c = N0Q_PALETTE[i]
  return [(c >> 16) & 255, (c >> 8) & 255, c & 255]
}

/** Paints a tile in place: palette colour, alpha by rainAlpha. Returns how many pixels are drawn. */
export function recolourRain(rgba: Uint8ClampedArray, source: RainSource): number {
  let drawn = 0
  for (let k = 0; k < rgba.length; k += 4) {
    const dbz = rainDbz(source, rgba[k], rgba[k + 1], rgba[k + 2], rgba[k + 3])
    const a = dbz === null ? 0 : rainAlpha(dbz)
    if (a <= 0 || dbz === null) {
      rgba[k] = rgba[k + 1] = rgba[k + 2] = rgba[k + 3] = 0
      continue
    }
    const [r, g, b] = rainColour(dbz)
    rgba[k] = r
    rgba[k + 1] = g
    rgba[k + 2] = b
    rgba[k + 3] = Math.round(a * 255)
    drawn += 1
  }
  return drawn
}

/*
 * A SMOOTH FIELD, NOT BLOCKS (Batch SIMPLE-5, B3.5: "blotchy and pixelated
 * next to Windy"). Each pixel was coloured on its own, so a scan's 1 km
 * cells and its single-pixel speckle drew as hard-edged squares with holes.
 * Now the reflectivity itself is the field: read from the tile, softened
 * with a small [1 2 1] kernel, drawn RAIN_UPSAMPLE times finer by bilinear
 * interpolation, and only then coloured (rainAlpha). No rain counts as
 * RAIN_DRY_DBZ, below the clear line, so a shower's edge fades out over a
 * pixel or two instead of stopping on a square. Display only, like the rest.
 */
export const RAIN_UPSAMPLE = 2
export const RAIN_DRY_DBZ = RAIN_CLEAR_BELOW_DBZ - 10

/** The tile's reflectivity per pixel; RAIN_DRY_DBZ where it says no rain. */
export function dbzField(rgba: Uint8ClampedArray, source: RainSource): Float32Array {
  const n = rgba.length / 4
  const out = new Float32Array(n)
  for (let i = 0; i < n; i += 1) {
    const k = i * 4
    const d = rainDbz(source, rgba[k], rgba[k + 1], rgba[k + 2], rgba[k + 3])
    out[i] = d === null ? RAIN_DRY_DBZ : Math.max(RAIN_DRY_DBZ, d)
  }
  return out
}

/** A [1 2 1] / 4 pass across and down (edges held), so lone speckle softens and cells join. */
export function softenField(f: Float32Array, w: number, h: number): Float32Array {
  const a = new Float32Array(f.length)
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x
      a[i] = (f[y * w + Math.max(0, x - 1)] + 2 * f[i] + f[y * w + Math.min(w - 1, x + 1)]) / 4
    }
  const b = new Float32Array(f.length)
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) b[y * w + x] = (a[Math.max(0, y - 1) * w + x] + 2 * a[y * w + x] + a[Math.min(h - 1, y + 1) * w + x]) / 4
  return b
}

/** Bilinear, `k` times finer each way: pixel centres to pixel centres, edges held. */
export function upsampleField(f: Float32Array, w: number, h: number, k: number): Float32Array {
  const W = w * k
  const H = h * k
  const out = new Float32Array(W * H)
  for (let Y = 0; Y < H; Y += 1) {
    const sy = Math.min(h - 1, Math.max(0, (Y + 0.5) / k - 0.5))
    const y0 = Math.floor(sy)
    const y1 = Math.min(h - 1, y0 + 1)
    const fy = sy - y0
    for (let X = 0; X < W; X += 1) {
      const sx = Math.min(w - 1, Math.max(0, (X + 0.5) / k - 0.5))
      const x0 = Math.floor(sx)
      const x1 = Math.min(w - 1, x0 + 1)
      const fx = sx - x0
      const top = f[y0 * w + x0] * (1 - fx) + f[y0 * w + x1] * fx
      const bot = f[y1 * w + x0] * (1 - fx) + f[y1 * w + x1] * fx
      out[Y * W + X] = top * (1 - fy) + bot * fy
    }
  }
  return out
}

/** Paints a field into RGBA: the palette colour, alpha by rainAlpha (light rain mostly clear). Returns how many pixels are drawn. */
export function paintField(f: Float32Array, rgba: Uint8ClampedArray): number {
  let drawn = 0
  for (let i = 0; i < f.length; i += 1) {
    const k = i * 4
    const a = rainAlpha(f[i])
    if (a <= 0) {
      rgba[k] = rgba[k + 1] = rgba[k + 2] = rgba[k + 3] = 0
      continue
    }
    const [r, g, b] = rainColour(f[i])
    rgba[k] = r
    rgba[k + 1] = g
    rgba[k + 2] = b
    rgba[k + 3] = Math.round(a * 255)
    drawn += 1
  }
  return drawn
}

/** Clears pixel rectangles (the dropped sources' boxes) in an RGBA tile `w` wide. */
export function clearRects(rgba: Uint8ClampedArray, w: number, rects: readonly { x0: number; y0: number; x1: number; y1: number }[]): void {
  for (const q of rects) for (let y = q.y0; y < q.y1; y += 1) rgba.fill(0, (y * w + q.x0) * 4, (y * w + q.x1) * 4)
}

export const RAIN_PROTOCOL = 'rainw'
/** The same painter with the satellite's estimate drawn (outside radar, softer, dotted). */
export const RAIN_PROTOCOL_ESTIMATE = 'rainwe'
/** The https address behind a rainw:// or rainwe:// one. */
export const realRainUrl = (url: string): string => url.replace(/^rainwe?:\/\//, 'https://')
/** Whether the address asks for the satellite's estimate. */
export const estimateAsked = (url: string): boolean => url.startsWith(`${RAIN_PROTOCOL_ESTIMATE}://`)
/** Iowa State's composite or LibreWXR, by the address. */
export const rainSourceOf = (url: string): RainSource => (/^(?:https|rainwe?):\/\/mesonet\.agron\.iastate\.edu\//.test(url) ? 'iem' : 'librewxr')
/** A rain tile's zoom, column and row, from either service's address. */
export function rainTileOf(url: string): { z: number; x: number; y: number } | null {
  const m = /\/(\d+)\/(\d+)\/(\d+)\/\d+\/[\d_]+\.png$/.exec(url) ?? /\/(\d+)\/(\d+)\/(\d+)\.png$/.exec(url)
  return m === null ? null : { z: Number(m[1]), x: Number(m[2]), y: Number(m[3]) }
}

/*
 * THE FRAMES IN HAND (Batch SIMPLE-4, Section 2.2). A frame's tiles are
 * fetched once, kept here as the bytes the service sent (a few KB each), and
 * painted when the map asks: so the radar's frames are preloaded for the view
 * before Play, and a frame the map has drawn once comes back with no request.
 * At most RAIN_CACHE_BYTES; the oldest go first. Bytes, never pictures: 19
 * frames of 20 decoded tiles would be 100 MB on a phone that has crashed for
 * memory (Section 0).
 */
export const RAIN_CACHE_BYTES = 6 * 1024 * 1024
const held = new Map<string, ArrayBuffer>()
let heldBytes = 0
const asking = new Map<string, Promise<ArrayBuffer>>()

function keep(url: string, body: ArrayBuffer): void {
  if (held.has(url)) return
  held.set(url, body)
  heldBytes += body.byteLength
  for (const [k, v] of held) {
    if (heldBytes <= RAIN_CACHE_BYTES) break
    held.delete(k)
    heldBytes -= v.byteLength
  }
}

/** Whether a tile's bytes are in hand. */
export const rainHeld = (url: string): boolean => held.has(realRainUrl(url))

/** For tests: forget every tile. */
export function forgetRainTiles(): void {
  held.clear()
  asking.clear()
  heldBytes = 0
}

/** A tile's bytes: from hand, or asked once however many want it at the same time. Throws when the service did not send it. */
export function rainBytes(url: string, fetchImpl: typeof fetch = fetch): Promise<ArrayBuffer> {
  const real = realRainUrl(url)
  const got = held.get(real)
  if (got !== undefined) {
    /* Most recently used goes to the back of the line. */
    held.delete(real)
    held.set(real, got)
    return Promise.resolve(got)
  }
  const pending = asking.get(real)
  if (pending !== undefined) return pending
  const ask = (async () => {
    try {
      const r = await fetchImpl(real, { signal: AbortSignal.timeout(10_000) })
      if (!r.ok) throw new Error(`rain tile ${r.status}`)
      const body = await r.arrayBuffer()
      keep(real, body)
      return body
    } finally {
      asking.delete(real)
    }
  })()
  asking.set(real, ask)
  return ask
}

/** Asks for tiles not in hand, a few at a time; `onSettled` after each, with whether it came. Resolves when all have settled or `signal` stops it. */
export async function preloadRain(urls: readonly string[], signal: AbortSignal, onSettled: (url: string, ok: boolean) => void = () => {}, fetchImpl: typeof fetch = fetch, lanes = 6): Promise<void> {
  let next = 0
  const lane = async () => {
    while (!signal.aborted && next < urls.length) {
      const url = urls[next]
      next += 1
      const ok = await rainBytes(url, fetchImpl).then(() => true, () => false)
      if (!signal.aborted) onSettled(url, ok)
    }
  }
  await Promise.all(Array.from({ length: Math.min(lanes, urls.length) }, lane))
}

type Surface = { c: OffscreenCanvas | HTMLCanvasElement; g: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D }
function surface(w: number, h: number): Surface | null {
  if (typeof OffscreenCanvas !== 'undefined') {
    const c = new OffscreenCanvas(w, h)
    const g = c.getContext('2d')
    return g === null ? null : { c, g }
  }
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  return g === null ? null : { c, g }
}

/**
 * The rain tile through the phone: from hand or the service, painted in the
 * radar's colours (recolourRain), the dropped sources' boxes cleared, and
 * outside radar the estimate softened with its feathered edge.
 */
export async function rainMaskProtocol(params: { url: string }, abort: AbortController): Promise<{ data: ArrayBuffer | ImageBitmap }> {
  const real = realRainUrl(params.url)
  const body = await rainBytes(real)
  if (abort.signal.aborted) throw new DOMException('cancelled', 'AbortError')
  /* SIMPLE-8d-0, 3b: typed, so no browser has to sniff what the bytes are before it will decode them. */
  const img = await createImageBitmap(new Blob([body], { type: 'image/png' }))
  const s = surface(img.width, img.height)
  if (s === null) return { data: body }
  s.g.drawImage(img, 0, 0)
  const px = s.g.getImageData(0, 0, img.width, img.height)
  const source = rainSourceOf(real)
  /* B3.5: the field, softened and drawn finer, then coloured. */
  const W = img.width * RAIN_UPSAMPLE
  const H = img.height * RAIN_UPSAMPLE
  const fine = surface(W, H)
  if (fine === null) return { data: body }
  const out = fine.g.createImageData(W, H)
  paintField(upsampleField(softenField(dbzField(px.data, source), img.width, img.height), img.width, img.height, RAIN_UPSAMPLE), out.data)
  const t = rainTileOf(real)
  if (source === 'librewxr' && t !== null) {
    const k = W / 256
    clearRects(out.data, W, droppedPixels(t.z, t.x, t.y).map((q) => ({ x0: q.x0 * k, y0: q.y0 * k, x1: q.x1 * k, y1: q.y1 * k })))
    /* H8: the estimate only outside radar's reach, and only when asked for; drawn softer with its dotted edge. */
    paintEstimate(out.data, W, H, estimateWeights(t.z, t.x, t.y, W), estimateAsked(params.url))
  }
  fine.g.putImageData(out, 0, 0)
  return { data: await createImageBitmap(fine.c) }
}

/** The estimate on a painted tile: softened and dotted when on, taken away when off. */
export function paintEstimate(rgba: Uint8ClampedArray, w: number, h: number, weight: Float32Array, on: boolean): number {
  return on ? softenEstimate(rgba, w, h, [], weight) : clearEstimate(rgba, weight)
}

/** The world without the radar boxes, as one polygon with holes: where the map hatches. */
export function estimateArea(): GeoJSON.FeatureCollection {
  const ring = (w: number, s: number, e: number, n: number) => [[w, s], [w, n], [e, n], [e, s], [w, s]]
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {},
        geometry: { type: 'Polygon', coordinates: [ring(-180, -60, 180, 70).reverse(), ...RADAR_COVER.map((b) => ring(b.west, Math.max(-60, b.south), b.east, Math.min(70, b.north)))] },
      },
    ],
  }
}

/** Whether a point is under radar (inside a box). */
export const underRadar = (lat: number, lon: number): boolean => RADAR_COVER.some((b) => lon >= b.west && lon <= b.east && lat >= b.south && lat <= b.north)
