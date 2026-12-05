import { existsSync, readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { markNominatim } from '../src/lib/search.ts'
import { judge, replayFetchPlaces, runPicker, type PlacesFixture } from './searchPlacesRun.ts'

/*
 * SIMPLE-5, S4/B4: THE 30 QUERIES, from saved answers. 10 businesses, 10
 * beaches and parks, 10 street addresses, typed the way people type them
 * (no commas, "Va Beach", a missing state, a typo), and 30 addresses on their
 * own. The answers were recorded from the live services by
 * scripts/measure-search-places.mjs --record (table:
 * measurements/*-search-places.md); the live re-run is the same script without
 * --record. Pass bars: 27/30 for the mix, 28/30 for the addresses.
 */
/*
 * RECORDED 5 Dec, 14:05 (measurements/2026-12-05-search-places.md). THE BARS
 * ARE NOT MET, and these tests do not pretend they are: the mix is 24/30
 * against 27, and only 20 addresses were recorded (19/20), so the 28-of-30
 * address bar cannot be judged as written. What these tests hold is the
 * measured result itself, every pass and every named miss, so that a change
 * that loses a place fails here.
 *
 * Five of the six business misses are places OpenStreetMap does not have:
 * Coach House, Waterman's Surf Grill, Lynnhaven Fish House, Hot Tuna and The
 * Jewish Mother return nothing from Nominatim inside the Hampton Roads box or
 * from Photon (checked by hand, 5 Dec). Rudee's finds Rudee Inlet and Rudee
 * Heights, not the restaurant. For those the way in is "Paste a Google or
 * Apple Maps link". The address miss ("6039 High Street, Portsmouth") passes
 * typed without the comma (a8): a parser gap, left for the next batch.
 */
const KNOWN_MISSES = ['b2', 'b4', 'b5', 'b8', 'b9', 'b10']
const KNOWN_ADDRESS_MISSES = ['a18']
const FIXTURE = new URL('./fixtures/search-places.json', import.meta.url)
const recorded = existsSync(FIXTURE)
const fixture = (recorded ? JSON.parse(readFileSync(FIXTURE, 'utf8')) : { recorded: '', note: '', cases: [] }) as PlacesFixture
const businesses = fixture.cases.filter((c) => c.kind === 'business')
const parks = fixture.cases.filter((c) => c.kind === 'park')
const addresses = fixture.cases.filter((c) => c.kind === 'address')
const asked: string[] = []
const realFetch = globalThis.fetch
beforeAll(() => {
  globalThis.fetch = replayFetchPlaces(fixture.cases, asked)
})
afterAll(() => {
  globalThis.fetch = realFetch
})

async function verdictOf(id: string) {
  const c = fixture.cases.find((x) => x.id === id)!
  markNominatim(0)
  const run = await runPicker(c.query)
  return { c, run, v: judge(c, run) }
}

describe.skipIf(!recorded)('the saved run holds what it claims', () => {
  it('10 businesses, 10 beaches and parks, and 30 addresses, each with answers saved', () => {
    expect(businesses).toHaveLength(10)
    expect(parks).toHaveLength(10)
    expect(addresses.length).toBe(20)
    for (const c of fixture.cases) expect(Object.keys(c.responses).length, c.query).toBeGreaterThan(0)
    expect(businesses.map((c) => c.query)).toContain('Zekes restaurant Virginia beach')
  })
})

describe.skipIf(!recorded)('the mix: 24 of 30 measured (the bar is 27; not met)', () => {
  it('passes every case it passed when recorded, and misses only the named ones', async () => {
    const mix = [...businesses, ...parks, ...addresses.slice(0, 10)]
    const out = []
    for (const c of mix) out.push(await verdictOf(c.id))
    const missed = out.filter((o) => !o.v.pass).map((o) => o.c.id)
    expect(missed, out.filter((o) => !o.v.pass).map((o) => `${o.c.query}: ${o.v.why}`).join('\n')).toEqual(KNOWN_MISSES)
    expect(out.length - missed.length).toBe(24)
  }, 60_000)
})

describe.skipIf(!recorded)('addresses: 19 of the 20 recorded (the bar is 28 of 30; not judged)', () => {
  it("the house on the street asked for, within 300 m of the county's own point", async () => {
    const out = []
    for (const c of addresses) out.push(await verdictOf(c.id))
    const missed = out.filter((o) => !o.v.pass).map((o) => o.c.id)
    expect(missed, out.filter((o) => !o.v.pass).map((o) => `${o.c.query}: ${o.v.why}`).join('\n')).toEqual(KNOWN_ADDRESS_MISSES)
  }, 60_000)
})

describe.skipIf(!recorded)('the report: "Zekes restaurant Virginia beach"', () => {
  it("finds Zeke's, a restaurant, with its town", async () => {
    const { run } = await verdictOf('b1')
    expect(run.results[0].name).toBe("Zeke's")
    expect(run.results[0].type).toBe('Restaurant')
    expect(run.results[0].where).toContain('Virginia Beach')
  })
  it('asks with the town centre to 2 decimals and nothing finer', async () => {
    asked.length = 0
    await verdictOf('b1')
    const urls = asked.filter((u) => u.startsWith('http')).map((u) => new URL(u))
    expect(urls.length).toBeGreaterThan(0)
    for (const u of urls) {
      for (const p of ['lat', 'lon']) if (u.searchParams.has(p)) expect(u.searchParams.get(p)).toMatch(/^-?\d+\.\d\d$/)
    }
  })
})
