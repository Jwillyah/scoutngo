import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { answer, epaUvFixture } from '../scripts/gate/fixtures.mjs'
import { EPA_DAILY, EPA_HOURLY, POST, resetUv } from '../api/uv.ts'
import { epaDateTime, parseEpaDaily, parseEpaHourly, usZipFromReverse, uvTileLine, uvToday, type EpaUv } from '../src/core/uvNws.ts'
import { forgetUvHere, UV_ENDPOINT, uvForZip, ZIP_STORAGE_KEY, zipFor } from '../src/lib/uvHere.ts'
import { WEATHER_EXTRA_NAMES } from '../src/lib/tideSheetData.ts'
import { isYours } from '../src/lib/backup.ts'

/*
 * SIMPLE-8b, 1.7 + 1.8: UV FROM THE NWS. 9 Dec at 12:09 PM in Virginia Beach
 * the UV tile said 3 "moderate till 1 PM"; Apple said 2 Low, peak 2 at noon.
 * The EPA's answers below are the ones it sent for ZIP 23451 on 10 Dec 2026
 * (one request each, as the project, ScoutNGo (+https://github.com/Jwillyah/scoutngo)).
 */
const LIVE_HOURLY = [
  { ORDER: 2, ZIP: '23451', CITY: 'Virginia Beach', STATE: 'VA', DATE_TIME: 'Dec/10/2026 07 AM', UV_VALUE: 0 },
  { ORDER: 3, ZIP: '23451', CITY: 'Virginia Beach', STATE: 'VA', DATE_TIME: 'Dec/10/2026 08 AM', UV_VALUE: 0 },
  { ORDER: 4, ZIP: '23451', CITY: 'Virginia Beach', STATE: 'VA', DATE_TIME: 'Dec/10/2026 09 AM', UV_VALUE: 0 },
  { ORDER: 5, ZIP: '23451', CITY: 'Virginia Beach', STATE: 'VA', DATE_TIME: 'Dec/10/2026 10 AM', UV_VALUE: 0 },
  { ORDER: 6, ZIP: '23451', CITY: 'Virginia Beach', STATE: 'VA', DATE_TIME: 'Dec/10/2026 11 AM', UV_VALUE: 1 },
  { ORDER: 7, ZIP: '23451', CITY: 'Virginia Beach', STATE: 'VA', DATE_TIME: 'Dec/10/2026 12 PM', UV_VALUE: 1 },
  { ORDER: 8, ZIP: '23451', CITY: 'Virginia Beach', STATE: 'VA', DATE_TIME: 'Dec/10/2026 01 PM', UV_VALUE: 1 },
  { ORDER: 9, ZIP: '23451', CITY: 'Virginia Beach', STATE: 'VA', DATE_TIME: 'Dec/10/2026 02 PM', UV_VALUE: 1 },
  { ORDER: 10, ZIP: '23451', CITY: 'Virginia Beach', STATE: 'VA', DATE_TIME: 'Dec/10/2026 03 PM', UV_VALUE: 0 },
  { ORDER: 11, ZIP: '23451', CITY: 'Virginia Beach', STATE: 'VA', DATE_TIME: 'Dec/10/2026 04 PM', UV_VALUE: 0 },
  { ORDER: 12, ZIP: '23451', CITY: 'Virginia Beach', STATE: 'VA', DATE_TIME: 'Dec/10/2026 05 PM', UV_VALUE: 0 },
  { ORDER: 13, ZIP: '23451', CITY: 'Virginia Beach', STATE: 'VA', DATE_TIME: 'Dec/10/2026 06 PM', UV_VALUE: 0 },
]
const LIVE_DAILY = [{ ZIP_CODE: '23451', CITY: 'Virginia Beach', STATE: 'VA', UV_INDEX: '1', UV_ALERT: '0', DATE: 'Dec/10/2026' }]
const TZ = 'America/New_York'
/* 12:09 PM in Virginia Beach. */
const NOON_09 = new Date('2026-12-10T17:09:00Z')
const hourWord = (d: Date) => {
  const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', hour12: false }).format(d)) % 24
  return h === 12 ? 'noon' : `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'AM' : 'PM'}`
}

