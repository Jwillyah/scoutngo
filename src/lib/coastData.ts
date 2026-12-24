/*
 * COAST AND TROPICS, FETCHED (Batch K, Section 5). Arithmetic and reading
 * are src/core/coastWx.ts.
 *
 * WHAT LEAVES THE PHONE.
 *   api.weather.gov  the Water card's beach to 2 decimals: its public and
 *                    marine zones and its forecast office; then the office's
 *                    surf zone forecast and the zone's marine forecast
 *   this app         (/api/nhc) nothing: the active storms, and a storm's
 *                    wind-probability text by the NHC's own URL
 * Which storm is within 1000 km is worked out on the phone.
 */
import { isUsOnlySourceAvailableAt } from '../core/usOnly.ts'
import { livePeriod, type MarinePeriodIn } from '../core/marinePeriod.ts'
import { useEffect, useState } from 'react'
import { destinationPoint, distanceMeters, type LatLon } from '../core/geo.ts'
import { parseStorms, pwsFor, ripLine, stormsNear, surfZoneFor, tropicsLine } from '../core/coastWx.ts'
import { TIMEOUT_MS } from './forecast.ts'
import { nwsMarineNearAsk, nwsPointsAsk, nwsZonesAsk, urlCoord, type NoaaAsk } from '../core/locationGate.ts'
import { askNoaa } from './noaaAsk.ts'
import { pickMarineAlerts, zonesInOrder } from '../core/marineAlerts.ts'
import { nearMarineZone, zoneRings, type MarineZone, type MarineZonesFile } from '../core/marineReach.ts'

const NWS = 'https://api.weather.gov'
export const NHC_ENDPOINT = '/api/nhc'
/* SIMPLE-8d-1d, Section 5: weather.gov gets the 0.02° cell centre from the location gate, never the beach's own point; SIMPLE-8d-1e: a place goes through this app's NOAA function (api/noaa.ts), an id (zone, office, product) to weather.gov directly. */
const r2 = urlCoord
const OFFICE_NAME: Record<string, string> = { AKQ: 'Wakefield', MHX: 'Newport/Morehead City', ILM: 'Wilmington', CHS: 'Charleston', LWX: 'Sterling', PHI: 'Mount Holly', OKX: 'New York', BOX: 'Boston', MFL: 'Miami', TBW: 'Tampa Bay', JAX: 'Jacksonville', MLB: 'Melbourne', KEY: 'Key West' }

/** `path` an id path on weather.gov ("/products/…"), asked directly; or a place the gate built, asked through this app's NOAA function. */
async function nws<T>(path: string | NoaaAsk, fetchImpl: typeof fetch): Promise<T | null> {
  try {
    const r = typeof path === 'string' ? await fetchImpl(`${NWS}${path}`, { headers: { accept: 'application/geo+json' }, signal: AbortSignal.timeout(TIMEOUT_MS) }) : await askNoaa(path, fetchImpl, AbortSignal.timeout(TIMEOUT_MS))
    return r.ok ? ((await r.json()) as T) : null
  } catch {
    return null
  }
}

type Zones = { features?: { properties?: { id?: string } }[] }

export interface Coast {
  /** "Rip current risk today moderate (NWS Wakefield surf zone forecast)"; null when none is issued for the beach now. */
  rip: string | null
  surf: string | null
  /** Why there is no rip line: out of season, or the service did not answer. */
  ripWhy: string | null
  /** The marine zone's first period, as written, and its name. */
  marine: { period: string; text: string; zone: string } | null
}

/** A beach's point is often over the water, where weather.gov has no land zone or office: the nearest land round it, 1.5 then 3 km out. */
function around(beach: LatLon): LatLon[] {
  return [beach, ...[1500, 3000].flatMap((m) => [270, 0, 180, 90].map((b) => destinationPoint(beach, b, m)))]
}

/* Asked again after half an hour: the Water card opens often, and these change twice a day. */
const kept = new Map<string, { at: number; coast: Promise<Coast> }>()
export function coastFor(beach: LatLon, now = Date.now()): Promise<Coast> {
  const key = `${r2(beach.lat)},${r2(beach.lon)}`
  const k = kept.get(key)
  if (k !== undefined && now - k.at < 30 * 60_000) return k.coast
  const coast = fetchCoast(beach)
  kept.set(key, { at: now, coast })
  return coast
}

