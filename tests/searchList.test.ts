import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as census from '../api/census.ts'
import { markNominatim } from '../src/lib/search.ts'
import { hrefOf, requestKey } from './geocodeKey.ts'
import { judgeList, LIST, runList } from './searchListRun.ts'

/*
 * SIMPLE-8, 4.14: THE 15-PLACE LIST, EACH IN THE FIRST THREE ROWS.
 *
 * The picker's own search (tests/searchListRun.ts) over the answers the live
 * services gave on 9 Dec (scripts/record-search.mjs --record; the table in
 * measurements/2026-12-09-search-list.md), replayed: fetch answers only the
 * saved questions, so a change that asks something new, or ranks the right
 * place out of the first three, fails here.
 */
const FIXTURE = new URL('./fixtures/search-list-2026-12-09.json', import.meta.url)
const fixture = JSON.parse(readFileSync(FIXTURE, 'utf8')) as { userAgent: string; cases: { id: string; query: string; responses: Record<string, unknown> }[] }
const asked: string[] = []
const realFetch = globalThis.fetch

beforeAll(() => {
  const all = new Map<string, unknown>()
  for (const c of fixture.cases) for (const [u, body] of Object.entries(c.responses)) all.set(u, body)
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (hrefOf(input).startsWith('/api/census')) return census.POST(new Request('https://app.test/api/census', { method: 'POST', body: String(init?.body ?? ''), headers: { 'content-type': 'application/json' } }))
    const k = requestKey(input, init)
    asked.push(k)
    if (!all.has(k)) throw new TypeError(`no saved answer for ${k}`)
    return new Response(JSON.stringify(all.get(k)), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }) as typeof fetch
})
afterAll(() => {
  globalThis.fetch = realFetch
})

describe('the 15-place list, from the saved answers', () => {
  it('the saved run: the 15, asked as the project', () => {
    expect(fixture.cases.map((c) => c.query)).toEqual(LIST.map((c) => c.query))
    expect(fixture.userAgent).toBe('ScoutNGo (+https://github.com/Jwillyah/scoutngo)')
  })

  for (const c of LIST) {
    it(`${c.query}: the right place in the first three`, async () => {
      markNominatim(0)
      const run = await runList(c.query)
      const v = judgeList(c, run)
      expect(v.pass, `${c.query}: ${v.why}`).toBe(true)
    }, 20_000)
  }

  it('a pasted position and a maps link ask nothing at all', async () => {
    const before = asked.length
    await runList('36.85, -75.97')
    await runList('https://www.google.com/maps/place/Rudee+Inlet/@36.8312,-75.9696,15z')
    expect(asked.length).toBe(before)
  })

  it('as you type, Nominatim is asked only when Photon has not the name', async () => {
    asked.length = 0
    markNominatim(0)
    await runList('Kitty Hawk Pier')
    expect(asked[0]).toMatch(/^https:\/\/photon\.komoot\.io\//)
  })
})