describe('the EPA\'s answers, read', () => {
  it('the hours, in the ZIP\'s own clock', () => {
    expect(epaDateTime('Dec/10/2026 07 AM')).toEqual({ date: '2026-12-10', hour: 7 })
    expect(epaDateTime('Dec/10/2026 12 PM')).toEqual({ date: '2026-12-10', hour: 12 })
    expect(epaDateTime('Dec/10/2026 12 AM')).toEqual({ date: '2026-12-10', hour: 0 })
    expect(epaDateTime('Dec/10/2026 06 PM')).toEqual({ date: '2026-12-10', hour: 18 })
    expect(epaDateTime('10/12/2026 6')).toBeNull()
    const h = parseEpaHourly(LIVE_HOURLY)
    expect(h).toHaveLength(12)
    expect(h[5]).toEqual({ date: '2026-12-10', hour: 12, uv: 1 })
    expect(parseEpaHourly({ error: 'x' })).toEqual([])
  })
  it('the day: its index (a string in the EPA\'s answer) and the alert', () => {
    expect(parseEpaDaily(LIVE_DAILY)).toEqual({ date: '2026-12-10', index: 1, alert: false })
    expect(parseEpaDaily([{ ...LIVE_DAILY[0], UV_ALERT: '1' }])?.alert).toBe(true)
    expect(parseEpaDaily([])).toBeNull()
  })
})

describe('the tile', () => {
  const nws: EpaUv = { zip: '23451', hours: parseEpaHourly(LIVE_HOURLY), day: parseEpaDaily(LIVE_DAILY) }
  it('10 Dec at 12:09 PM: "Low · peak 1 at noon · NWS", the NWS\'s own number now', () => {
    const u = uvToday({ nws, estimate: [], now: NOON_09, timeZone: TZ, sunDown: false })!
    expect(u).toMatchObject({ now: 1, peak: 1, source: 'NWS', alert: false })
    expect(uvTileLine(u, hourWord)).toBe('Low · peak 1 at noon · NWS')
  })
  it('the batch\'s day, 2 at its peak from 11 AM to 1 PM: "Low · peak 2 at noon · NWS"', () => {
    const two = { ...nws, hours: nws.hours.map((h) => ({ ...h, uv: h.hour >= 11 && h.hour <= 13 ? 2 : h.uv })) }
    const u = uvToday({ nws: two, estimate: [], now: NOON_09, timeZone: TZ, sunDown: false })!
    expect(u.now).toBe(2)
    expect(uvTileLine(u, hourWord)).toBe('Low · peak 2 at noon · NWS')
  })
  it('the NWS wins over the estimate when both say (the estimate said 3 on 9 Dec)', () => {
    const est = Array.from({ length: 24 }, (_, i) => ({ at: new Date(Date.parse('2026-12-10T05:00:00Z') + i * 3_600_000), uv: 3 }))
    expect(uvToday({ nws, estimate: est, now: NOON_09, timeZone: TZ, sunDown: false })?.source).toBe('NWS')
  })
  it('no ZIP (or no answer): Open-Meteo\'s hours, rounded, said as an estimate', () => {
    const est = Array.from({ length: 24 }, (_, i) => ({ at: new Date(Date.parse('2026-12-10T05:00:00Z') + i * 3_600_000), uv: [0, 0, 0, 0, 0, 0, 0, 0.3, 0.6, 0.9, 1.4, 1.8, 2.4, 1.6, 1.2, 0.2, 0, 0, 0, 0, 0, 0, 0, 0][i] }))
    const u = uvToday({ nws: null, estimate: est, now: NOON_09, timeZone: TZ, sunDown: false })!
    expect(u).toMatchObject({ now: 2, peak: 2, source: 'estimate' })
    expect(uvTileLine(u, hourWord)).toBe('Low · peak 2 at noon · estimate')
  })
  it('a day that never rises: "Low all day"; with the sun down and no hour, now is 0; an alert is said', () => {
    const flat = { ...nws, hours: nws.hours.map((h) => ({ ...h, uv: 0 })) }
    expect(uvTileLine(uvToday({ nws: flat, estimate: [], now: NOON_09, timeZone: TZ, sunDown: false })!, hourWord)).toBe('Low all day · NWS')
    const night = uvToday({ nws, estimate: [], now: new Date('2026-12-10T23:30:00Z'), timeZone: TZ, sunDown: true })!
    expect(night.now).toBe(0)
    expect(uvTileLine(night, hourWord)).toBe('Low · peak 1 at noon · NWS')
    const hot = { ...nws, hours: nws.hours.map((h) => ({ ...h, uv: h.hour === 13 ? 9 : 6 })), day: { date: '2026-12-10', index: 9, alert: true } }
    expect(uvTileLine(uvToday({ nws: hot, estimate: [], now: NOON_09, timeZone: TZ, sunDown: false })!, hourWord)).toBe('High · peak 9 at 1 PM · UV alert · NWS')
  })
  it('yesterday\'s answer is not today\'s; nothing at all is null (the tile says a dash)', () => {
    expect(uvToday({ nws, estimate: [], now: new Date('2026-12-11T17:00:00Z'), timeZone: TZ, sunDown: false })).toBeNull()
  })
  it('the estimate is the cloud-adjusted uv_index, never the clear-sky one', () => {
    expect(WEATHER_EXTRA_NAMES).toContain('uv_index')
    expect(WEATHER_EXTRA_NAMES as readonly string[]).not.toContain('uv_index_clear_sky')
    expect(readFileSync('src/lib/uvHere.ts', 'utf8')).toMatch(/extra\.values\.uv_index\?\.\[i\]/)
  })
})