export async function fetchCoast(beach: LatLon, fetchImpl: typeof fetch = fetch, timeZone: string = Intl.DateTimeFormat().resolvedOptions().timeZone): Promise<Coast> {
  /* Batch SIMPLE-5, addendum B1: the NWS covers the US only (src/core/usOnly.ts); outside it nothing is asked. */
  if (!isUsOnlySourceAvailableAt('nws', beach.lat, beach.lon)) return { rip: null, surf: null, ripWhy: 'the NWS covers the US only', marine: null }
  const mar = await nws<Zones>(nwsZonesAsk('marine', beach), fetchImpl)
  let zone: string | null = null
  let office: string | null = null
  let asked = 0
  let answered = 0
  for (const p of around(beach)) {
    asked += 1
    const [pub, pt] = await Promise.all([nws<Zones>(nwsZonesAsk('public', p), fetchImpl), nws<{ properties?: { cwa?: string } }>(nwsPointsAsk(p), fetchImpl)])
    if (pub !== null || pt !== null) answered += 1
    zone = pub?.features?.[0]?.properties?.id ?? null
    office = pt?.properties?.cwa ?? null
    if (zone !== null && office !== null) break
    if (answered === 0 && asked >= 1) break
  }
  const marineZone = mar?.features?.[0]?.properties?.id ?? null
  let rip: string | null = null
  let surf: string | null = null
  let ripWhy: string | null = answered === 0 ? 'weather.gov did not answer' : zone === null ? 'no land zone near the beach' : null
  if (zone !== null && office !== null && /^[A-Z]{3}$/.test(office)) {
    const list = await nws<{ '@graph'?: { id?: string }[] }>(`/products/types/SRF/locations/${office}`, fetchImpl)
    const id = list?.['@graph']?.[0]?.id
    if (list === null) ripWhy = 'weather.gov did not answer'
    else if (id === undefined) ripWhy = `NWS ${OFFICE_NAME[office] ?? office} is not issuing a surf zone forecast now (it does in season)`
    else {
      const prod = /^[\w-]+$/.test(id) ? await nws<{ productText?: string }>(`/products/${id}`, fetchImpl) : null
      const s = prod?.productText === undefined ? null : surfZoneFor(prod.productText, zone)
      if (s === null) ripWhy = `the surf zone forecast does not cover ${zone}`
      else {
        rip = ripLine(s, OFFICE_NAME[office] ?? office)
        surf = s.surf
      }
    }
  }
  let marine: Coast['marine'] = null
  if (marineZone !== null && /^[A-Z]{3}\d{3}$/.test(marineZone)) {
    const f = await nws<{ properties?: { periods?: MarinePeriodIn[] } }>(`/zones/marine/${marineZone}/forecast`, fetchImpl)
    /* The period still running at the spot, never one that has ended (src/core/marinePeriod.ts; Batch QA, Section 0B). */
    const p = livePeriod(f?.properties?.periods ?? [], new Date(), timeZone)
    if (p !== null) marine = { ...p, zone: marineZone }
  }
  return { rip, surf, ripWhy, marine }
}

export interface Tropics {
  lines: string[]
  /** "34-kt winds 22% over 5 days at NORFOLK NAS (NHC)". */
  odds: string | null
}

/** The PWS rows are named for places; the nearest is found among weather stations whose names start them, within 100 km. */
async function pwsPlaces(venue: LatLon): Promise<{ name: string; at: LatLon }[]> {
  /* Batch Polish 2, Section 4: the station list is loaded when first asked. */
  const { ASOS_STATIONS } = await import('../data/asosStations.ts')
  return ASOS_STATIONS.filter(([, , lat, lon]) => distanceMeters(venue, { lat, lon }) <= 100_000).map(([, name, lat, lon]) => ({ name: name.toUpperCase(), at: { lat, lon } }))
}

