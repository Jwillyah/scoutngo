/*
 * THE WEATHER MAP'S ADDRESS (Batch SIMPLE-5, addendum B3). One screen, the
 * Weather map, with its Wind | Radar | Clouds switch; which layer it shows
 * and at what time live in the address (`?layer=radar&t=now`), so every way
 * in opens exactly what it says and Back leaves it the way it came. The rest
 * of the address (a shared plan, ?probe=1) is never touched.
 *
 * Also here, because they are arithmetic or words the screen must agree on:
 * the regional zoom it opens at (about 250 km across, spot-centred), the
 * chip's plain words, and a station's short name for the readout card.
 */
import { formatClock } from './timezone.ts'

export type WeatherMapLayer = 'wind' | 'radar' | 'clouds'
export const WEATHER_MAP_LAYERS: readonly WeatherMapLayer[] = ['wind', 'radar', 'clouds']

export interface WeatherMapRoute {
  layer: WeatherMapLayer
  /** 'now', or a time as ms since 1970 (a frame or an hour of the bar). */
  t: 'now' | number
}

const isLayer = (v: string | null): v is WeatherMapLayer => v === 'wind' || v === 'radar' || v === 'clouds'

/** The route in an address's query (`location.search`), or null when it names no weather layer. */
export function parseWeatherMapRoute(search: string): WeatherMapRoute | null {
  const q = new URLSearchParams(search)
  const layer = q.get('layer')
  if (!isLayer(layer)) return null
  const t = q.get('t')
  const n = t === null || t === 'now' || !/^\d{10,14}$/.test(t) ? null : Number(t)
  return { layer, t: n === null || !Number.isFinite(n) ? 'now' : n }
}

/** The query with the route written in (or taken out, for null), every other parameter kept in its order. Starts with '?' unless empty. */
export function weatherMapSearch(search: string, route: WeatherMapRoute | null): string {
  const q = new URLSearchParams(search)
  q.delete('layer')
  q.delete('t')
  if (route !== null) {
    q.set('layer', route.layer)
    q.set('t', route.t === 'now' ? 'now' : String(Math.round(route.t)))
  }
  const s = q.toString()
  return s === '' ? '' : `?${s}`
}

/** Where the Map button goes: the last layer used, kept on the phone (localStorage). 'off' is the plain map. */
export const LAST_LAYER_KEY = 'scoutngo.weatherMapLayer.v1'
export type LastLayer = WeatherMapLayer | 'off'
export function parseLastLayer(v: string | null): LastLayer | null {
  return v === 'off' || isLayer(v) ? v : null
}

/*
 * REGIONAL ZOOM. MapLibre's world is 512 px wide at zoom 0, so a pixel is
 * C·cos(lat) / (512·2^z) metres (C the equator's length); a view `widthPx`
 * across shows `spanKm` when 2^z = widthPx·C·cos(lat) / (512·spanKm·1000).
 * At Virginia Beach (36.85°) on a 390 px phone, 250 km is zoom 6.6.
 */
export const REGIONAL_SPAN_KM = 250
const EQUATOR_M = 40_075_016.686
export function regionalZoom(lat: number, widthPx: number, spanKm = REGIONAL_SPAN_KM): number {
  const cos = Math.max(0.05, Math.cos((lat * Math.PI) / 180))
  return Math.log2((Math.max(1, widthPx) * EQUATOR_M * cos) / (512 * spanKm * 1000))
}
/** The width in km a view `widthPx` across shows at a zoom: regionalZoom's inverse. */
export function viewSpanKm(lat: number, widthPx: number, zoom: number): number {
  const cos = Math.max(0.05, Math.cos((lat * Math.PI) / 180))
  return (widthPx * EQUATOR_M * cos) / (512 * 2 ** zoom) / 1000
}
/** A weather view nearer in than this is street level: never where a way in opens it. */
export const STREET_ZOOM = 12

/*
 * THE CHIP IN PLAIN WORDS (B3.6): "Wind at ground level", "Wind at 400 ft",
 * "Rain radar · 5:20 PM" (the frame on show), "Clouds · 3:00 PM". No model
 * names, no "surface": the model sits one tap deeper, under More.
 */
export function weatherChipText(layer: WeatherMapLayer, o: { windFt: 0 | 400; at: Date | null; timeZone: string | null }): string {
  if (layer === 'wind') return o.windFt === 0 ? 'Wind at ground level' : 'Wind at 400 ft'
  const when = o.at === null || o.timeZone === null ? null : formatClock(o.at, o.timeZone)
  if (layer === 'radar') return when === null ? 'Rain radar' : `Rain radar · ${when}`
  return when === null ? 'Clouds' : `Clouds · ${when}`
}

/*
 * A STATION'S SHORT NAME for the readout card (B3.4: "Cape He…"). The card
 * wraps rather than cuts, and the name is first made short: the state or
 * country after a comma, a bracket, and the words that only say what kind of
 * station it is go ("Cape Henry, VA" → "Cape Henry"; "Norfolk International
 * Airport" → "Norfolk Intl"). A code ("KNTU", "44099") stays as it is.
 */
const KIND_WORDS = /\b(?:station|buoy|light(?:house)?|c-man|weather|observing|automated|awos|asos|nos|ndbc|coast guard)\b/gi
export function shortStationName(name: string): string {
  const raw = name.trim()
  if (raw === '') return raw
  let s = raw.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/,.*$/, '')
  s = s.replace(/\bInternational\b/gi, 'Intl').replace(/\bAirport\b/gi, '').replace(/\bMunicipal\b/gi, 'Muni').replace(KIND_WORDS, '')
  s = s.replace(/\s{2,}/g, ' ').replace(/[\s,\-–·]+$/, '').trim()
  return s === '' ? raw : s
}
