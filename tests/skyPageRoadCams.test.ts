import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { EVENT_CAM_DEG, eventSkyCams, roadCamSeesSun, skyCams, sunLinesToday, type CamEntry } from '../src/core/camPick.ts'
import { angleApart } from '../src/core/coastFacing.ts'
import { getSunArc, normalizeBearing } from '../src/core/sun.ts'
import { skyMomentAt, skyNowCams } from '../src/lib/skyNowCams.ts'

/*
 * SIMPLE-8c, 8 and 9 (11 Dec): Sky › Now listed two traffic cams, "I-264 /
 * Median / Berkley Bridge Control House" and "SNJB / WB / East of River
 * Channel". Both are tagged sky by hand for the water round them
 * (data/cam-tags.json), and neither has a heading anyone has read. A road cam
 * now shows on the Sky page only with its hand "sees the sky" flag AND a lens
 * heading within 60° of the day's sunrise or sunset azimuth.
 */
const CAMS = JSON.parse(readFileSync('src/data/cams.json', 'utf8')) as CamEntry[]
const HAND = JSON.parse(readFileSync('data/cam-tags.json', 'utf8')) as { tags: Record<string, { tags: string[]; skyVisible?: boolean }> }
/* Near Norfolk (the spot of the 11 Dec check), the morning of 11 Dec. */
const NORFOLK = { lat: 36.85, lon: -76.29 }
const MORNING = new Date('2026-12-11T12:46:00Z')
const SUNSET = new Date('2026-12-11T21:50:00Z')

describe('the two traffic cams of 11 Dec', () => {
  it('both are in reach and tagged sky, so the old rule (the sky tag alone) listed them', () => {
    for (const id of ['vdot-687', 'vdot-2752']) {
      const c = CAMS.find((x) => x.id === id)
      expect(c?.tags, id).toEqual(['sky', 'road'])
      expect(c?.facing, id).toBeNull()
    }
    const oldRule = CAMS.filter((c) => c.tags.includes('sky'))
    expect(oldRule.map((c) => c.id)).toEqual(expect.arrayContaining(['vdot-687', 'vdot-2752']))
  })
  it('Sky › Now shows no road cam, morning or sunset; they are behind Show all', () => {
    for (const at of [MORNING, SUNSET]) {
      const c = skyNowCams(NORFOLK, CAMS, at)
      const shown = [...(c.big === null ? [] : [c.big]), ...c.strip, ...c.others]
      expect(shown.filter((x) => x.cam.tags.includes('road')).map((x) => x.cam.id)).toEqual([])
      expect(c.road.map((x) => x.cam.id)).toEqual(expect.arrayContaining(['vdot-687', 'vdot-2752']))
      expect(c.road.length).toBe(c.hiddenRoadOnlyCount)
    }
  })
  it('the Sunset tab\'s cams: no road cam either (vdot-2298\'s facing is read from its name, no flag)', () => {
    expect(eventSkyCams(NORFOLK, CAMS, SUNSET).cams.filter((x) => x.cam.tags.includes('road'))).toEqual([])
  })
  it('no road cam carries the flag yet: none has had its still looked at', () => {
    expect(CAMS.filter((c) => c.skyVisible === true)).toEqual([])
    expect(Object.values(HAND.tags).filter((t) => t.skyVisible === true)).toEqual([])
  })
})

describe('the rule (roadCamSeesSun)', () => {
  const lines = sunLinesToday(NORFOLK, MORNING)
  const base = CAMS.find((x) => x.id === 'vdot-687') as CamEntry
  it("today's sunrise and sunset azimuths, from the sun's arc", () => {
    const arc = getSunArc(MORNING, NORFOLK.lat, NORFOLK.lon)
    expect(lines).toEqual([arc.sunrise?.azimuth, arc.sunset?.azimuth].map((d) => normalizeBearing(d as number)))
    /* December at 36.85° N: sunrise about 119°, sunset about 241°. */
    expect(lines[0]).toBeGreaterThan(110)
    expect(lines[0]).toBeLessThan(125)
    expect(lines[1]).toBeGreaterThan(235)
    expect(lines[1]).toBeLessThan(250)
  })
  it('flag and heading toward the sunset: shown; within 60° only', () => {
    const at = (facing: number, flag: boolean): CamEntry => ({ ...base, facing, facingIs: 'lens', ...(flag ? { skyVisible: true as const } : {}) })
    expect(roadCamSeesSun(at(lines[1], true), lines)).toBe(true)
    expect(roadCamSeesSun(at(lines[1] + EVENT_CAM_DEG - 1, true), lines)).toBe(true)
    expect(roadCamSeesSun(at(normalizeBearing(lines[1] + EVENT_CAM_DEG + 1), true), lines)).toBe(angleApart(normalizeBearing(lines[1] + EVENT_CAM_DEG + 1), lines[0]) <= EVENT_CAM_DEG)
    expect(roadCamSeesSun(at(0, true), lines)).toBe(false)
    expect(roadCamSeesSun(at(lines[1], false), lines)).toBe(false)
    expect(roadCamSeesSun({ ...base, skyVisible: true }, lines)).toBe(false)
  })
  it('a flagged cam facing the sunset is on the page; the same cam unflagged is not', () => {
    const flagged: CamEntry = { ...base, facing: Math.round(lines[1]), facingIs: 'lens', skyVisible: true }
    const pick = skyCams(NORFOLK, [flagged], skyMomentAt(NORFOLK, SUNSET))
    expect(pick.big?.cam.id).toBe('vdot-687')
    const plain: CamEntry = { ...base, facing: Math.round(lines[1]), facingIs: 'lens' }
    expect(skyCams(NORFOLK, [plain], skyMomentAt(NORFOLK, SUNSET)).big).toBeNull()
  })
  it('a beach cam keeps its old rule', () => {
    expect(roadCamSeesSun({ ...base, tags: ['surf', 'sky'], facing: 95 }, lines)).toBe(true)
  })
})

describe('long cam names are one line', () => {
  it('the Now strip cuts the name with an ellipsis, the whole name in the link\'s title', () => {
    const css = readFileSync('src/styles/sky.css', 'utf8')
    const b = /\n\.snow__small b \{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(b).toContain('white-space: nowrap')
    expect(b).toContain('text-overflow: ellipsis')
    expect(b).toContain('overflow: hidden')
    expect(b).not.toContain('overflow-wrap: anywhere')
    expect(readFileSync('src/components/SkyPage.tsx', 'utf8')).toMatch(/className="snow__small"[^>]*title=\{x\.cam\.name\}/)
  })
})
