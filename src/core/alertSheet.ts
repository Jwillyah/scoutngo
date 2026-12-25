/*
 * THE ALERTS SHEET, VISUAL FIRST (POLISH-3 4). Each alert in the sheet reads
 * top to bottom: a bar from its start to its end with now marked, big chips
 * for the wind, the gusts and the seas its own text gives, a small map of the
 * warned waters, one line each on what it means for surf, a drone and beach
 * shots, and then the NWS text, cleaned.
 *
 * Everything here is read from the NWS's own words and times, in code: a chip
 * shows only when its number was parsed (src/core/marineAlerts.ts
 * alertWindKt for the wind and gusts, seasFt here), and a meaning line only
 * from a parsed number. Never a number of our own, and never a word that an
 * area is clear.
 */
import { alertWindKt } from './marineAlerts.ts'

/** Where now sits on the alert's bar, 0 at its start and 1 at its end; null when it gave no start or end. */
export interface AlertBar {
  from: Date
  to: Date
  /** null when now is outside the window. */
  nowShare: number | null
  state: 'before' | 'during' | 'after'
}

export function alertBar(onset: Date | null, ends: Date | null, now: Date): AlertBar | null {
  if (onset === null || ends === null || !(ends.getTime() > onset.getTime())) return null
  const t = now.getTime()
  const state = t < onset.getTime() ? 'before' : t > ends.getTime() ? 'after' : 'during'
  return { from: onset, to: ends, nowShare: state === 'during' ? (t - onset.getTime()) / (ends.getTime() - onset.getTime()) : null, state }
}

/** The seas an alert's WHAT line gives, feet: "seas 11 to 16 ft" is 11 to 16. Null when it gives none. */
export function seasFt(description: string | null | undefined): { lo: number; hi: number } | null {
  const flat = (description ?? '').replace(/\s+/g, ' ')
  const r = /\bseas?\b[^.;\d]{0,30}?(\d{1,2})\s*(?:to|-|–)\s*(\d{1,2})\s*(?:feet|foot|ft)\b/i.exec(flat)
  if (r !== null && Number(r[2]) >= Number(r[1])) return { lo: Number(r[1]), hi: Number(r[2]) }
  const o = /\bseas?\b[^.;\d]{0,30}?(?:up to\s+)?(\d{1,2})\s*(?:feet|foot|ft)\b/i.exec(flat)
  return o === null ? null : { lo: Number(o[1]), hi: Number(o[1]) }
}

export interface AlertChip {
  key: 'wind' | 'gusts' | 'seas'
  label: string
  value: string
}

/** The big chips, only those the text gave a number for. `kt` turns knots into the user's unit ("30–35 kt", "35–40 mph"). */
export function alertChips(description: string | null | undefined, kt: (lo: number, hi: number) => string): AlertChip[] {
  const w = alertWindKt(description)
  const s = seasFt(description)
  const out: AlertChip[] = []
  if (w !== null) out.push({ key: 'wind', label: w.dir === null ? 'Wind' : `Wind ${w.dir.toLowerCase()}`, value: kt(w.lo, w.hi) })
  if (w !== null && w.gust !== null) out.push({ key: 'gusts', label: 'Gusts', value: kt(w.gust, w.gust) })
  if (s !== null) out.push({ key: 'seas', label: 'Seas', value: s.lo === s.hi ? `${s.hi} ft` : `${s.lo}–${s.hi} ft` })
  return out
}

/*
 * WHAT IT MEANS FOR YOU, one line each, from the parsed numbers only. The
 * drone line sets the gust against the user's drone when one is set (its
 * wind limit in knots), else says the gust alone.
 */
export const ROUGH_SEAS_FT = 6
export const WINDY_KT = 20

