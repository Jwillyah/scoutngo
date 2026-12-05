/*
 * A GOOGLE OR APPLE MAPS LINK, READ ON THE PHONE (SIMPLE-5, S4/B4).
 *
 * When the search finds nothing, a buddy can paste the link their maps app
 * gives them and the coordinate is taken out of the text. NOTHING IS SENT and
 * nothing is fetched: this is string work only.
 *
 * A SHORT LINK (maps.app.goo.gl, goo.gl/maps, g.co/kgs, maps.apple.com/p/...)
 * holds no coordinate. Learning it means asking the shortener's server, which
 * would tell that server (and whoever sits between) what was pasted, so it is
 * not done: the answer says so and asks for the long link.
 *
 * Which number is the place. A Google place link carries two pairs: `@lat,lon`
 * is where the MAP is centred and zoomed, `!3d<lat>!4d<lon>` is the place's own
 * pin. They differ by whatever the map was dragged to, so `!3d!4d` wins.
 */
import type { LatLon } from './geo.ts'

export type MapsLink =
  | { status: 'ok'; at: LatLon; label: string | null }
  /** A shortener or an opaque share id: no coordinate in the text, and none is fetched. */
  | { status: 'short' }
  | { status: 'none' }

const NUM = '-?\\d{1,3}(?:\\.\\d+)?'
const PAIR = new RegExp(`^\\s*(${NUM})\\s*[, ]\\s*(${NUM})\\s*$`)
const SHORT_HOSTS = /^(maps\.app\.goo\.gl|goo\.gl|g\.co|share\.google|maps\.apple\.com\/p\/)/i

const valid = (lat: number, lon: number): boolean => Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0)

function pair(text: string | null | undefined): LatLon | null {
  if (text === null || text === undefined) return null
  const m = PAIR.exec(text)
  if (m === null) return null
  const lat = Number(m[1])
  const lon = Number(m[2])
  return valid(lat, lon) ? { lat, lon } : null
}

const decode = (s: string): string => {
  try {
    return decodeURIComponent(s.replace(/\+/g, ' '))
  } catch {
    return s
  }
}

/** The place's name from /maps/place/<name>/..., when the link has one and it is not just coordinates. */
function placeName(path: string): string | null {
  const m = /\/maps\/place\/([^/]+)/i.exec(path)
  if (m === null) return null
  const name = decode(m[1]).trim()
  return name === '' || pair(name) !== null ? null : name
}

export function parseMapsLink(raw: string): MapsLink {
  const text = raw.trim()
  if (text === '') return { status: 'none' }
  /* Bare "36.8529, -75.978": what a long press in either app copies. */
  const bare = pair(text)
  if (bare !== null) return { status: 'ok', at: bare, label: null }

  let url: URL
  try {
    url = new URL(/^[a-z]+:\/\//i.test(text) ? text : `https://${text}`)
  } catch {
    return { status: 'none' }
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, '')
  const where = `${host}${url.pathname}`
  if (SHORT_HOSTS.test(where)) return { status: 'short' }

  const google = /(^|\.)google\.[a-z.]+$/.test(host) && (host.startsWith('maps.') || /\/maps/i.test(url.pathname))
  const apple = host === 'maps.apple.com' || host === 'maps.apple'
  if (!google && !apple) return { status: 'none' }

  const full = `${url.pathname}${url.search}${url.hash}`
  const p = url.searchParams

  if (google) {
    /* The place's own pin first: it is the place, where @ is only where the map was looking. */
    const pin = /!3d(-?\d{1,3}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/.exec(decode(full)) ?? /!3d(-?\d{1,3}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/.exec(full)
    if (pin !== null && valid(Number(pin[1]), Number(pin[2]))) return { status: 'ok', at: { lat: Number(pin[1]), lon: Number(pin[2]) }, label: placeName(url.pathname) }
    for (const key of ['q', 'query', 'destination', 'll', 'center', 'daddr', 'saddr']) {
      const at = pair(p.get(key))
      if (at !== null) return { status: 'ok', at, label: null }
    }
    const view = new RegExp(`/@(${NUM}),(${NUM})`).exec(url.pathname)
    if (view !== null && valid(Number(view[1]), Number(view[2]))) return { status: 'ok', at: { lat: Number(view[1]), lon: Number(view[2]) }, label: placeName(url.pathname) }
    /* /maps/search/36.85,-75.98 and /maps/dir//36.85,-75.98 */
    for (const seg of url.pathname.split('/')) {
      const at = pair(decode(seg))
      if (at !== null) return { status: 'ok', at, label: null }
    }
    return { status: 'none' }
  }

  /* Apple: ll=, q=, sll=, coordinate=, daddr=, address names with no pair are not a coordinate. */
  for (const key of ['ll', 'q', 'sll', 'coordinate', 'daddr', 'center']) {
    const at = pair(p.get(key))
    if (at !== null) return { status: 'ok', at, label: p.get('name') ?? null }
  }
  return /^\/p\//.test(url.pathname) ? { status: 'short' } : { status: 'none' }
}

/** What to say when a pasted link gave no place. Plain words, nothing was sent. */
export function mapsLinkWords(r: MapsLink): string {
  if (r.status === 'short') return 'That is a short link. It holds no position, and opening it would mean asking another server, so it is not opened. Open it in your maps app and copy the long address, or press and hold the spot there and paste the numbers.'
  if (r.status === 'none') return 'No position found in that. Paste a link from Google Maps or Apple Maps, or two numbers like 36.85, -75.98.'
  return ''
}
