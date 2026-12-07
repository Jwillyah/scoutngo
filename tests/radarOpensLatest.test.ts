import { describe, expect, it } from 'vitest'
import { isNewestScan, nearestFrame, newestIndex, radarFrames, shownRadarAt, type FrameList } from '../src/core/radarFrames.ts'
import { openingAt } from '../src/core/weatherMapRoute.ts'

/*
 * Batch SIMPLE-6, H8 (6 Dec 4:20 PM near Norfolk): the Weather map's Radar
 * showed the 3:30 PM frame, 40 minutes behind the newest scan (4:10).
 *
 * The map drew the frame nearest one time, and three writers raced for it:
 * the clock at opening, Iowa State's composite time (radarValid, a second
 * service, answering late), and the slider, which spoke only when its frame
 * changed. Iowa State's composite stopped on 6 Dec from 20:10Z to 21:05Z
 * (3:10-4:05 PM: its archive has no file for those times, and the next one
 * was written at 21:07:30Z), so its "newest" time could be most of an hour
 * old, and arriving after the slider it moved the map back to that frame
 * while the slider still read "latest".
 */
const NEWEST = Date.parse('2026-12-06T21:10:00Z') / 1000 /* 4:10 PM EST */
const LIST: FrameList = {
  host: 'https://api.librewxr.net',
  past: Array.from({ length: 12 }, (_, i) => ({ time: NEWEST - (11 - i) * 600, path: `/v2/radar/${NEWEST - (11 - i) * 600}` })),
  nowcast: Array.from({ length: 6 }, (_, i) => ({ time: NEWEST + (i + 1) * 600, path: `/v2/radar/${NEWEST + (i + 1) * 600}` })),
}
const frames = radarFrames(LIST, null)
const at = (iso: string) => new Date(iso)
/* Iowa State's newest-composite time while it was stopped (any time in the gap; 3:30 PM here). */
const STALE_IEM = at('2026-12-06T20:30:00Z')

describe('the radar opens on its newest scan (H8)', () => {
  it('the old way: a late stale time from the second service chose the frame the map drew', () => {
    /* What MapView drew: the frame nearest the last time written. */
    const drawn = nearestFrame(frames, STALE_IEM)
    expect(drawn?.at.toISOString()).toBe('2026-12-06T20:30:00.000Z')
    expect(Math.round((drawn!.at.getTime() - frames[newestIndex(frames)].at.getTime()) / 60_000)).toBe(-40)
  })

  it('held at latest, whatever time was written last, the map draws the newest scan of the list it has', () => {
    /* The writes in the order they raced: the clock, the slider's newest, Iowa State's late stale time. */
    for (const last of [at('2026-12-06T21:10:00Z'), frames[newestIndex(frames)].at, STALE_IEM]) {
      expect(shownRadarAt(frames, last, true)?.toISOString()).toBe('2026-12-06T21:10:00.000Z')
    }
  })

  it('a newer list moves the held radar to its newest scan', () => {
    const later = radarFrames({ ...LIST, past: [...LIST.past.slice(1), { time: NEWEST + 600, path: `/v2/radar/${NEWEST + 600}` }], nowcast: LIST.nowcast.slice(1) }, null)
    expect(shownRadarAt(later, STALE_IEM, true)?.toISOString()).toBe('2026-12-06T21:20:00.000Z')
  })

  it('the slider resting on "latest" keeps it held; any other frame is the shooter\'s choice, drawn as asked', () => {
    expect(isNewestScan(frames, frames[newestIndex(frames)].at)).toBe(true)
    expect(isNewestScan(frames, STALE_IEM)).toBe(false)
    expect(isNewestScan(frames, frames.at(-1)!.at)).toBe(false) /* the nowcast's end */
    expect(isNewestScan(null, STALE_IEM)).toBe(false)
    expect(shownRadarAt(frames, STALE_IEM, false)?.toISOString()).toBe(STALE_IEM.toISOString())
  })

  it('off is off, and with no list yet the time asked stands', () => {
    expect(shownRadarAt(frames, null, true)).toBeNull()
    expect(shownRadarAt(null, STALE_IEM, true)).toBe(STALE_IEM)
    expect(shownRadarAt([], STALE_IEM, true)).toBe(STALE_IEM)
  })

  it('a way back in never restores a radar time (G7, kept)', () => {
    expect(openingAt('restore', { layer: 'radar', t: STALE_IEM.getTime() }, Date.parse('2026-12-06T21:20:00Z'))).toBe(Date.parse('2026-12-06T21:20:00Z'))
  })
})
