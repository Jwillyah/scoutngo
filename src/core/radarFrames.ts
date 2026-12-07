/*
 * THE RADAR'S FRAMES, AS ARITHMETIC (Batch SIMPLE-4, Section 2.2).
 *
 * 30 Nov: "scrub/Play only shows the current frame". The slider stepped a
 * minute count from one scan time; Play stepped into the projection on its
 * first tick, which asked for no radar at all and took the layer off; and
 * every step re-asked every tile on screen from the network while Play moved
 * on every 700 ms (docs/batches/simple4-causes.md).
 *
 * Now the frames are a list, each with its own time: the past two hours of
 * scans and the nowcast after them, as the rain service lists them; Iowa
 * State's composite every 10 minutes when that list does not load (no
 * nowcast then). The map preloads each frame's tiles for the view, and Play
 * only moves on to a frame whose tiles are in hand.
 *
 * Everything here is times, indices and tile numbers; src/lib/radarLayer.ts
 * turns a frame into its tile address, and the components only draw.
 */

/** The past the slider reaches, minutes before the newest scan. */
export const PAST_MIN = 120
/** Iowa State's composite, when it is the only source: a frame every this many minutes. */
export const FALLBACK_STEP_MIN = 10
/** How long Play shows each frame, ms. */
export const PLAY_MS = 600
/** Play rests on the newest scan this many ticks before it starts over. */
export const PLAY_DWELL_TICKS = 3

export interface RadarFrame {
  at: Date
  /** A scan, or the rain service's nowcast (a projection: never called radar). */
  kind: 'radar' | 'nowcast'
  /** The rain service's frame (host and path), or null for Iowa State's composite at `at`. */
  src: { host: string; path: string } | null
}

export interface FrameList {
  host: string
  past: readonly { time: number; path: string }[]
  nowcast: readonly { time: number; path: string }[]
}

/**
 * The frames, oldest first. From the rain service's list when there is one:
 * its scans in the PAST_MIN before its newest, then its nowcast. Otherwise
 * Iowa State's composite every FALLBACK_STEP_MIN up to its newest scan
 * (`iemValid`). Nothing at all when neither answered.
 */
export function radarFrames(list: FrameList | null, iemValid: Date | null): RadarFrame[] {
  if (list !== null && list.past.length > 0) {
    const past = [...list.past].sort((a, b) => a.time - b.time)
    const newest = past[past.length - 1].time
    const frames: RadarFrame[] = past
      .filter((f) => f.time >= newest - PAST_MIN * 60)
      .map((f) => ({ at: new Date(f.time * 1000), kind: 'radar', src: { host: list.host, path: f.path } }))
    for (const f of [...list.nowcast].sort((a, b) => a.time - b.time)) {
      if (f.time > newest) frames.push({ at: new Date(f.time * 1000), kind: 'nowcast', src: { host: list.host, path: f.path } })
    }
    return frames
  }
  if (iemValid === null) return []
  const out: RadarFrame[] = []
  for (let m = -PAST_MIN; m <= 0; m += FALLBACK_STEP_MIN) out.push({ at: new Date(iemValid.getTime() + m * 60_000), kind: 'radar', src: null })
  return out
}

/** The newest scan's index (where the slider starts), or -1 for no frames. */
export function newestIndex(frames: readonly RadarFrame[]): number {
  for (let i = frames.length - 1; i >= 0; i -= 1) if (frames[i].kind === 'radar') return i
  return frames.length - 1
}

/** The frame nearest a moment: what the map draws for the time it was asked. */
export function nearestFrame(frames: readonly RadarFrame[], at: Date): RadarFrame | null {
  let best: RadarFrame | null = null
  for (const f of frames) if (best === null || Math.abs(f.at.getTime() - at.getTime()) < Math.abs(best.at.getTime() - at.getTime())) best = f
  return best
}

/*
 * THE RADAR OPENS ON ITS NEWEST SCAN, AND STAYS THERE (Batch SIMPLE-6, H8:
 * 6 Dec 4:20 PM, the Weather map's Radar showed the 3:30 PM frame). The map
 * drew the frame nearest a time, and that time had three writers racing: the
 * clock at opening, Iowa State's own newest-scan time (a second service,
 * answering late and overwriting), and the slider. The slider spoke only when
 * its frame changed, so a late write left the map on a frame the slider did
 * not show. Now every way in holds the radar at "latest": the map draws the
 * newest scan of the list it has, whatever answered last, until the shooter
 * steps or plays the slider to another frame.
 */
export function shownRadarAt(frames: readonly RadarFrame[] | null, askedAt: Date | null, latest: boolean): Date | null {
  if (askedAt === null) return null
  if (!latest || frames === null || frames.length === 0) return askedAt
  return frames[newestIndex(frames)].at
}

