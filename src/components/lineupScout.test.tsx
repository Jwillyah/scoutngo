import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import type { AirspaceAtPoint } from '../core/airspaceCard.ts'
import { fineCoordinates } from '../core/locationGate.ts'
import { zonedTimeToUtc } from '../core/timezone.ts'
import type { PlanGround } from '../core/planGround.ts'
import { GROUND_RADIUS_M, GROUND_ZOOM, groundFromTile, mergeGround } from '../lib/planGroundData.ts'
import { boxAround, tilesInBox } from '../lib/tileRange.ts'
import { LineupSheet } from './LineupSheet.tsx'
import { SeeItFirstSheet } from './SeeItFirstSheet.tsx'

/*
 * PLAN A SHOOT v2, 5 and 6 (plan2-56): the two sheets Pick the shot's
 * Line-up and See it first buttons open, drawn. The VB pier on the gate's
 * recorded tiles; the clock Sun 20 Dec 2026.
 */
const TZ = 'America/New_York'
const SPOT = { name: 'VB Pier', lat: 36.8436, lon: -75.9713 }
const NOW = zonedTimeToUtc('2026-12-20', '09:00', TZ)!
/* The gate's recorded tiles, read as tests/planGroundFixture.ts reads them (node's fs, asked for when the test runs: the app's tsconfig has no node types). */
let readFileSync: (p: string, e?: string) => string | Uint8Array = () => ''
let GROUND: PlanGround
beforeAll(async () => {
  const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (p: string, e?: string) => string | Uint8Array }
  readFileSync = fs.readFileSync
  const ids = tilesInBox(boxAround(SPOT, GROUND_RADIUS_M), GROUND_ZOOM)
  GROUND = mergeGround(ids.map((id) => groundFromTile(new VectorTile(new PbfReader(new Uint8Array(readFileSync(`scripts/gate/tiles/openfreemap/${GROUND_ZOOM}/${id.x}/${id.y}.pbf`) as Uint8Array))), { z: GROUND_ZOOM, x: id.x, y: id.y })))
})
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1')

describe('Find a line-up', () => {
  let h = ''
  beforeAll(() => {
    h = renderToStaticMarkup(<LineupSheet spot={SPOT} facing={100} timeZone={TZ} now={NOW} onPick={() => {}} onClose={() => {}} ground={GROUND} />)
  })
  it('targets the pier end by default; Moon, Rise, Full only and within an hour of sunset on', () => {
    expect(h).toContain('Find a line-up')
    expect(h).toMatch(/aria-pressed="true" data-seg="pier">Pier end/)
    for (const s of ['moon', 'rise', 'full', 'near']) expect(h).toMatch(new RegExp(`aria-pressed="true" data-seg="${s}"`))
    expect(h).toContain('Within an hour of sunset')
  })
  it('lists the full moonrises behind the pier end with where to stand, Wed 23 Dec first', () => {
    const days = [...h.matchAll(/data-lineup-row="([^"]+)"/g)].map((m) => m[1])
    expect(days[0]).toBe('2026-12-23')
    expect(days).toContain('2027-03-21')
    expect(h).toContain('Wed 23 Dec 2026')
    expect(h).toContain('4:22p')
    expect(h).toContain('99.8% lit · 30 min before sunset · 55°')
    expect(h).toContain('Stand ≈ 260 ft south, on the beach, 580 ft from the pier end.')
    expect(h).toMatch(/data-lineup-row="2027-03-21"[\s\S]*?Stand at the pier base/)
  })
  it('with no map on the phone, says so and gives no stand', () => {
    const none = renderToStaticMarkup(<LineupSheet spot={SPOT} facing={100} timeZone={TZ} now={NOW} onPick={() => {}} onClose={() => {}} ground="unavailable" />)
    expect(none).toContain('data-lineup-status="no-map"')
    expect(none).not.toContain('Stand ≈')
  })
})

const AIR: AirspaceAtPoint = { classes: ['D'], gridCeilingFeet: 200, gridLine: null, specialUse: [], parks: [], refuges: [], droneFeet: 400 }

describe('See it first', () => {
  const h = renderToStaticMarkup(<SeeItFirstSheet spot={SPOT} aim={55} onClose={() => {}} air={AIR} />)
  it('Look around, live cams facing the shot first, traffic cams, good to know with the airspace in the app', () => {
    expect(h).toContain('Look around, facing NE')
    expect(h).toContain('data-scout-link="street-view"')
    expect(h).toContain('data-scout-link="look-around"')
    expect(h).toContain('Live cams, facing the shot first')
    expect(h).toContain('Traffic cams near here')
    expect(h).toContain('data-scout-link="hours"')
    expect(h).toContain('data-scout-link="photos-commons"')
    expect(h).toContain('Controlled · LAANC up to 200 ft here. That is not permission to fly.')
    expect(h).toContain('data-scout-air="ok"')
  })
  it('every link opens on the owner’s site, in a new tab, no referrer, and no link carries more than 2 decimals', () => {
    const hrefs = [...h.matchAll(/href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, '&'))
    expect(hrefs.length).toBeGreaterThan(5)
    for (const u of hrefs) expect(fineCoordinates(u), u).toEqual([])
    const anchors = [...h.matchAll(/<a [^>]*>/g)].map((m) => m[0])
    for (const a of anchors) {
      expect(a).toContain('target="_blank"')
      expect(a).toContain('rel="noopener noreferrer"')
    }
    const paid = [...h.matchAll(/data-access="paid"[^>]*>[\s\S]*?<\/a>/g)].map((m) => m[0])
    for (const p of paid) expect(p).toContain('Paid')
  })
  it('embeds nothing and fetches nothing: anchors only', () => {
    for (const file of ['src/components/SeeItFirstSheet.tsx', 'src/core/seeItFirst.ts']) {
      const code = strip(readFileSync(file, 'utf8') as string)
      for (const tag of ['<iframe', '<img', '<video', '<embed', '<object', 'fetch(', 'XMLHttpRequest', 'new Image', 'canvas']) expect(code, `${file}: ${tag}`).not.toContain(tag)
    }
    expect(h).not.toMatch(/<(iframe|img|video|embed|object)\b/)
  })
})

describe('Pick the shot opens them in place of the placeholder', () => {
  it('Line-up opens the line-up sheet, See it first the scout sheet; "Coming in this batch" is gone', () => {
    const src = readFileSync('src/components/PickShotPage.tsx', 'utf8') as string
    expect(src).toContain("sheet === 'lineup' ? (\n        <LineupSheet")
    expect(src).toContain("sheet === 'scout' ? <SeeItFirstSheet")
    expect(src).not.toContain('Coming in this batch')
    expect(src).not.toContain('data-coming')
  })
})
