import { describe, expect, it } from 'vitest'
import { nextLight, nextLightWords, nightLine } from './afterDark.ts'
import { getSunArc } from './sun.ts'
import { formatShortClock } from './timezone.ts'

/*
 * SIMPLE-8d-1b, 2: AFTER DARK THE DEFAULT IS THE NEXT LIGHT (the 11 Dec 8:23 PM
 * walkthrough: Now at 8 PM gave a 6:03–7:45 AM window and "That window is not
 * now"). Virginia Beach, the pier.
 */
const PIER = { lat: 36.8435575, lon: -75.9713104 }
const TZ = 'America/New_York'

describe('the next light', () => {
  it('11 Dec 8:23 PM: dark; the next light is tomorrow’s sunrise, said with the venue’s clock', () => {
    const now = new Date('2026-12-12T01:23:00Z')
    const light = nextLight(now, PIER.lat, PIER.lon, TZ)
    expect(light).not.toBeNull()
    const sunrise = getSunArc(new Date('2026-12-12T17:00:00Z'), PIER.lat, PIER.lon).sunrise?.at
    expect(light?.at.getTime()).toBe(sunrise?.getTime())
    expect(light?.date).toBe('2026-12-12')
    expect(light?.tomorrow).toBe(true)
    const clock = formatShortClock(light!.at, TZ, 12)
    expect(clock).toMatch(/^7:\d\da$/)
    expect(nextLightWords(light!, TZ)).toBe(`Sunrise tomorrow ${formatShortClock(light!.at, TZ)}`)
    expect(nightLine(light!, TZ)).toBe(`Sun’s down · next light ${formatShortClock(light!.at, TZ)}`)
  })
  it('4 AM, before dawn: the sunrise is today, not tomorrow', () => {
    const light = nextLight(new Date('2026-12-12T09:00:00Z'), PIER.lat, PIER.lon, TZ)
    expect(light?.tomorrow).toBe(false)
    expect(light?.date).toBe('2026-12-12')
  })
  it('midday and the blue hour: the light is not over', () => {
    expect(nextLight(new Date('2026-12-11T17:00:00Z'), PIER.lat, PIER.lon, TZ)).toBeNull()
    /* Ten minutes after sunset the sun is a few degrees down: still light to shoot. */
    const sunset = getSunArc(new Date('2026-12-11T17:00:00Z'), PIER.lat, PIER.lon).sunset!.at
    expect(nextLight(new Date(sunset.getTime() + 10 * 60_000), PIER.lat, PIER.lon, TZ)).toBeNull()
  })
})
