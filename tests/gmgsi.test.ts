/*
 * SIMPLE-8d-2c, 5.3: THE CLOUDS AT WORLD ZOOM. GOES-East covers the Americas,
 * so zoomed out the Clouds layer ended in a dark edge. Zoom 0-3 draws NOAA's
 * global mosaic (GMGSI, hourly) through this app's NOAA function, tiles only;
 * zoom 4 and in, GOES-East at 10 minutes. The tag names the source and the
 * frame really drawn.
 */
import { describe, expect, it } from 'vitest'
import { gmgsiTimes, tileBox3857, upstreamFor, GMGSI_LAYER } from '../api/noaa.ts'
import { CLOUD_SOURCE_WORD, cloudSource, gmgsiFrame, gmgsiStamp, GMGSI_BELOW_ZOOM } from '../src/core/gmgsi.ts'
import { gmgsiAskOf, gmgsiTemplate } from '../src/lib/gmgsiLayer.ts'
import { sourceTag } from '../src/core/weatherMapV3.ts'

describe('which picture at which zoom', () => {
  it('GMGSI under zoom 4, GOES-East from it', () => {
    expect(GMGSI_BELOW_ZOOM).toBe(4)
    expect([0, 1.5, 3, 3.99].map(cloudSource)).toEqual(['gmgsi', 'gmgsi', 'gmgsi', 'gmgsi'])
    expect([4, 6, 12].map(cloudSource)).toEqual(['goes', 'goes', 'goes'])
  })
})

describe('the hour drawn', () => {
  const hours = ['2026-12-22T14:00:00.000Z', '2026-12-22T15:00:00Z', '2026-12-22T16:00:00Z']
  it('the newest published hour at or before the time on show, never a later one', () => {
    expect(gmgsiFrame(new Date('2026-12-22T17:34:00Z'), hours)?.toISOString()).toBe('2026-12-22T16:00:00.000Z')
    expect(gmgsiFrame(new Date('2026-12-22T15:59:00Z'), hours)?.toISOString()).toBe('2026-12-22T15:00:00.000Z')
    expect(gmgsiFrame(new Date('2026-12-22T15:00:00Z'), hours)?.toISOString()).toBe('2026-12-22T15:00:00.000Z')
  })
  it('none published (or the list not in yet): nothing, not a guess', () => {
    expect(gmgsiFrame(new Date('2026-12-22T13:00:00Z'), hours)).toBeNull()
    expect(gmgsiFrame(new Date('2026-12-22T17:00:00Z'), [])).toBeNull()
  })
  it('the tag names the source and the frame', () => {
    const at = new Date('2026-12-22T16:00:00Z')
    expect(sourceTag({ layer: 'clouds', range: 'live', satellite: true, satelliteAt: at, satelliteWord: CLOUD_SOURCE_WORD.gmgsi, timeZone: 'America/New_York' }).text).toBe('GLOBAL SATELLITE · INFRARED · 11:00a')
    expect(sourceTag({ layer: 'clouds', range: 'live', satellite: true, satelliteAt: new Date('2026-12-22T17:20:00Z'), satelliteWord: CLOUD_SOURCE_WORD.goes, timeZone: 'America/New_York' }).text).toBe('GOES-EAST · 12:20p')
  })
})

describe('the tile asked: a map tile at zoom 0 to 3, through the function', () => {
  it('a template tile is the function question, round trip', () => {
    const t = gmgsiTemplate(new Date('2026-12-22T16:00:00Z'))
    expect(t).toBe('gmgsi://2026-12-22T16:00:00Z/{z}/{x}/{y}')
    const q = gmgsiAskOf(t.replace('{z}', '2').replace('{x}', '1').replace('{y}', '3'))
    expect(q).toEqual({ ask: 'gmgsi', time: '2026-12-22T16:00:00Z', z: 2, x: 1, y: 3 })
    expect(gmgsiStamp(new Date('2026-12-22T16:37:12Z'))).toBe('2026-12-22T16:00:00Z')
  })
  it('the function asks nowCOAST for that tile, in web mercator', () => {
    const c = upstreamFor({ ask: 'gmgsi', z: 1, x: 0, y: 0, time: '2026-12-22T16:00:00Z' })
    expect(c.ok).toBe(true)
    if (!c.ok) return
    const u = new URL(c.upstream)
    expect(u.host).toBe('nowcoast.noaa.gov')
    expect(u.pathname).toBe('/geoserver/satellite/wms')
    expect(u.searchParams.get('layers')).toBe(GMGSI_LAYER)
    expect(u.searchParams.get('crs')).toBe('EPSG:3857')
    expect(u.searchParams.get('bbox')).toBe('-20037508.34,0.00,0.00,20037508.34')
    expect(u.searchParams.get('time')).toBe('2026-12-22T16:00:00Z')
  })
  it('refuses zoom 4 and finer, a tile off the grid, and anything but an hour', () => {
    expect(upstreamFor({ ask: 'gmgsi', z: 4, x: 4, y: 6, time: '2026-12-22T16:00:00Z' }).ok).toBe(false)
    expect(upstreamFor({ ask: 'gmgsi', z: 2, x: 4, y: 0, time: '2026-12-22T16:00:00Z' }).ok).toBe(false)
    expect(upstreamFor({ ask: 'gmgsi', z: 2, x: 1.5, y: 0, time: '2026-12-22T16:00:00Z' }).ok).toBe(false)
    expect(upstreamFor({ ask: 'gmgsi', z: 2, x: 1, y: 0, time: '2026-12-22T16:10:00Z' }).ok).toBe(false)
    expect(upstreamFor({ ask: 'gmgsi', z: 2, x: 1, y: 0, time: '2026-12-22T16:00:00Z', at: '36.85,-75.99' }).ok).toBe(true)
  })
  it('a tile box covers the world at zoom 0', () => {
    expect(tileBox3857(0, 0, 0)).toBe('-20037508.34,-20037508.34,20037508.34,20037508.34')
  })
  it('the published hours come from the longwave layer only', () => {
    const xml = '<Layer><Name>global_visible_imagery_mosaic</Name><Dimension name="time">2026-12-22T09:00:00.000Z</Dimension></Layer><Layer><Name>global_longwave_imagery_mosaic</Name><Dimension name="time" default="x">2026-12-22T15:00:00.000Z,2026-12-22T16:00:00.000Z</Dimension></Layer>'
    expect(gmgsiTimes(xml)).toEqual(['2026-12-22T15:00:00Z', '2026-12-22T16:00:00Z'])
    expect(gmgsiTimes('<nothing/>')).toEqual([])
  })
})
