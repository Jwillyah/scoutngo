import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { AIR_FAILED, preflightRows, type PreflightInput } from '../src/core/dronePreflight.ts'
import { tfrLine, tfrRead } from '../src/core/tfrLine.ts'

/*
 * Batch SIMPLE-4, Section 1.3: no endless "checking…" (field, 30 Nov: the
 * Drone Airspace row said "Still reading the FAA data" and the TFR line
 * "checking tfr.faa.gov…" and neither finished).
 *
 * The deployed /api/tfr answered in under a second the same evening; the
 * phone's side had no end of its own. A TFR ask read and wrote the phone's
 * copy through Cache Storage with no time limit and was shared by every
 * caller for the session, and the baked airspace loader kept a failed load
 * for the session while the Drone page dropped the failure.
 */
const NEVER = () => new Promise<never>(() => undefined)
const FC = { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Polygon', coordinates: [[[-76, 36.8], [-75.9, 36.8], [-75.9, 36.9], [-76, 36.8]]] }, properties: { NOTAM_KEY: '6/1234-1', TITLE: 'Norfolk, VA, Monday, November 30, 2026 through Monday, November 30, 2026 UTC', LEGAL: '99.7' } }] }
const answered = (async () => Response.json({ status: 'ok', tfrs: FC })) as unknown as typeof fetch

async function freshLib() {
  vi.resetModules()
  return import('../src/lib/faaLiveData.ts')
}

describe('the TFR ask answers within FAA_WAIT_MS, whatever hangs underneath', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('a request that never answers: none, after 10 s, not "checking" for ever', async () => {
    const { faaLayer, FAA_WAIT_MS } = await freshLib()
    expect(FAA_WAIT_MS).toBe(10_000)
    let got: unknown = 'pending'
    void faaLayer('tfr', true, NEVER as unknown as typeof fetch).then((a) => (got = a))
    await vi.advanceTimersByTimeAsync(FAA_WAIT_MS - 1)
    expect(got).toBe('pending')
    await vi.advanceTimersByTimeAsync(1)
    expect(got).toEqual({ data: null, at: null, from: 'none' })
    expect(tfrLine(tfrRead(got as never, { lat: 36.85, lon: -75.97 }, '2026-11-30'), 'America/New_York', new Date())).toBe("TFRs: couldn't reach the FAA · other NOTAMs not checked")
  })

  it('a Cache Storage that never answers (the phone copy): still none in 10 s', async () => {
    vi.stubGlobal('caches', { open: NEVER })
    const { faaLayer, FAA_WAIT_MS } = await freshLib()
    let got: unknown = 'pending'
    void faaLayer('tfr', true, answered).then((a) => (got = a))
    await vi.advanceTimersByTimeAsync(FAA_WAIT_MS)
    expect(got).toEqual({ data: null, at: null, from: 'none' })
  })

  it('the last answer kept, with its time, when the next one does not come', async () => {
    const { faaLayer, FAA_WAIT_MS, TFR_KEEP_MS } = await freshLib()
    const first = await faaLayer('tfr', true, answered)
    expect(first.from).toBe('live')
    expect(first.data?.length).toBe(1)
    await vi.advanceTimersByTimeAsync(TFR_KEEP_MS + 1)
    let got: { from: string; at: number | null; data: unknown[] | null } | null = null
    void faaLayer('tfr', true, NEVER as unknown as typeof fetch).then((a) => (got = a as never))
    await vi.advanceTimersByTimeAsync(FAA_WAIT_MS)
    expect(got).not.toBeNull()
    expect(got!.from).toBe('kept')
    expect(got!.at).toBe(first.at)
    expect(got!.data?.length).toBe(1)
  })

  it('a stuck ask is let go: a Retry asks the network again', async () => {
    const { faaLayer, FAA_WAIT_MS } = await freshLib()
    let asked = 0
    const counting = ((...args: Parameters<typeof fetch>) => {
      asked += 1
      return asked === 1 ? NEVER() : answered(...args)
    }) as typeof fetch
    void faaLayer('tfr', true, counting)
    await vi.advanceTimersByTimeAsync(FAA_WAIT_MS)
    const again = faaLayer('tfr', true, counting)
    await vi.advanceTimersByTimeAsync(0)
    expect(asked).toBe(2)
    expect((await again).from).toBe('live')
  })
})

describe('the baked airspace: a failure says so, never "Still reading" for ever', () => {
  const base: PreflightInput = {
    air: null, marked: null, mps400: null, gust400: null, limitMps: null, speed: (m) => `${m}`, ratedMin: 30, tempC: null, temp: (c) => `${c}`,
    now: new Date('2026-11-30T20:00:00Z'), sunset: null, dusk: null, clock: () => '', tfr: { kind: 'checking' }, timeZone: 'America/New_York', fria: 'unknown', kp: null, kpWord: () => '',
  }
  const air = (i: Partial<PreflightInput>) => preflightRows({ ...base, ...i }).find((r) => r.key === 'airspace')!

  it('reading: "Still reading"; failed: the failure, amber, never green', () => {
    expect(air({}).line).toBe('Still reading the FAA data in the app')
    expect(air({ airFailed: true }).line).toBe(AIR_FAILED)
    expect(air({ airFailed: true }).tone).toBe('amber')
    expect(AIR_FAILED).toMatch(/^Couldn't read the FAA data in the app · /)
  })

  it("a failed chunk load is not kept for the session (src/lib/airspace.ts, src/lib/restrictions.ts)", () => {
    for (const f of ['src/lib/airspace.ts', 'src/lib/restrictions.ts']) {
      const src = readFileSync(f, 'utf8')
      expect(src, f).toMatch(/\(e: unknown\) => \{\s*(\/\*[^]*?\*\/\s*)?loading = null\s*throw e/)
    }
  })

  it('the Drone page no longer drops a failed read, and bounds the wait', () => {
    const page = readFileSync('src/components/DronePage.tsx', 'utf8')
    expect(page).not.toContain('void airspaceAtPoint(venue, 400).then((here) => live && setAir({ key: airKey, here }), () => undefined)')
    expect(page).toContain('}, AIR_WAIT_MS)')
    expect(page).toMatch(/recordError\('Airspace'/)
    expect(page).toContain('airFailed,')
  })
})
