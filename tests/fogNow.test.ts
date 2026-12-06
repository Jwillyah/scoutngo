import { describe, expect, it } from 'vitest'
import { fogAt, fogLine, fogSay, fogWords, stationFog, type FogModelHour, type FogSpot, type FogStation } from '../src/core/fogRisk.ts'
import { fogStripLine } from '../src/core/alertStrip.ts'
import { fogMoment } from '../src/core/homeTiles.ts'

/*
 * ADDENDUM 6, G8: "FOG NOW" NEEDS AN EYE ON IT.
 *
 * 6 Dec 2026, 9:17 AM at Virginia Beach the home said "FOG NOW · Fog on the
 * beach". TWC said Sunny; Jwilly saw little to no fog. The feeds of that
 * morning, captured at 9:38 (Open-Meteo's hours for 36.85,-75.98; the
 * METARs within 15 mi; the water at Money Point 56.5 °F) and replayed: the
 * model's own visibility for 9 AM (800 m) was counted as "seen" and the sea
 * fog rule named it "on the beach", while every station read 9-10 mi under
 * a few clouds and the air warmed over 2 °F in the hour.
 *
 * The rule now (src/core/fogRisk.ts fogSay): "Fog now" only with a
 * visibility of 2 mi or under measured within 15 mi in the last hour, and
 * never under full sun with the air warming over 2 °F an hour. The model
 * alone says "Fog possible", with its window.
 */

const TZ = 'America/New_York'
const AT = new Date('2026-12-06T14:17:00Z')
/* at, temp °C, dew °C, wind m/s, from °, visibility m, low %, mid %, rain mm: Open-Meteo, 6 Dec 2026 (captured 9:38 AM EST). */
const ROWS: [string, number, number, number, number, number, number, number, number][] = [
  ['2026-12-06T11:00:00Z', 13.3, 9.9, 3.1, 83, 16500.0, 4, 0, 0.0],
  ['2026-12-06T12:00:00Z', 12.8, 10.0, 2.44, 68, 15000.0, 6, 1, 0.0],
  ['2026-12-06T13:00:00Z', 13.4, 11.8, 2.9, 57, 13800.0, 3, 2, 0.0],
  ['2026-12-06T14:00:00Z', 15.0, 14.7, 3.8, 77, 800.0, 100, 0, 0.0],
  ['2026-12-06T15:00:00Z', 14.9, 14.9, 3.4, 79, 100.0, 100, 1, 0.0],
  ['2026-12-06T16:00:00Z', 16.0, 14.3, 3.06, 115, 14900.0, 63, 100, 0.0],
  ['2026-12-06T17:00:00Z', 16.7, 14.3, 2.67, 116, 16800.0, 13, 100, 0.0],
  ['2026-12-06T18:00:00Z', 16.6, 14.8, 2.09, 87, 15400.0, 9, 77, 0.0],
  ['2026-12-06T19:00:00Z', 15.8, 14.3, 2.21, 85, 14500.0, 2, 8, 0.0],
  ['2026-12-06T20:00:00Z', 15.8, 14.1, 1.7, 107, 14300.0, 2, 10, 0.0],
]
const HOURS: FogModelHour[] = ROWS.map(([at, tempC, dewC, windMps, windFromDeg, visibilityM, lowCloudPct, midCloudPct, precipMm]) => ({ at: new Date(at), tempC, dewC, windMps, windFromDeg, visibilityM, lowCloudPct, midCloudPct, precipMm }))
/* The METARs that morning (aviationweather.gov), km from the spot approximately. */
const METARS: [string, number][] = [
  ['KNTU 061356Z 07009KT 10SM FEW055 SCT250 16/13 A3013 RMK AO2 SLP204 T01560133', 9],
  ['KNTU 061256Z 05006KT 10SM FEW200 SCT250 14/13 A3012 RMK AO2 SLP202 T01440128', 9],
  ['KORF 061351Z 07008KT 10SM CLR 15/13 A3013 RMK AO2 SLP201 T01500128', 14],
  ['KNGU 061359Z 07009KT 9SM FEW045 SCT200 SCT300 14/12 A3015 RMK AO2 SLP209 T01440122', 22],
]
const st = (raw: string, km: number, at: Date = AT): FogStation => {
  const s = stationFog(raw, { id: raw.slice(0, 4), km, onWater: false }, at)
  if (s === null) throw new Error('no time in ' + raw)
  return s
}
const STATIONS = METARS.map(([raw, km]) => st(raw, km))
/* The water at Money Point, 56.5 °F; the beach faces east. */
const SPOT: FogSpot = { lat: 36.85, lon: -75.98, facingDeg: 100, waterC: 13.6, hours: HOURS, stations: STATIONS }

