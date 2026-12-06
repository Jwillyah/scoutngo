import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { venueToday } from '../src/core/eventDay.ts'
import { windSideWords } from '../src/core/homeDay.ts'
import { resetFreshness } from '../src/lib/freshness.ts'
import { briefInputsHeld, briefKey, clearBriefInputs, watchBriefSea } from '../src/lib/useBriefing.ts'
import { clearWeatherStore } from '../src/lib/weatherStore.ts'

/*
 * Phone, Sat 5 Dec 2026, 2:49 PM, Virginia Beach: the Wind tile said nothing
 * about offshore at 6 kt WNW. The side needs the beach's facing; the briefing
 * kept "the map tiles did not come" ('unavailable') as null, "no beach", and
 * never asked again that session. Now only 'inland' is kept; 'unavailable' is
 * asked again on the next refresh. Every request is answered here.
 */
const answers: ('unavailable' | 'inland' | { facing: number })[] = []
vi.mock('../src/lib/coast.ts', async (orig) => ({
  ...(await orig<typeof import('../src/lib/coast.ts')>()),
  coastFacing: vi.fn(async () => answers.shift() ?? 'unavailable'),
}))

const T0 = Date.UTC(2026, 11, 5, 19, 49)
/* Inland of the oceanfront: not within 500 m of a listed surf spot, so the map is asked. */
const VB = { lat: 36.84, lon: -76.0 }

describe('the Wind tile\'s side: a beach facing the map could not read is asked again', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ now: T0 })
    resetFreshness()
    clearBriefInputs(true)
    await clearWeatherStore()
    const store: Record<string, string> = {}
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v), removeItem: (k: string) => void delete store[k] })
    vi.stubGlobal('fetch', async () => new Response('{"error":true}', { status: 503 }))
  })
  afterEach(() => {
    resetFreshness()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    answers.length = 0
  })

  it('unavailable is not "no beach": the next ask gets the facing, and WNW at a beach facing east is offshore', async () => {
    answers.push('unavailable', { facing: 95 })
    const key = briefKey(VB, venueToday(new Date(T0), 'America/New_York'))
    const stop = watchBriefSea(key, VB)
    await vi.advanceTimersByTimeAsync(500)
    expect(briefInputsHeld(key)?.facing).toBeUndefined()
    /* The next ask of the source (here its retry; on the phone the 10-minute refresh, a pull, a return) asks the map again. */
    await vi.advanceTimersByTimeAsync(60_000)
    expect(briefInputsHeld(key)?.facing).toBe(95)
    expect(windSideWords(292.5, briefInputsHeld(key)?.facing ?? null)).toBe('offshore')
    stop()
  })

  it('inland is an answer, kept: no word, never a guess', async () => {
    answers.push('inland')
    const key = briefKey(VB, venueToday(new Date(T0), 'America/New_York'))
    const stop = watchBriefSea(key, VB)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(briefInputsHeld(key)?.facing).toBeNull()
    expect(windSideWords(292.5, null)).toBeNull()
    stop()
  })
})
