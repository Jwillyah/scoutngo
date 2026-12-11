import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FADE_MS, heldRain, keptPutAway, rainCallKey, SWIPE_AWAY_PX, SWIPE_DECIDE_PX, swipeAxis, type RainCall } from '../src/core/rainHold.ts'
import { rainGoneMoment, rainMoment } from '../src/core/homeTiles.ts'
import { RAIN_PUT_AWAY_KEY, RAIN_RECORD_KEY } from '../src/lib/rainRecord.ts'

/*
 * SIMPLE-8c, 8 and 9. 11 Dec 7:46 AM in Virginia Beach the home said "Rain no
 * longer expected · It was due 8 PM": last night's call. The phone kept the
 * 7:20 PM rain call (due 8 PM) overnight; the morning's first two dry updates
 * cleared it and dated the clearing 7:40 AM, so the card stood the next
 * morning. Any rain card is gone once its time has passed; "Rain no longer
 * expected" lasts two minutes; a card put away stays away until the call
 * changes.
 */
const ZONE = 'America/New_York'
/* EST is UTC-5: "10 19:20" is 10 Dec 7:20 PM local. */
const T = (dd: string, hhmm: string) => Date.parse(`2026-12-${dd}T${hhmm}:00-05:00`)
const call = (at: number, state: string, starts: number | null = null): RainCall => ({ at, state, startsAt: starts, intensity: state === 'starting' ? 'light' : null })
const card = (log: RainCall[], now: number) => {
  const h = heldRain(log, now)
  const d = new Date(now)
  return rainGoneMoment(h.gone, d, ZONE, FADE_MS) ?? (h.call === null ? null : rainMoment({ state: h.call.state, startsAt: h.call.startsAt === null ? null : new Date(h.call.startsAt), intensity: h.call.intensity }, d, ZONE))
}

describe('a rain card never outlives its time (8)', () => {
  /* 10 Dec: rain due 8 PM, called at 7:20 PM; the phone sleeps; 11 Dec: dry at 7:40 and 7:46 AM. */
  const night = [call(T('10', '19:20'), 'starting', T('10', '20:00'))]
  const morning = [...night, call(T('11', '07:40'), 'dry'), call(T('11', '07:46'), 'dry')]

  it('11 Dec 7:46 AM: no "Rain no longer expected · It was due 8 PM" (the phone check)', () => {
    expect(card(morning, T('11', '07:46'))).toBeNull()
    expect(heldRain(morning, T('11', '07:46')).gone).toBeNull()
  })
  it('the card said rain from 8 PM before its time, and nothing once 8 PM came', () => {
    expect(card(night, T('10', '19:30'))?.line).toBe('Light · from 8 PM')
    expect(card(night, T('10', '20:00'))).toBeNull()
    expect(card(night, T('10', '20:30'))).toBeNull()
  })
  it('cleared before its time: "Rain no longer expected" for two minutes, and never past the time it names', () => {
    expect(FADE_MS).toBe(2 * 60_000)
    const cleared = [...night, call(T('10', '19:30'), 'dry'), call(T('10', '19:36'), 'dry')]
    expect(card(cleared, T('10', '19:36'))).toMatchObject({ eyebrow: 'Rain no longer expected', line: 'It was due 8 PM' })
    expect(card(cleared, T('10', '19:37'))?.eyebrow).toBe('Rain no longer expected')
    expect(card(cleared, T('10', '19:38'))).toBeNull()
    /* Cleared at 7:59: the card's window ends at 8 PM, not 8:01. */
    const late = [...night, call(T('10', '19:53'), 'dry'), call(T('10', '19:59'), 'dry')]
    const g = rainGoneMoment(heldRain(late, T('10', '19:59')).gone, new Date(T('10', '19:59')), ZONE, FADE_MS)
    expect(g?.until?.getTime()).toBe(T('10', '20:00'))
    expect(rainGoneMoment(heldRain(late, T('10', '20:00')).gone, new Date(T('10', '20:00')), ZONE, FADE_MS)).toBeNull()
  })
})

describe('put away until the call changes (9)', () => {
  const rain = (starts: string) => heldRain([call(T('11', '14:00'), 'starting', T('11', starts))], T('11', '14:05'))
  it('the key is the call: a rain time, cleared, or none', () => {
    expect(rainCallKey(rain('14:40'))).toBe(`rain@${T('11', '14:40')}`)
    expect(rainCallKey(rain('14:50'))).not.toBe(rainCallKey(rain('14:40')))
    expect(rainCallKey(heldRain([call(T('11', '14:00'), 'dry')], T('11', '14:05')))).toBe('none')
    const gone = heldRain([call(T('11', '14:00'), 'starting', T('11', '14:40')), call(T('11', '14:06'), 'dry'), call(T('11', '14:12'), 'dry')], T('11', '14:12'))
    expect(rainCallKey(gone)).toBe(`gone@${T('11', '14:40')}`)
  })
  it('stays away while the call is the same; a new time, or a flip and back, shows it again', () => {
    const k = rainCallKey(rain('14:40'))
    expect(keptPutAway(k, k)).toBe(k)
    expect(keptPutAway(k, rainCallKey(rain('14:50')))).toBeNull()
    /* rain -> cleared drops it; the same rain call back again is not the one put away any more. */
    const flipped = keptPutAway(k, `gone@${T('11', '14:40')}`)
    expect(flipped).toBeNull()
    expect(keptPutAway(flipped, k)).toBeNull()
  })
  it('a sideways drag is decided on its first 12 px and puts the card away from 80 px', () => {
    expect(SWIPE_DECIDE_PX).toBe(12)
    expect(SWIPE_AWAY_PX).toBe(80)
    expect(swipeAxis(6, 2)).toBe('undecided')
    expect(swipeAxis(14, 3)).toBe('sideways')
    expect(swipeAxis(-14, 3)).toBe('sideways')
    expect(swipeAxis(4, 20)).toBe('other')
  })
})

describe('the card on the home (9)', () => {
  const home = readFileSync('src/components/TileHome.tsx', 'utf8')
  const css = readFileSync('src/styles/home-tiles.css', 'utf8')
  it('the rain card has a 44 px ×, and a card put away is not picked (so another moment can show)', () => {
    const x = /\n\.hmoment__x \{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(x).toContain('width: 44px')
    expect(x).toContain('height: 44px')
    expect(home).toMatch(/className="hmoment__x"[^>]*data-rain-away onClick=\{onAway\}/)
    expect(home).toMatch(/const rainM = rainAway\.away\s*\? null/)
    expect(home).toContain('useRainPutAway(rainCallKey(rainHold))')
  })
  it('kept on the phone under its own key, apart from the rain record', () => {
    expect(RAIN_PUT_AWAY_KEY).toBe('scoutngo.rainPutAway.v1')
    expect(RAIN_PUT_AWAY_KEY).not.toBe(RAIN_RECORD_KEY)
  })
})
