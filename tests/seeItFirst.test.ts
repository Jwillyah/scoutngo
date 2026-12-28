import { describe, expect, it } from 'vitest'
import { fineCoordinates } from '../src/core/locationGate.ts'
import { goodToKnowLinks, liveCams, lookAroundLinks, roundedSpot, shotAim, trafficCams, TRAFFIC_KM, type CamLike } from '../src/core/seeItFirst.ts'
import { distanceMeters } from '../src/core/geo.ts'
import { dayEvents } from '../src/core/shotMoments.ts'
import { COAST_CAMS } from '../src/data/coastCams.ts'
import { VDOT_CAMS } from '../src/data/vdotCams.ts'

/*
 * PLAN A SHOOT v2, 6 (plan2-56): SEE IT FIRST. Every link carries the spot
 * rounded to 2 decimals and nothing finer; cams facing the shot first, free
 * before paid; traffic cams near, link-out only.
 */
const TZ = 'America/New_York'
const PIER_END = { lat: 36.8437357, lon: -75.9697695 }
const SPOTS = [PIER_END, { lat: 36.8436, lon: -75.9713 }, { lat: 38.3648, lon: -75.6069 }, { lat: -0.0012, lon: 0.0049 }, { lat: 35.2268, lon: -75.633 }]

describe('the rounded spot', () => {
  it('two decimals, rounded, never truncated, never a minus zero', () => {
    expect(roundedSpot(PIER_END)).toEqual({ lat: '36.84', lon: '-75.97' })
    expect(roundedSpot({ lat: 36.8451, lon: -75.9749 })).toEqual({ lat: '36.85', lon: '-75.97' })
    expect(roundedSpot({ lat: 38.3648, lon: -75.6069 })).toEqual({ lat: '38.36', lon: '-75.61' })
    expect(roundedSpot({ lat: -0.0012, lon: 0.0049 })).toEqual({ lat: '0.00', lon: '0.00' })
  })
})

describe('no link carries more than 2 decimals', () => {
  it('Street View, Look Around, hours, photos, every cam link: at every spot and aim', () => {
    let read = 0
    for (const s of SPOTS) {
      for (const aim of [null, 55.4321, 241]) {
        const urls = [...lookAroundLinks(s, aim), ...goodToKnowLinks(s)].map((l) => l.url)
        urls.push(...liveCams(s, aim, COAST_CAMS).map((r) => r.cam.url), ...trafficCams(s, VDOT_CAMS).map((r) => r.cam.url))
        for (const u of urls) {
          read += 1
          expect(fineCoordinates(u), u).toEqual([])
          expect(u.startsWith('https://'), u).toBe(true)
          expect(u).not.toContain(String(s.lat))
        }
      }
    }
    expect(read).toBeGreaterThan(60)
    /* The check can fail: the spot itself in a URL is caught. */
    expect(fineCoordinates(`https://x.test/?ll=${PIER_END.lat},${PIER_END.lon}`).length).toBe(2)
  })
  it('Street View faces the shot; each link is on its owner’s site', () => {
    const [sv, la] = lookAroundLinks(PIER_END, 55.4)
    expect(sv.url).toBe('https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=36.84,-75.97&heading=55')
    expect(new URL(la.url).hostname).toBe('maps.apple.com')
    expect(goodToKnowLinks(PIER_END).map((l) => new URL(l.url).hostname)).toEqual(['www.google.com', 'commons.wikimedia.org', 'www.flickr.com'])
  })
})

describe('live cams: facing the shot first, free before paid', () => {
  const cam = (id: string, km: number, facing: number | null, access: 'free' | 'paid'): CamLike => ({ id, name: id, operator: 'Op', at: { lat: 36.84 + km / 111, lon: -75.97 }, facing, url: `https://cams.test/${id}`, access })
  it('orders by facing the shot, then free, then near', () => {
    const cams = [cam('near-west', 1, 270, 'free'), cam('far-east-paid', 5, 90, 'paid'), cam('far-east-free', 8, 80, 'free'), cam('mid-east-free', 3, 100, 'free'), cam('too-far', 40, 90, 'free')]
    const rows = liveCams({ lat: 36.84, lon: -75.97 }, 60, cams)
    expect(rows.map((r) => r.cam.id)).toEqual(['mid-east-free', 'far-east-free', 'far-east-paid', 'near-west'])
    expect(rows.map((r) => r.facesShot)).toEqual([true, true, true, false])
  })
  it('at the VB pier, the moonrise on 23 Dec: the cams that face it lead, the paid ones marked', () => {
    const at = { lat: 36.8436, lon: -75.9713 }
    const rise = dayEvents('2026-12-23', at.lat, at.lon, TZ).moonrise!
    const aim = shotAim({ kind: 'full-moonrise', at: rise.getTime(), timeZone: TZ }, at)!
    expect(aim).toBe(55)
    const rows = liveCams(at, aim, COAST_CAMS)
    expect(rows.length).toBeGreaterThan(0)
    const firstOff = rows.findIndex((r) => !r.facesShot)
    if (firstOff >= 0) expect(rows.slice(firstOff).every((r) => !r.facesShot)).toBe(true)
    for (const r of rows) expect(['free', 'paid']).toContain(r.cam.access)
  })
  it('traffic cams: within 5 km, nearest first, never offered as facing', () => {
    const at = { lat: 36.8436, lon: -75.9713 }
    const rows = trafficCams(at, VDOT_CAMS)
    for (const r of rows) {
      expect(distanceMeters(at, r.cam.at)).toBeLessThanOrEqual(TRAFFIC_KM * 1000)
      expect(r.facesShot).toBe(false)
    }
    expect(rows.map((r) => r.km)).toEqual([...rows.map((r) => r.km)].sort((a, b) => a - b))
  })
  it('the shot’s bearing: the moon for a moon moment, the sun otherwise, none without a moment', () => {
    const at = { lat: 36.8436, lon: -75.9713 }
    const set = dayEvents('2026-12-23', at.lat, at.lon, TZ).sunset!
    expect(shotAim({ kind: 'sunset', at: set.getTime(), timeZone: TZ }, at)).toBe(241)
    expect(shotAim(null, at)).toBeNull()
  })
})
