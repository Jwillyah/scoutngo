import { describe, expect, it } from 'vitest'
import { FALLBACK_STEP_MIN, frameAsk, frameWords, minutesFromNewest, nearestFrame, newestIndex, PAST_MIN, PLAY_DWELL_TICKS, playTick, radarFrames, rasterTileZoom, tilesInView, type FrameList, type PlayState } from './radarFrames.ts'

/*
 * Batch SIMPLE-4, Section 2.2 (30 Nov: "scrub/Play only shows the current
 * frame"). The frames are a list with their own times; Play steps through
 * them, waits for a frame whose tiles are not in hand, and never steps to
 * "no radar".
 */
const NEWEST = 1_796_091_000 /* 2026-12-01 02:10 GMT, a live list's newest scan on 30 Nov */
/* As LibreWXR's list came on 30 Nov: 12 scans 10 minutes apart and 6 nowcast frames. */
const LIST: FrameList = {
  host: 'https://api.librewxr.net',
  past: Array.from({ length: 12 }, (_, i) => ({ time: NEWEST - (11 - i) * 600, path: `/v2/radar/${NEWEST - (11 - i) * 600}` })),
  nowcast: Array.from({ length: 6 }, (_, i) => ({ time: NEWEST + (i + 1) * 600, path: `/v2/radar/${NEWEST + (i + 1) * 600}` })),
}

describe('the frames', () => {
  it("are the list's scans of the past two hours, then its nowcast, oldest first, each at its own time", () => {
    const f = radarFrames(LIST, null)
    expect(f).toHaveLength(18)
    expect(f.filter((x) => x.kind === 'radar')).toHaveLength(12)
    expect(f.filter((x) => x.kind === 'nowcast')).toHaveLength(6)
    for (let i = 1; i < f.length; i += 1) expect(f[i].at.getTime()).toBeGreaterThan(f[i - 1].at.getTime())
    /* Every frame its own picture: no two share a path. */
    expect(new Set(f.map((x) => x.src?.path)).size).toBe(18)
    expect(f[newestIndex(f)].at.getTime()).toBe(NEWEST * 1000)
  })

  it('drop scans older than two hours before the newest, and a nowcast frame that is not ahead of it', () => {
    const old = { time: NEWEST - (PAST_MIN + 10) * 60, path: '/v2/radar/old' }
    const stale = { time: NEWEST - 600, path: '/v2/radar/stale-nowcast' }
    const f = radarFrames({ ...LIST, past: [old, ...LIST.past], nowcast: [stale, ...LIST.nowcast] }, null)
    expect(f.some((x) => x.src?.path === '/v2/radar/old')).toBe(false)
    expect(f.some((x) => x.src?.path === '/v2/radar/stale-nowcast')).toBe(false)
  })

  it("are Iowa State's composite every 10 minutes for two hours when the list did not load, with no nowcast", () => {
    const valid = new Date('2026-12-01T02:15:00Z')
    const f = radarFrames(null, valid)
    expect(f).toHaveLength(PAST_MIN / FALLBACK_STEP_MIN + 1)
    expect(f.every((x) => x.src === null && x.kind === 'radar')).toBe(true)
    expect(f[0].at.toISOString()).toBe('2026-12-01T00:15:00.000Z')
    expect(f.at(-1)!.at.getTime()).toBe(valid.getTime())
  })

  it('are none when neither service answered', () => {
    expect(radarFrames(null, null)).toEqual([])
    expect(radarFrames({ host: 'https://api.librewxr.net', past: [], nowcast: [] }, null)).toEqual([])
  })

  it('say their time against the newest scan: earlier, latest, and the nowcast as a projection', () => {
    const f = radarFrames(LIST, null)
    expect(frameWords(f, 0)).toBe('radar −110 min')
    expect(frameWords(f, 11)).toBe('radar, latest')
    expect(frameWords(f, 12)).toBe('nowcast +10 min, projected')
    expect(minutesFromNewest(f, 17)).toBe(60)
    for (let i = 0; i < f.length; i += 1) expect(frameWords(f, i)).not.toMatch(/clear|safe|now\b/i)
  })

  it('the map draws the frame nearest the time asked', () => {
    const f = radarFrames(LIST, null)
    expect(nearestFrame(f, new Date((NEWEST - 590) * 1000))?.src?.path).toBe(`/v2/radar/${NEWEST - 600}`)
    expect(nearestFrame(f, new Date((NEWEST + 1300) * 1000))?.kind).toBe('nowcast')
    expect(nearestFrame([], new Date())).toBeNull()
  })
})

describe('Play', () => {
  it('steps through every frame in turn when all are in hand, rests on the last, then starts over', () => {
    const ready = Array.from({ length: 5 }, () => true)
    let s: PlayState = { i: 0, rest: 0 }
    const seen: number[] = []
    for (let k = 0; k < 4 + PLAY_DWELL_TICKS + 1; k += 1) {
      s = playTick(s, ready)
      seen.push(s.i)
    }
    expect(seen.slice(0, 4)).toEqual([1, 2, 3, 4])
    expect(seen.slice(4, 4 + PLAY_DWELL_TICKS)).toEqual(Array.from({ length: PLAY_DWELL_TICKS }, () => 4))
    expect(seen.at(-1)).toBe(0)
  })

  it('waits on a frame whose tiles are not in hand, and goes on once they are', () => {
    const ready = [true, true, false, true]
    const s = playTick({ i: 1, rest: 0 }, ready)
    expect(s.i).toBe(1)
    expect(playTick(s, [true, true, true, true]).i).toBe(2)
  })

  it('never moves with no frames', () => {
    expect(playTick({ i: 0, rest: 0 }, [])).toEqual({ i: 0, rest: 0 })
  })
})

describe('the tiles preloaded for the view', () => {
  it('are at the zoom MapLibre draws a 256 px raster: round(zoom + 1), held to the deepest zoom', () => {
    expect(rasterTileZoom(5.4, 10)).toBe(6)
    expect(rasterTileZoom(5.6, 10)).toBe(7)
    expect(rasterTileZoom(13, 10)).toBe(10)
  })

  it("cover the view's bounds, and a view too wide is left to the map (null)", () => {
    /* Round Virginia Beach at zoom 8: a handful of zoom 9 tiles. */
    const t = tilesInView({ west: -76.8, south: 36.3, east: -75.2, north: 37.4 }, 8, 10)
    expect(t).not.toBeNull()
    expect(t!.length).toBeGreaterThan(0)
    expect(t!.length).toBeLessThanOrEqual(48)
    expect(t!.every((x) => x.z === 9)).toBe(true)
    expect(tilesInView({ west: -130, south: 20, east: -60, north: 55 }, 6, 10)).toBeNull()
  })
})

describe('a step on the slider', () => {
  it('always asks the map for a frame at its own time, the nowcast included: never for no radar', () => {
    const f = radarFrames(LIST, null)
    for (let i = 0; i < f.length; i += 1) {
      const a = frameAsk(f, i)
      expect(a).not.toBeNull()
      expect(a!.at.getTime()).toBe(f[i].at.getTime())
      expect(a!.projected).toBe(f[i].kind === 'nowcast')
    }
    /* Held to the list: a step past either end is the end's frame. */
    expect(frameAsk(f, 99)!.at.getTime()).toBe(f.at(-1)!.at.getTime())
    expect(frameAsk([], 0)).toBeNull()
  })
})
