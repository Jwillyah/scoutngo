import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { satRead } from '../src/core/goesNowcast.ts'
import { parseMetarSky } from '../src/core/metar.ts'
import type { LevelWind } from '../src/core/deckMotion.ts'
import { dramaNow, loadStationPlaces } from '../src/lib/dramaNow.ts'

/*
 * Batch SIMPLE-7, H7: the ASOS list is off the home's boot code, so
 * dramaNow reads the stations' places only once loadStationPlaces has
 * answered. Before that, with reports in hand, it says nothing (never a read
 * without where the stations are); after, the 6 Dec 4:37 PM case fires as in
 * tests/dramaticSky1206.test.ts.
 */
const six = JSON.parse(readFileSync('fixtures/truth/2026-12-06-norfolk-sunset.json', 'utf8'))
const NORFOLK = { lat: 36.85, lon: -76.29 }
const now = new Date('2026-12-06T16:37:00-05:00')
const sun = new Date('2026-12-06T16:48:00-05:00')
const by = new Map<string, { sky: NonNullable<ReturnType<typeof parseMetarSky>>; at: string }>()
for (const r of six.inputs.nearby.metars as { at: string; metar: string }[]) {
  const sky = parseMetarSky(r.metar)
  if (sky === null || Date.parse(r.at) > now.getTime()) continue
  const had = by.get(sky.station)
  if (had === undefined || Date.parse(r.at) > Date.parse(had.at)) by.set(sky.station, { sky, at: r.at })
}
const winds = (six.inputs.nearby.windsAloft as { at: string; winds: LevelWind[] }[]).map((h) => ({ at: Date.parse(h.at), winds: h.winds }))
const read = satRead(Array.from({ length: 41 }, (_, i) => ({ km: i * 10, c: i * 10 <= 60 ? -25 : six.inputs.airC })), new Date(now.getTime() - 10 * 60_000), six.inputs.airC)

describe('dramaNow with the station list off the boot code', () => {
  it('says nothing before the list is loaded, and fires once it is', async () => {
    const ask = () => dramaNow(NORFOLK, now, [...by.values()], { read, event: sun }, winds)
    expect(by.size).toBeGreaterThan(0)
    expect(ask()).toBeNull()
    await loadStationPlaces()
    expect(ask()).not.toBeNull()
  })
})