describe('6 Dec 2026, 9:17 AM, Virginia Beach: model fog, nothing seen, sunny and warming', () => {
  it('the rules still see fog possible (the model\'s 800 m, the sea fog rule) but never say "Fog now"', () => {
    const f = fogAt(SPOT, AT)
    expect(f.level).toBe('high')
    expect(f.kind).toBe('sea')
    expect(f.observed).toBe(false)
    expect(f.burning).toBe(true)
    expect(fogSay(f)).toBe('possible')
    expect(fogWords(f)).toBe('Fog possible')
    const line = fogLine(SPOT, AT, TZ)
    expect(line.line).toMatch(/^Fog possible until \d+ (AM|PM)$/)
    expect(line.line).not.toMatch(/now|beach/i)
  })
  it('through the whole morning, with or without the stations, at any water: never "Fog now" or "Fog on the beach"', () => {
    for (let m = 0; m <= 60; m += 5) {
      const t = new Date(Date.parse('2026-12-06T14:00:00Z') + m * 60_000)
      for (const stations of [STATIONS.filter((s) => s.at.getTime() <= t.getTime()), []]) {
        for (const waterC of [13.6, 14, null]) {
          const got = fogLine({ ...SPOT, stations, waterC }, t, TZ)
          expect(got.line, `${t.toISOString()} ${stations.length} stations, water ${waterC}`).not.toMatch(/^Fog (now|on the beach)$/)
        }
      }
    }
  })
  it('the home: no FOG NOW card, and the strip says the fog is possible', () => {
    const f = fogLine(SPOT, AT, TZ)
    expect(fogMoment({ line: f.line, now: { say: fogSay(f.now) }, windows: f.windows }, AT)?.eyebrow ?? null).not.toBe('Fog now')
    expect(fogStripLine(f, AT)).toMatch(/^Fog possible/)
  })
  it('the model alone (no station at all) is possible too', () => {
    expect(fogSay(fogAt({ ...SPOT, stations: [] }, AT))).toBe('possible')
  })
})

describe('"Fog now" needs a visibility of 2 mi or under, within 15 mi, in the last hour', () => {
  /* A grey dawn: the sun low, an overcast at 200 ft; KNTU in fog. */
  const T = new Date('2026-12-06T12:30:00Z')
  const fg = (min: number, km = 9, body = '1/2SM FG OVC002 14/14') => {
    const at = new Date(T.getTime() - min * 60_000)
    const ddhhmm = `${String(at.getUTCDate()).padStart(2, '0')}${String(at.getUTCHours()).padStart(2, '0')}${String(at.getUTCMinutes()).padStart(2, '0')}Z`
    return st(`KNTU ${ddhhmm} 07004KT ${body} A3012 RMK AO2`, km, T)
  }
  const at = (stations: FogStation[], o: Partial<FogSpot> = {}) => fogAt({ ...SPOT, stations, ...o }, T)
  it('seen 30 minutes ago at 9 km: "Fog on the beach" at the beach, "Fog now" inland', () => {
    expect(fogSay(at([fg(30)]))).toBe('now')
    expect(fogWords(at([fg(30)]))).toBe('Fog on the beach')
    expect(fogWords(at([fg(30)], { facingDeg: null, waterC: null }))).toBe('Fog now')
  })
  it('seen 70 minutes ago, or 30 km off: possible, not now', () => {
    expect(fogSay(at([fg(70)]))).not.toBe('now')
    expect(fogSay(at([fg(30, 30)]))).not.toBe('now')
  })
  it('a low visibility in rain alone is not fog seen', () => {
    expect(at([fg(20, 9, '1SM -RA OVC008 12/11')]).observed).toBe(false)
  })
  it('shallow fog reported with 8 mi is not 2 mi or under: possible', () => {
    expect(fogSay(at([fg(20, 9, '8SM MIFG SCT200 12/12')]))).toBe('possible')
  })
})

describe('under full sun with the air warming over 2 °F an hour, never "Fog now"', () => {
  const T = new Date('2026-12-06T15:30:00Z')
  const report = (hhmm: string, body: string) => st(`KNTU 06${hhmm}Z 07005KT ${body} A3012 RMK AO2`, 9, T)
  it('seen, but the sky is clear and KNTU warmed 4 °F in the hour: possible', () => {
    const f = fogAt({ ...SPOT, stations: [report('1456', '1 1/2SM BR FEW005 15/14'), report('1356', '3SM BR SKC 13/13')] }, T)
    expect(f.observed).toBe(true)
    expect(f.burning).toBe(true)
    expect(fogSay(f)).toBe('possible')
  })
  it('seen, clear, but the air steady: "Fog now"', () => {
    const steady = HOURS.map((h) => ({ ...h, tempC: 14 }))
    const f = fogAt({ ...SPOT, hours: steady, stations: [report('1456', '1 1/2SM BR FEW005 14/14'), report('1356', '1SM BR FEW005 14/14')] }, T)
    expect(f.burning).toBe(false)
    expect(fogSay(f)).toBe('now')
  })
  it('seen under an overcast, warming: still "Fog now" (no sun on it)', () => {
    const f = fogAt({ ...SPOT, stations: [report('1456', '1/2SM FG OVC003 15/15'), report('1356', '1/2SM FG OVC003 13/13')] }, T)
    expect(f.burning).toBe(false)
    expect(fogSay(f)).toBe('now')
  })
})
