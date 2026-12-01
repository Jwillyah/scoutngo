import { describe, expect, it } from 'vitest'
import { fillHours, HRRR_FILL } from '../src/core/windFill.ts'
import { blockUrl, fieldAt, parseBlock, POINT_STEP } from '../src/lib/useWindViewport.ts'
import { blocksFor } from '../src/core/windViewport.ts'
// @ts-expect-error a .mjs script without types
import { fakeAnswer, HRRR_RUN_HOURS, requestShape } from '../scripts/openMeteoFake.mjs'

/*
 * Batch SIMPLE-4, Section 2.1: the wind layer drew nothing on the phone. Open-Meteo's
 * HRRR has no 120 m level and nothing past its run; asked alone, every grid point said
 * null and the field was empty. scripts/smoke-wind-live.mjs checks the live feed.
 */
const PIER = { lat: 36.84, lon: -75.97 }
const block = blocksFor({ south: PIER.lat, west: PIER.lon, north: PIER.lat, east: PIER.lon }, POINT_STEP)[0]
const NOW = new Date('2026-10-30T15:00:00Z')

describe('fillHours', () => {
  it('reads each hour from the first source with both speed and direction, and counts the rest', () => {
    const hrrr = { speed: [5, null, 7, null], from: [90, null, null, null], gust: [8, null, 9, null] }
    const blend = { speed: [4, 3, 6, null], from: [80, 70, 60, null], gust: [6, 5, null, null] }
    const out = fillHours([hrrr, blend], 4)
    expect(out.speed).toEqual([5, 3, 6, null])
    expect(out.from).toEqual([90, 70, 60, null])
    expect(out.gust).toEqual([8, 5, null, null])
    expect(out.filled).toBe(2)
  })
  it('one source: what it says, nothing filled', () => {
    const out = fillHours([{ speed: [2, null], from: [10, null], gust: [3, null] }], 2)
    expect(out).toEqual({ speed: [2, null], from: [10, null], gust: [3, null], filled: 0 })
  })
})

describe('the wind layer under HRRR', () => {
  it('asks HRRR with the blend behind it, at the same weight', () => {
    const u = new URL(blockUrl(block.points, 'hrrr', 6, '120m'))
    expect(u.searchParams.get('models')).toBe(HRRR_FILL.join(','))
    expect(requestShape(u.href).weight).toBe(requestShape(blockUrl(block.points, 'blend', 6, '120m')).weight)
    expect(new URL(blockUrl(block.points, 'ecmwf', 6, '10m')).searchParams.get('models')).toBe('ecmwf_ifs025')
    expect(new URL(blockUrl(block.points, 'blend', 6, '10m')).searchParams.has('models')).toBe(false)
  })

  it('the gate stand-in answers HRRR as Open-Meteo does: nothing at 120 m, nothing past its run', () => {
    const at120 = fakeAnswer(blockUrl([PIER], 'hrrr', 3, '120m'), NOW) as { hourly: Record<string, unknown[]> }
    expect(at120.hourly.wind_speed_120m_gfs_hrrr.every((v) => v === null)).toBe(true)
    expect(at120.hourly.wind_speed_120m_best_match.every((v) => typeof v === 'number')).toBe(true)
    const at10 = fakeAnswer(blockUrl([PIER], 'hrrr', 3, '10m'), NOW) as { hourly: Record<string, unknown[]> }
    expect(at10.hourly.wind_speed_10m_gfs_hrrr[HRRR_RUN_HOURS - 1]).not.toBeNull()
    expect(at10.hourly.wind_speed_10m_gfs_hrrr[HRRR_RUN_HOURS]).toBeNull()
  })

  it('HRRR at 400 ft paints the whole block (it painted nothing before)', () => {
    const url = blockUrl(block.points, 'hrrr', 3, '120m')
    const series = parseBlock(fakeAnswer(url, NOW), block.points, '120m')
    const f = fieldAt(series, POINT_STEP, NOW)
    expect(f?.cells.filter((c) => c !== null).length).toBe(25)
    expect(series.every((p) => p.filled === p.times.length)).toBe(true)
    /* The request before: HRRR alone, as Open-Meteo answers it. */
    const alone = parseBlock(fakeAnswer(url.replace(/models=[^&]+/, 'models=gfs_hrrr'), NOW), block.points, '120m')
    expect(fieldAt(alone, POINT_STEP, NOW)).toBeNull()
  })

  it('HRRR at the surface past its run paints from the blend; inside it, HRRR itself', () => {
    const url = blockUrl(block.points, 'hrrr', 3, '10m')
    const series = parseBlock(fakeAnswer(url, NOW), block.points, '10m')
    const day0 = Date.parse('2026-10-30T00:00:00Z')
    const past = new Date(day0 + 60 * 3_600_000)
    expect(fieldAt(series, POINT_STEP, past)?.cells.filter((c) => c !== null).length).toBe(25)
    expect(series[0].filled).toBe(series[0].times.length - HRRR_RUN_HOURS)
  })
})
