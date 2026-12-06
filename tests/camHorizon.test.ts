/* SIMPLE-5 addendum 5, F4: the sun and the moon against a cam's view (src/core/camHorizon.ts). */
import { describe, expect, it } from 'vitest'
import { bodyInView, bodyWords, camHorizon, CAM_VIEW_HALF_DEG, facingWords, signedOff } from '../src/core/camHorizon.ts'
import { bodyPosition, getSunArc } from '../src/core/sun.ts'

const VB = { lat: 36.85, lon: -75.98 }

describe('bodyInView: where a body falls in a view facing E (90°)', () => {
  it('straight ahead and up: the middle of the view, above the line', () => {
    const b = bodyInView('sun', 90, 90, 20)
    expect(b).toMatchObject({ where: 'ahead', up: true, x: 0.5 })
    expect(b.y).toBeCloseTo(20 / 60)
  })
  it('ahead and to one side: across the view in proportion', () => {
    expect(bodyInView('sun', 90, 90 - 22.5, 5).x).toBeCloseTo(0.25)
    expect(bodyInView('sun', 90, 90 + CAM_VIEW_HALF_DEG, 5)).toMatchObject({ where: 'ahead', x: 1 })
  })
  it('left and right: north of an east view is to the left, south to the right, drawn at that edge', () => {
    expect(bodyInView('sun', 90, 0, 10)).toMatchObject({ where: 'left', x: 0, offDeg: -90 })
    expect(bodyInView('sun', 90, 180, 10)).toMatchObject({ where: 'right', x: 1, offDeg: 90 })
  })
  it('behind: the sun in the west for an east view is not drawn', () => {
    const b = bodyInView('sun', 90, 270, 30)
    expect(b).toMatchObject({ where: 'behind', x: null })
    expect(bodyWords(b)).toBe('Sun behind the cam, up')
  })
  it('wraps north: a view facing 350° sees 10° as 20° to the right', () => {
    expect(signedOff(350, 10)).toBe(20)
    expect(signedOff(10, 350)).toBe(-20)
    expect(bodyInView('moon', 350, 10, 5).where).toBe('ahead')
  })
  it('below the horizon: not up, drawn under the line, floored at -15°', () => {
    const b = bodyInView('sun', 90, 100, -40)
    expect(b.up).toBe(false)
    expect(b.y).toBeCloseTo(-15 / 60)
    expect(bodyWords(b)).toBe('Sun in view, below the horizon')
  })
  it('high: capped at the top of the drawn sky', () => {
    expect(bodyInView('sun', 180, 180, 75).y).toBe(1)
  })
})

describe('camHorizon: suncalc, not a guess', () => {
  it('no recorded facing, no horizon', () => {
    expect(camHorizon(null, new Date(), VB.lat, VB.lon)).toBeNull()
  })
  it('just after sunrise at Virginia Beach, an east-facing cam has the sun in view and up', () => {
    const rise = getSunArc(new Date(Date.UTC(2026, 11, 6, 17)), VB.lat, VB.lon).sunrise
    expect(rise).not.toBeNull()
    const h = camHorizon(100, new Date(rise!.at.getTime() + 20 * 60_000), VB.lat, VB.lon)!
    expect(h.sun.where).toBe('ahead')
    expect(h.sun.up).toBe(true)
    /* and a west-facing cam has the same sun behind it */
    expect(camHorizon(280, new Date(rise!.at.getTime() + 20 * 60_000), VB.lat, VB.lon)!.sun.where).toBe('behind')
  })
  it('the moon is the moon: a cam facing the moon’s azimuth has it dead ahead', () => {
    const at = new Date(Date.UTC(2026, 11, 6, 14))
    const m = bodyPosition('moon', at, VB.lat, VB.lon)
    const h = camHorizon(m.azimuth, at, VB.lat, VB.lon)!
    expect(h.moon.x).toBeCloseTo(0.5)
    expect(h.moon.altitudeDeg).toBeCloseTo(m.altitude)
    expect(h.moon.up).toBe(m.altitude > 0)
  })
})

describe('facingWords', () => {
  const at = new Date(Date.UTC(2026, 11, 6, 15))
  it('a sea facing near the sunrise bearing: "Looks E, out to sea · toward the sunrise"', () => {
    expect(facingWords(100, 'sea', at, VB.lat, VB.lon)).toBe('Looks E, out to sea · toward the sunrise')
  })
  it('a named facing near the sunset bearing', () => {
    expect(facingWords(250, 'name', at, VB.lat, VB.lon)).toBe('Looks WSW · toward the sunset')
  })
  it('a facing near neither: just the direction', () => {
    expect(facingWords(0, 'name', at, VB.lat, VB.lon)).toBe('Looks N')
  })
  it('no recorded facing: no words at all', () => {
    expect(facingWords(null, null, at, VB.lat, VB.lon)).toBeNull()
    expect(facingWords(100, null, at, VB.lat, VB.lon)).toBeNull()
  })
})