/** Whether a time the slider asks for is the newest scan of the list: resting on "latest" keeps the radar held there. */
export function isNewestScan(frames: readonly RadarFrame[] | null, at: Date | null): boolean {
  if (frames === null || frames.length === 0 || at === null) return false
  return frames[newestIndex(frames)].at.getTime() === at.getTime()
}

/** Whole minutes from the newest scan: negative in the past, positive in the nowcast. */
export function minutesFromNewest(frames: readonly RadarFrame[], i: number): number {
  const n = newestIndex(frames)
  if (n < 0 || frames[i] === undefined) return 0
  return Math.round((frames[i].at.getTime() - frames[n].at.getTime()) / 60_000)
}

/**
 * WHAT A STEP ASKS THE MAP FOR: always a frame's own time. A step into the
 * nowcast used to ask for no radar at all, which the map read as the radar
 * being turned off (simple4-causes.md). `projected` is whether the frame is
 * the nowcast, `minutes` its distance from the newest scan.
 */
export function frameAsk(frames: readonly RadarFrame[], i: number): { at: Date; projected: boolean; minutes: number } | null {
  const k = Math.max(0, Math.min(frames.length - 1, i))
  const f = frames[k]
  if (f === undefined) return null
  return { at: f.at, projected: f.kind === 'nowcast', minutes: minutesFromNewest(frames, k) }
}

/** What the slider says beside the frame's clock time: "radar, latest", "radar −30 min", "nowcast +20 min, projected". */
export function frameWords(frames: readonly RadarFrame[], i: number): string {
  const f = frames[i]
  if (f === undefined) return ''
  const m = minutesFromNewest(frames, i)
  if (f.kind === 'nowcast') return `nowcast +${m} min, projected`
  return m === 0 ? 'radar, latest' : `radar −${-m} min`
}

/**
 * PLAY, ONE TICK. The next frame, round to the oldest after the last; but a
 * frame whose tiles are not in hand yet is waited for (the state comes back
 * unchanged), so Play never shows a frame the map cannot draw. On the last
 * frame it rests PLAY_DWELL_TICKS ticks before starting over, so the loop
 * reads as an end and a beginning.
 */
export interface PlayState {
  i: number
  /** Ticks rested on the last frame. */
  rest: number
}

export function playTick(s: PlayState, ready: readonly boolean[]): PlayState {
  const n = ready.length
  if (n === 0) return s
  if (s.i >= n - 1 && s.rest < PLAY_DWELL_TICKS) return { i: s.i, rest: s.rest + 1 }
  const next = s.i >= n - 1 ? 0 : s.i + 1
  return ready[next] === true ? { i: next, rest: 0 } : s
}

/*
 * THE TILES ON SCREEN, FOR THE PRELOAD. A raster source of 256 px tiles is
 * drawn by MapLibre at round(zoom + 1) (its zooms are counted on 512 px
 * tiles; raster rounds rather than floors), held to the source's deepest
 * zoom. The view's bounds at that zoom, as tile numbers.
 */
export interface Bounds {
  west: number
  south: number
  east: number
  north: number
}

export interface TileXYZ {
  z: number
  x: number
  y: number
}

/** More tiles than this is a view too wide to preload; Play then does not wait. */
export const PRELOAD_MAX_TILES = 48

export function rasterTileZoom(zoom: number, maxzoom: number, tileSize = 256): number {
  return Math.max(0, Math.min(maxzoom, Math.round(zoom + Math.log2(512 / tileSize))))
}

/** The tiles a view needs, or null when there are more than `cap`. */
export function tilesInView(b: Bounds, zoom: number, maxzoom: number, cap = PRELOAD_MAX_TILES): TileXYZ[] | null {
  const z = rasterTileZoom(zoom, maxzoom)
  const n = 2 ** z
  const clampLat = (lat: number) => Math.max(-85.0511, Math.min(85.0511, lat))
  const tx = (lon: number) => Math.floor(((lon + 180) / 360) * n)
  const ty = (lat: number) => Math.floor(((1 - Math.asinh(Math.tan((clampLat(lat) * Math.PI) / 180)) / Math.PI) / 2) * n)
  const y0 = Math.max(0, ty(b.north))
  const y1 = Math.min(n - 1, ty(b.south))
  const x0 = tx(b.west)
  const x1 = tx(b.east)
  const count = (x1 - x0 + 1) * (y1 - y0 + 1)
  if (count > cap || count <= 0) return count <= 0 ? [] : null
  const out: TileXYZ[] = []
  for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) out.push({ z, x: ((x % n) + n) % n, y })
  return out
}
