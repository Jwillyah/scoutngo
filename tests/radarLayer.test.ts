import { describe, expect, it } from 'vitest'
import { frameTemplate, frameTileUrl, radarTemplate, RADAR_MAX_ZOOM } from '../src/lib/radarLayer.ts'
import { RAIN_MAX_ZOOM } from '../src/lib/worldRain.ts'

describe('the radar layer (Batch K, Section 6; Batch SIMPLE-4, Section 2.2)', () => {
  it("a fallback frame is Iowa State's composite at its own time, through the phone's painter", () => {
    expect(radarTemplate(new Date('2026-08-04T17:30:00Z'))).toBe('rainw://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/ridge::USCOMP-N0Q-202608041730/{z}/{x}/{y}.png')
    expect(frameTemplate({ at: new Date('2026-08-04T17:30:00Z'), kind: 'radar', src: null })).toBe(radarTemplate(new Date('2026-08-04T17:30:00Z')))
  })
  it("a listed frame is LibreWXR's reflectivity (scheme 0, smoothed) at its own path", () => {
    const t = frameTemplate({ at: new Date(1_796_091_000_000), kind: 'radar', src: { host: 'https://api.librewxr.net', path: '/v2/radar/1796091000' } })
    expect(t).toBe('rainw://api.librewxr.net/v2/radar/1796091000/256/{z}/{x}/{y}/0/1_0.png')
    expect(frameTileUrl(t, { z: 7, x: 36, y: 49 })).toBe('rainw://api.librewxr.net/v2/radar/1796091000/256/7/36/49/0/1_0.png')
  })
  it('two different frames are two different tile addresses (the map is asked for a new picture on every step)', () => {
    const a = frameTemplate({ at: new Date(1_796_090_400_000), kind: 'radar', src: { host: 'https://api.librewxr.net', path: '/v2/radar/1796090400' } })
    const b = frameTemplate({ at: new Date(1_796_091_000_000), kind: 'radar', src: { host: 'https://api.librewxr.net', path: '/v2/radar/1796091000' } })
    expect(a).not.toBe(b)
    expect(radarTemplate(new Date('2026-08-04T17:30:00Z'))).not.toBe(radarTemplate(new Date('2026-08-04T17:20:00Z')))
  })
  it('both services stop at the same deepest zoom, so a frame swap never changes how far a tile is stretched', () => {
    expect(RADAR_MAX_ZOOM).toBe(RAIN_MAX_ZOOM)
  })
})
