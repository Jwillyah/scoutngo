/*
 * A POSITION PASTED INTO THE SEARCH BOX, READ ON THE PHONE (SIMPLE-8, 4.14).
 *
 * A buddy texts "36.85, -75.97", a chart says 36°51'N 75°58'W, a maps app
 * shares a link: typed into the place search, each went to the geocoders as
 * words and came back as nothing. Now the box itself reads them, and the
 * answer is a row at the top, "Dropped pin · 36.85, -75.97", with nothing
 * sent anywhere:
 *
 *   pair     "36.85, -75.97", "36.85 -75.97" (src/core/mapsLink.ts)
 *   dms      degrees, minutes, seconds with N/S/E/W, before or after:
 *            36°51'00"N 75°58'12"W, N36 51.0 W75 58.2, 36 51 N, 75 58 W
 *   link     Google Maps (!3d!4d, ?q=, ll=, @lat,lon) and Apple Maps (ll=,
 *            q=, sll=) links (src/core/mapsLink.ts). A short link holds no
 *            position and is not opened.
 *   plus     a FULL plus code ("87F6RW25+XX"): decoded here, it is arithmetic.
 *            A SHORT one ("RW25+XX Virginia Beach") needs a reference place
 *            looked up first, so it is not read.
 *
 * Arithmetic and string work only; nothing here asks the network.
 */
import type { LatLon } from './geo.ts'
import { parseMapsLink } from './mapsLink.ts'

export type Pasted = { at: LatLon; how: 'pair' | 'dms' | 'link' | 'plus'; label: string | null } | { short: true }

const valid = (lat: number, lon: number): boolean => Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0)

/** One half: degrees, then minutes and seconds if given, signed by its letter. Null when the numbers are not a position. */
function dmsHalf(part: string, letter: string): number | null {
  const n = (part.match(/\d+(?:\.\d+)?/g) ?? []).map(Number)
  if (n.length === 0 || n.length > 3) return null
  const [d, m = 0, s = 0] = n
  if (m >= 60 || s >= 60 || (n.length > 1 && !Number.isInteger(d)) || (n.length > 2 && !Number.isInteger(m))) return null
  const v = d + m / 60 + s / 3600
  return letter === 'S' || letter === 'W' ? -v : v
}

/** "36°51'00"N 75°58'12"W" and its spellings; null when it is not two halves each with a hemisphere letter. */
export function parseDms(raw: string): LatLon | null {
  const t = raw.toUpperCase().replace(/[′’‘`]/g, "'").replace(/[″”“]/g, '"').replace(/º/g, '°').trim()
  /* Only the characters a written position uses: anything else is a name. */
  if (!/^[\d\s.,°'"NSEW:]+$/.test(t)) return null
  const letters = [...t.matchAll(/[NSEW](?![A-Z])/g)]
  if (letters.length !== 2) return null
  const prefix = /^[NSEW]/.test(t)
  const cut = prefix ? letters[1].index : letters[0].index + 1
  const first = prefix ? t.slice(1, cut) : t.slice(0, cut - 1)
  const second = prefix ? t.slice(cut + 1) : t.slice(cut, letters[1].index)
  const a = letters[0][0]
  const b = letters[1][0]
  const aIsLat = a === 'N' || a === 'S'
  if (aIsLat === (b === 'N' || b === 'S')) return null
  const va = dmsHalf(first.replace(/[°'":,]/g, ' '), a)
  const vb = dmsHalf(second.replace(/[°'":,]/g, ' '), b)
  if (va === null || vb === null) return null
  const lat = aIsLat ? va : vb
  const lon = aIsLat ? vb : va
  return valid(lat, lon) ? { lat, lon } : null
}

const OLC = '23456789CFGHJMPQRVWX'

/** A full plus code's centre (Open Location Code); null for a short code or anything else. */
export function parsePlusCode(raw: string): LatLon | null {
  const t = raw.trim().toUpperCase()
  const m = /^([23456789CFGHJMPQRVWX]{8}|[23456789CFGHJMPQRVWX]{2,6}0+)\+([23456789CFGHJMPQRVWX]{2,7})?$/.exec(t)
  if (m === null || m[1].length !== 8) return null
  const digits = (m[1] + (m[2] ?? '')).replace(/0+$/, '')
  if (digits.length % 2 === 1 && digits.length < 10) return null
  let lat = 0
  let lon = 0
  let latRes = 400
  let lonRes = 400
  const pairs = Math.min(digits.length, 10)
  for (let i = 0; i < pairs; i += 2) {
    latRes /= 20
    lonRes /= 20
    lat += OLC.indexOf(digits[i]) * latRes
    lon += OLC.indexOf(digits[i + 1]) * lonRes
  }
  for (let i = 10; i < digits.length; i += 1) {
    latRes /= 5
    lonRes /= 4
    const k = OLC.indexOf(digits[i])
    lat += Math.floor(k / 4) * latRes
    lon += (k % 4) * lonRes
  }
  const at = { lat: lat + latRes / 2 - 90, lon: lon + lonRes / 2 - 180 }
  return valid(at.lat, at.lon) ? at : null
}

/** What was pasted, as a position; null when it reads as words to search. `{ short: true }`: a maps short link, not opened. */
export function parsePasted(raw: string): Pasted | null {
  const text = raw.trim()
  if (text === '') return null
  const link = parseMapsLink(text)
  if (link.status === 'ok') return { at: link.at, how: /[a-z]/i.test(text) ? 'link' : 'pair', label: link.label }
  if (link.status === 'short') return { short: true }
  const dms = parseDms(text)
  if (dms !== null) return { at: dms, how: 'dms', label: null }
  const plus = parsePlusCode(text)
  if (plus !== null) return { at: plus, how: 'plus', label: null }
  return null
}

/** "36.85, -75.97": as many decimals as needed, up to 5 (about a metre), none padded on. */
export const pastedWords = (at: LatLon): string => `${Number(at.lat.toFixed(5))}, ${Number(at.lon.toFixed(5))}`