export async function fetchTropics(venue: LatLon, dist: 'mi' | 'km', fetchImpl: typeof fetch = fetch): Promise<Tropics | null> {
  try {
    const r = await fetchImpl(NHC_ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (!r.ok) return null
    const near = stormsNear(venue, parseStorms(((await r.json()) as { storms?: unknown }).storms))
    if (near.length === 0) return { lines: [], odds: null }
    let odds: string | null = null
    const url = near[0].pwsUrl
    if (url !== null) {
      const t = await fetchImpl(NHC_ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pws: url }), signal: AbortSignal.timeout(TIMEOUT_MS) })
      const text = t.ok ? ((await t.json()) as { text?: string }).text : undefined
      /* Row names are like "NORFOLK NAS": a station named "Norfolk" within 100 km stands for it. */
      const rows = text === undefined ? [] : [...new Set([...text.matchAll(/^([A-Z][A-Z .'/-]+?)\s+34\s/gm)].map((m) => m[1].trim()))]
      const places = (await pwsPlaces(venue)).flatMap((p) => rows.filter((row) => row.startsWith(p.name)).map((row) => ({ name: row, at: p.at })))
      const p = text === undefined ? null : pwsFor(text, places, venue)
      if (p !== null && p.p34 !== null) odds = `Tropical-storm-force winds (34 kt) ${p.p34}% over 5 days at ${p.place.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())}${p.p64 === null || p.p64 === 0 ? '' : `, hurricane-force ${p.p64}%`} (NHC)`
    }
    return { lines: near.map((s) => tropicsLine(s, dist)), odds }
  } catch {
    return null
  }
}

/*
 * THE MARINE ZONES' ALERTS (Batch N E5: a Small Craft Advisory was in force
 * on 8 Nov and the home showed no banner; the point alerts are the land
 * zone's). SIMPLE-8d-2c, 6.1: not one zone, the one holding the beach's cell
 * (a cell on the sand holds none), but every marine zone within 40 km
 * (one question to this app's NOAA function with the beach's 0.02° cell;
 * the function asks round it, each point its own cell, src/core/
 * marineAlerts.ts marineZoneCells), nearest first; then their alerts in
 * force in one question by id (/alerts/active?zone=ANZ656,ANZ634,…), each
 * once, one per event (the nearest zone's). Kept 30 min.
 */
export interface MarineAlert {
  event: string
  ends: Date | null
  zone: string
  /** Addendum 6, G5: the NWS's onset (else effective), and its text for the home's alert sheet; absent or null when it gave none. */
  onset?: Date | null
  url?: string | null
  headline?: string
  description?: string
  sender?: string
  /** SIMPLE-8d-2i, 1: the NWS's area words ("... out 20 NM", "... from 20 to 60 NM"), so the offshore band is said apart (src/core/beachAlerts.ts). */
  areaDesc?: string
  /** The zones the NWS names it for (its UGC codes). */
  zones?: string[]
  /** SIMPLE-8d-2f 4b: a farther zone's same event starts before this one (src/core/marineAlerts.ts pickMarineAlerts). */
  earlierOnset?: Date | null
}
type MarineFeature = { id?: unknown; properties?: { event?: string; ends?: string | null; expires?: string | null; onset?: string | null; effective?: string | null; headline?: string | null; description?: string | null; senderName?: string | null; areaDesc?: string | null; geocode?: { UGC?: unknown } } }
const keptAlerts = new Map<string, { at: number; list: Promise<MarineAlert[] | null> }>()

let zonesLoaded: Promise<MarineZone[] | null> | null = null
let zonesReads = 0
/**
 * The NWS marine zones the app ships (src/data/marineZones.json, its own chunk), read once; null when the chunk
 * did not load (tried again next time). SIMPLE-8d-2h step 1 (23 Dec): asked only when a marine alert came back
 * for the spot's zones, never in the first load.
 */
export function loadMarineZones(): Promise<MarineZone[] | null> {
  zonesReads += 1
  zonesLoaded ??= import('../data/marineZones.json').then(
    (m) => zoneRings(m.default as MarineZonesFile),
    () => {
      zonesLoaded = null
      return null
    },
  )
  return zonesLoaded
}
/** How many times the zones were asked for (tests: never without an alert). */
export const marineZonesReads = (): number => zonesReads

export function marineAlertsFor(beach: LatLon, fetchImpl: typeof fetch = fetch, now = Date.now()): Promise<MarineAlert[] | null> {
  const key = `${r2(beach.lat)},${r2(beach.lon)}`
  const k = keptAlerts.get(key)
  if (k !== undefined && now - k.at < 30 * 60_000) return k.list
  /* Batch SIMPLE-5, addendum B1: the NWS covers the US only (src/core/usOnly.ts); outside it nothing is asked. */
  if (!isUsOnlySourceAvailableAt('nws', beach.lat, beach.lon)) return Promise.resolve([])
  const list = (async () => {
    /*
     * SIMPLE-8d-2h step 1 (23 Dec), the order: the zone list first (this app's own NOAA function answers the
     * marine zones within 40 km of the spot's cell, nearest first), then their alerts. Only when an alert came
     * back are the shipped polygons loaded, to decide "near" as Jwilly defined it (8d-2g 4a: within 40 km of
     * the EDGE of a zone, src/core/marineReach.ts). No alert: the polygons are never loaded. An inland pin asks
     * the zone list (as before 8d-2g) and gets none; weather.gov itself is not asked.
     */
    const near = await nws<Zones>(nwsMarineNearAsk(beach), fetchImpl)
    if (near === null) return null
    const zones = zonesInOrder([(near.features ?? []).map((x) => x.properties?.id)])
    if (zones.length === 0) return []
    const got = await nws<{ features?: MarineFeature[] }>(`/alerts/active?zone=${zones.join(',')}`, fetchImpl)
    if (got === null) return null
    const alerts = pickMarineAlerts(parseMarineAlerts(got, zones[0]).map((a) => ({ ...a, id: a.url ?? null, zones: a.zones ?? [] })), zones).map(({ id: _id, ...a }) => a)
    if (alerts.length === 0) return []
    /* Polygons that did not load: the alerts stand (the zone list already put them within 40 km of the cell); a warning is never hidden for a chunk. */
    const marine = await loadMarineZones()
    if (marine !== null && !nearMarineZone(beach, marine)) return []
    return alerts
  })()
  keptAlerts.set(key, { at: now, list })
  return list
}

export function parseMarineAlerts(got: { features?: MarineFeature[] }, zone: string): MarineAlert[] {
  const when = (x: string | null | undefined) => {
    const d = typeof x === 'string' && x !== '' ? new Date(x) : null
    return d !== null && Number.isFinite(d.getTime()) ? d : null
  }
  return (got.features ?? []).flatMap((f) => {
    const p = f.properties
    if (typeof p?.event !== 'string' || p.event === '') return []
    const url = typeof f.id === 'string' && /^https:\/\/api\.weather\.gov\/alerts\//.test(f.id) ? f.id : null
    const ugc = p.geocode?.UGC
    const zones = Array.isArray(ugc) ? ugc.filter((z): z is string => typeof z === 'string') : [zone]
    return [{ event: p.event, ends: when(p.ends) ?? when(p.expires), zone, onset: when(p.onset) ?? when(p.effective), url, headline: p.headline ?? '', description: (p.description ?? '').trim(), sender: p.senderName ?? '', areaDesc: p.areaDesc ?? '', zones }]
  })
}

export function useMarineAlerts(beach: LatLon | null): MarineAlert[] | null {
  const [list, setList] = useState<MarineAlert[] | null>(null)
  const lat = beach?.lat
  const lon = beach?.lon
  useEffect(() => {
    if (lat === undefined || lon === undefined) return
    let live = true
    void marineAlertsFor({ lat, lon }).then((l) => live && setList(l))
    return () => {
      live = false
    }
  }, [lat, lon])
  return list
}

export function useCoast(beach: LatLon | null, venue: LatLon | null, dist: 'mi' | 'km', on: boolean): { coast: Coast | null; tropics: Tropics | null } {
  const [coast, setCoast] = useState<Coast | null>(null)
  const [tropics, setTropics] = useState<Tropics | null>(null)
  const bl = beach?.lat
  const bo = beach?.lon
  const vl = venue?.lat
  const vo = venue?.lon
  useEffect(() => {
    if (!on) return
    let live = true
    if (bl !== undefined && bo !== undefined) void coastFor({ lat: bl, lon: bo }).then((c) => live && setCoast(c))
    if (vl !== undefined && vo !== undefined) void fetchTropics({ lat: vl, lon: vo }, dist).then((t) => live && setTropics(t))
    return () => {
      live = false
    }
  }, [on, bl, bo, vl, vo, dist])
  return { coast, tropics }
}