describe('the ZIP, from the reverse geocode', () => {
  it('a US postcode only', () => {
    expect(usZipFromReverse({ address: { postcode: '23451', country_code: 'us' } })).toBe('23451')
    expect(usZipFromReverse({ address: { postcode: '23451-1234', country_code: 'us' } })).toBe('23451')
    expect(usZipFromReverse({ address: { postcode: '1100-148', country_code: 'pt' } })).toBeNull()
    expect(usZipFromReverse({ address: { country_code: 'us' } })).toBeNull()
    expect(usZipFromReverse(null)).toBeNull()
  })
})

describe('/api/uv', () => {
  const realFetch = globalThis.fetch
  let asked: { url: string; ua: string | null }[] = []
  beforeEach(() => {
    resetUv()
    asked = []
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      asked.push({ url, ua: new Headers(init?.headers).get('user-agent') })
      const a = await answer(url)
      return new Response(new Uint8Array(a.body), { status: a.status, headers: { 'content-type': a.type } })
    }) as typeof fetch
  })
  afterEach(() => {
    globalThis.fetch = realFetch
  })
  const post = (body: unknown) => POST(new Request('http://127.0.0.1/api/uv', { method: 'POST', body: JSON.stringify(body) }))

  it('takes a ZIP alone, asks the EPA with the ZIP and the project\'s name, and answers from the gate\'s fixture', async () => {
    const r = await post({ zip: '23451' })
    expect(r.status).toBe(200)
    expect(asked.map((a) => a.url).sort()).toEqual([`${EPA_DAILY}/23451/JSON`, `${EPA_HOURLY}/23451/JSON`])
    expect(asked.every((a) => a.ua === 'ScoutNGo (+https://github.com/Jwillyah/scoutngo)')).toBe(true)
    const b = (await r.json()) as { status: string } & EpaUv
    expect(b.status).toBe('ok')
    expect(b.hours).toHaveLength(12)
    expect(b.day?.index).toBe(2)
  })
  it('keeps the answer for the ZIP an hour: a second ask reaches nobody', async () => {
    await post({ zip: '23451' })
    await post({ zip: '23451' })
    expect(asked).toHaveLength(2)
  })
  it('refuses anything but five digits: no coordinate, no words', async () => {
    for (const body of [{ zip: '2345' }, { zip: '23451-1234' }, { lat: 36.85, lon: -75.98 }, { zip: 23451 }]) expect((await post(body)).status).toBe(400)
    expect(asked).toEqual([])
  })
  it('the gate\'s fixture is today\'s, in the shape the EPA sent', () => {
    const now = new Date('2026-12-10T17:09:00Z')
    const h = parseEpaHourly(epaUvFixture(new URL(`${EPA_HOURLY}/23451/JSON`), now))
    expect(h[0]).toEqual({ date: '2026-12-10', hour: 7, uv: 0 })
    expect(Math.max(...h.map((x) => x.uv))).toBe(2)
    expect(parseEpaDaily(epaUvFixture(new URL(`${EPA_DAILY}/23451/JSON`), now))).toEqual({ date: '2026-12-10', index: 2, alert: false })
  })
})

