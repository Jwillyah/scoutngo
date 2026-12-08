import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import {
  deviceTimeZone,
  forgetZoneTableForTest,
  formatClock,
  formatDayTime,
  formatShortClock,
  formatShortHour,
  loadZoneTable,
  onZoneTable,
  venueTimeZone,
  ZONE_NOT_KNOWN,
  zoneForScreen,
  zoneOffsetMs,
  zoneStandIn,
  zoneTableReady,
} from '../src/core/timezone.ts'
import { CALIBRATION_VENUE, resolveWindow } from '../src/lib/venue.ts'
import { nowWindow } from '../src/core/nowWindow.ts'
import { getMoonArc } from '../src/core/moonArc.ts'
import { moonTimesOnLocalDay } from '../src/core/moonTimes.ts'

/*
 * Batch SIMPLE-8, H7: tz-lookup loads after the home's first paint. Until it
 * arrives the venue's zone is NOT KNOWN: no window, no "now" at the venue, no
 * moonrise, and no clock printed in the stand-in zone, never the phone's
 * clock presented as the venue's. Once it is in, every answer is what it
 * was before (the phone's zone where a coordinate has none, as always).
 */
const VB = { lat: 36.84658, lon: -75.97666 }
const AT = new Date('2026-12-07T19:30:00Z')
/* A zone that is not this machine's, so a time in it is not the stand-in's. */
const OTHER = deviceTimeZone() === 'Asia/Tokyo' ? 'Europe/London' : 'Asia/Tokyo'

describe('before the zone table arrives', () => {
  beforeEach(() => forgetZoneTableForTest())
  afterAll(async () => {
    await loadZoneTable()
  })

  it('the venue zone is not known: a third answer, not null and not the phone\'s', () => {
    expect(zoneTableReady()).toBe(false)
    expect(venueTimeZone(VB.lat, VB.lon)).toBe(ZONE_NOT_KNOWN)
  })

  it('no window, no "now" at the venue, no moonrise or moonset', () => {
    expect(resolveWindow(CALIBRATION_VENUE)).toBeNull()
    expect(nowWindow(AT, VB.lat, VB.lon)).toBeNull()
    const arc = getMoonArc(AT, VB.lat, VB.lon)
    expect(arc.rise).toBeNull()
    expect(arc.set).toBeNull()
    expect(Number.isFinite(arc.azimuth)).toBe(true)
    expect(moonTimesOnLocalDay(AT, VB.lat, VB.lon)).toEqual({ rise: null, set: null, date: '', timeZone: '' })
  })

  it('every clock in the stand-in zone is a dash; a time in a named other zone still prints', () => {
    const standIn = zoneStandIn()
    /* Not the venue's name, so a screen memoised on the name draws again when the table lands; the phone's present offset. */
    expect(standIn).not.toBe('America/New_York')
    const east = -AT.getTimezoneOffset()
    if (east % 60 === 0) expect(zoneOffsetMs(new Date(), standIn)).toBe(-new Date().getTimezoneOffset() * 60_000)
    expect(zoneForScreen(VB.lat, VB.lon, 'UTC')).toBe(standIn)
    expect(formatClock(AT, standIn)).toBe('--:--')
    expect(formatShortClock(AT, standIn)).toBe('--:--')
    expect(formatShortHour(AT, standIn)).toBe('--')
    expect(formatDayTime(AT, standIn)).toBe('--')
    expect(formatClock(AT, OTHER)).toMatch(/^\d{1,2}:\d{2} [AP]M$/)
  })
})

describe('once the zone table is in', () => {
  it('tells its listeners, and answers exactly as before', async () => {
    forgetZoneTableForTest()
    let told = 0
    const off = onZoneTable(() => {
      told += 1
    })
    await loadZoneTable()
    off()
    expect(told).toBe(1)
    expect(venueTimeZone(VB.lat, VB.lon)).toBe('America/New_York')
    expect(venueTimeZone(999, 999)).toBeNull()
    expect(resolveWindow(CALIBRATION_VENUE)?.timeZone).toBe('America/New_York')
    expect(nowWindow(new Date('2026-11-13T14:40:30Z'), 36.84, -75.97)).toEqual({ date: '2026-11-13', startTime: '09:40', endTime: '10:40' })
    expect(getMoonArc(AT, VB.lat, VB.lon).rise).not.toBeNull()
  })

  it('the stand-in and the phone\'s zone (the fallback for a coordinate with none) print again', async () => {
    await loadZoneTable()
    expect(formatClock(AT, zoneStandIn())).toMatch(/^\d{1,2}:\d{2} [AP]M$/)
    expect(formatClock(AT, deviceTimeZone())).toMatch(/^\d{1,2}:\d{2} [AP]M$/)
    expect(zoneForScreen(999, 999, 'UTC')).toBe('UTC')
    expect(zoneForScreen(VB.lat, VB.lon, 'UTC')).toBe('America/New_York')
  })
})

describe('the table is not in the code the home waits for', () => {
  it('nothing in src/ imports tz-lookup statically; src/core/timezone.ts asks for it with import()', () => {
    const files: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name)
        if (statSync(p).isDirectory()) walk(p)
        else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) && !name.endsWith('.d.ts')) files.push(p)
      }
    }
    walk(new URL('../src', import.meta.url).pathname)
    const statics = files.filter((f) => /^\s*import\s[^;]*from\s+['"]tz-lookup['"]/m.test(readFileSync(f, 'utf8')))
    expect(statics).toEqual([])
    expect(readFileSync(new URL('../src/core/timezone.ts', import.meta.url), 'utf8')).toContain("import('tz-lookup')")
  })
})