export function alertMeans(description: string | null | undefined, droneLimitKt: number | null): { surf: string | null; drone: string | null; shots: string | null } {
  const w = alertWindKt(description)
  const s = seasFt(description)
  const surf = s === null ? null : s.hi >= ROUGH_SEAS_FT ? `Surf: seas to ${s.hi} ft out there, so expect big, rough, messy surf.` : `Surf: seas to ${s.hi} ft out there.`
  const gust = w === null ? null : (w.gust ?? w.hi)
  const drone =
    gust === null
      ? null
      : droneLimitKt === null
        ? `Drone: gusts to ${gust} kt over the water.`
        : gust > droneLimitKt
          ? `Drone: gusts to ${gust} kt, over your drone's ${droneLimitKt} kt.`
          : `Drone: gusts to ${gust} kt, within your drone's ${droneLimitKt} kt.`
  const shots = w === null || w.hi < WINDY_KT ? null : `Beach shots: ${w.hi} kt wind means spray and blowing sand, so cover the lens.`
  return { surf, drone, shots }
}

/** The NWS text, cleaned: no asterisks, "WHAT..." as "What:", its hard line breaks joined, one paragraph per part. */
export function cleanNwsText(description: string | null | undefined): { label: string | null; text: string }[] {
  const raw = (description ?? '').trim()
  if (raw === '') return []
  return raw
    .split(/\n\s*\n/)
    .map((para) => para.replace(/^\s*\*\s*/, '').replace(/\s*\n\s*/g, ' ').trim())
    .filter((p) => p !== '')
    .map((p) => {
      const m = /^([A-Z][A-Z ]{1,30})\.\.\.\s*(.*)$/.exec(p)
      if (m === null) return { label: null, text: p }
      const word = m[1].trim().toLowerCase()
      return { label: word.charAt(0).toUpperCase() + word.slice(1), text: m[2] }
    })
}

/*
 * THE SMALL MAP OF THE WARNED WATERS: the alert's own zones (its UGC codes,
 * the NWS marine zones the app ships, src/data/marineZones.json) drawn as
 * outlines in a box around them and the spot, the spot a dot. Plain
 * equirectangular with the longitude squeezed by the cosine of the middle
 * latitude: a sketch to place the warning, not a chart.
 */
export const ZONE_MAP_W = 320
export const ZONE_MAP_H = 160
const PAD = 8

export interface ZoneMapIn {
  id: string
  rings: readonly Float64Array[]
  south: number
  north: number
  west: number
  east: number
}

/** SVG path data per zone and the spot's point, in a ZONE_MAP_W x ZONE_MAP_H box; null when none of the ids is shipped. */
export function zoneMapModel(all: readonly ZoneMapIn[], ids: readonly string[], at: { lat: number; lon: number } | null): { paths: string[]; dot: { x: number; y: number } | null } | null {
  const want = new Set(ids)
  const zones = all.filter((z) => want.has(z.id))
  if (zones.length === 0) return null
  let south = Math.min(...zones.map((z) => z.south))
  let north = Math.max(...zones.map((z) => z.north))
  let west = Math.min(...zones.map((z) => z.west))
  let east = Math.max(...zones.map((z) => z.east))
  if (at !== null) {
    south = Math.min(south, at.lat)
    north = Math.max(north, at.lat)
    west = Math.min(west, at.lon)
    east = Math.max(east, at.lon)
  }
  const k = Math.cos((((south + north) / 2) * Math.PI) / 180)
  const spanX = Math.max(1e-6, (east - west) * k)
  const spanY = Math.max(1e-6, north - south)
  const scale = Math.min((ZONE_MAP_W - 2 * PAD) / spanX, (ZONE_MAP_H - 2 * PAD) / spanY)
  const ox = (ZONE_MAP_W - spanX * scale) / 2
  const oy = (ZONE_MAP_H - spanY * scale) / 2
  const x = (lon: number) => ox + (lon - west) * k * scale
  const y = (lat: number) => oy + (north - lat) * scale
  const paths = zones.map((z) =>
    z.rings
      .map((r) => {
        let d = ''
        for (let i = 0; i + 1 < r.length; i += 2) d += `${i === 0 ? 'M' : 'L'}${x(r[i]).toFixed(1)},${y(r[i + 1]).toFixed(1)}`
        return `${d}Z`
      })
      .join(''),
  )
  return { paths, dot: at === null ? null : { x: x(at.lon), y: y(at.lat) } }
}