describe('the phone\'s side', () => {
  const realFetch = globalThis.fetch
  let sent: { url: string; body: string | null }[] = []
  let stored: Map<string, string>
  let geocode: () => Response
  beforeEach(() => {
    forgetUvHere()
    sent = []
    stored = new Map()
    vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, String(v)), removeItem: (k: string) => void stored.delete(k) })
    geocode = () => Response.json({ address: { postcode: '23451', country_code: 'us' } })
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      sent.push({ url: String(input), body: typeof init?.body === 'string' ? init.body : null })
      if (String(input) === '/api/geocode') return geocode()
      return Response.json({ status: 'ok', zip: '23451', hours: parseEpaHourly(LIVE_HOURLY), day: parseEpaDaily(LIVE_DAILY) })
    }) as typeof fetch
  })
  afterEach(() => {
    globalThis.fetch = realFetch
    vi.unstubAllGlobals()
  })
  /* SIMPLE-8b (decided 10 Dec): the ZIP is looked up once a spot, not once a session: kept on the phone. */
  const geocodes = () => sent.filter((x) => x.url === '/api/geocode').length
  it('the ZIP is kept on the phone: a new session (memory forgotten) asks no geocode for the same spot', async () => {
    expect(await zipFor({ lat: 36.852_11, lon: -75.977_43 })).toBe('23451')
    await Promise.resolve()
    expect(geocodes()).toBe(1)
    expect(JSON.parse(stored.get(ZIP_STORAGE_KEY) ?? '{}')['36.85,-75.98']?.zip).toBe('23451')
    forgetUvHere()
    /* The same spot to 2 decimals, a later session: the kept ZIP, nothing asked. */
    expect(await zipFor({ lat: 36.849, lon: -75.981 })).toBe('23451')
    expect(geocodes()).toBe(1)
    /* Another spot is looked up once. */
    expect(await zipFor({ lat: 35.25, lon: -75.53 })).toBe('23451')
    expect(geocodes()).toBe(2)
  })
  it('kept by the spot\'s 2-decimal key and the ZIP only: no name, no address, nothing else', async () => {
    geocode = () => Response.json({ display_name: '123 Main St, Virginia Beach', address: { road: 'Main St', house_number: '123', postcode: '23451-1234', country_code: 'us' } })
    await zipFor({ lat: 36.852_11, lon: -75.977_43 })
    await Promise.resolve()
    const kept = stored.get(ZIP_STORAGE_KEY) ?? ''
    expect(Object.keys(JSON.parse(kept))).toEqual(['36.85,-75.98'])
    /* SIMPLE-8c: the entry's own save time ("…:31.123Z") is not an address;
       read everything but it, or the check fails one run in a thousand. */
    expect(Object.keys(JSON.parse(kept)['36.85,-75.98']).sort()).toEqual(['at', 'zip'])
    expect(kept.replace(/"at":"[^"]*"/g, '')).not.toMatch(/Main|123|display|-75\.977|36\.852/)
    expect(JSON.parse(kept)['36.85,-75.98'].zip).toBe('23451')
  })
  it('a failure is not kept: the next session asks again', async () => {
    geocode = () => new Response('busy', { status: 503 })
    expect(await zipFor({ lat: 36.852_11, lon: -75.977_43 })).toBeNull()
    await Promise.resolve()
    expect(stored.has(ZIP_STORAGE_KEY)).toBe(false)
    forgetUvHere()
    geocode = () => Response.json({ address: { postcode: '23451', country_code: 'us' } })
    expect(await zipFor({ lat: 36.852_11, lon: -75.977_43 })).toBe('23451')
    expect(geocodes()).toBe(2)
  })
  it('the kept ZIPs are a cache, not carried in a backup', () => {
    expect(ZIP_STORAGE_KEY).toBe('scoutngo.uvZip.v1')
    expect(isYours(ZIP_STORAGE_KEY)).toBe(false)
  })
  it('a US spot the geocoder gave no postcode is kept as none: asked once', async () => {
    geocode = () => Response.json({ address: { country_code: 'us' } })
    expect(await zipFor({ lat: 36.9, lon: -76.1 })).toBeNull()
    await Promise.resolve()
    forgetUvHere()
    expect(await zipFor({ lat: 36.9, lon: -76.1 })).toBeNull()
    expect(geocodes()).toBe(1)
  })
  it('the ZIP from the pin to 2 decimals; then only the ZIP goes to /api/uv', async () => {
    const zip = await zipFor({ lat: 36.852_11, lon: -75.977_43 })
    expect(zip).toBe('23451')
    const geo = JSON.parse(sent[0].body ?? '{}') as { service: string; params: Record<string, string> }
    expect(geo.service).toBe('reverse')
    expect([geo.params.lat, geo.params.lon]).toEqual(['36.85', '-75.98'])
    const u = await uvForZip(zip!)
    expect(u?.hours).toHaveLength(12)
    expect(sent[1]).toEqual({ url: UV_ENDPOINT, body: JSON.stringify({ zip: '23451' }) })
  })
  it('outside the US nothing is asked', async () => {
    expect(await zipFor({ lat: 38.72, lon: -9.14 })).toBeNull()
    expect(sent).toEqual([])
  })
})
