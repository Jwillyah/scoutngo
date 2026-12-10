import { describe, expect, it } from 'vitest'
import { HOUR_MS, KT_PER_MPS, type WindHour } from '../src/core/layerTimeline.ts'
import { ARROW_STEP_H, beachWords, dirPair, GRID_LIMIT_KT, heightGrid, hourRows, nextWind, nextWords, nowWord, stationSaid, waterFace, waterWords, windLine } from '../src/core/windPage.ts'

/*
 * SIMPLE-8, 4.12: the one Wind page's arithmetic (src/core/windPage.ts). The
 * mockup's morning (docs/mockups/wind_A.png, wind_A2.png): Virginia Beach,
 * 8:32 AM, calm now (2 kt), building to 8 kt from the NW by noon, back to calm
 * by 6p; the beach faces east (offshore = a wind from the west).
 */
const NY = 'America/New_York'
const NOW = new Date('2026-12-09T13:32:00Z') // 8:32 AM EST
const FROM = new Date(Math.floor(NOW.getTime() / HOUR_MS) * HOUR_MS) // 8 AM
const span = { from: FROM, hours: 24 }
const k = (kt: number) => kt / KT_PER_MPS
/* 8a … 7a: knots and where from, the gusts 3 kt over. */
const KTS = [2, 4, 6, 7, 8, 8, 7, 6, 5, 4, 2, 2, 2, 2, 3, 4, 6, 8, 10, 11, 10, 8, 6, 5]
const FROMS = [270, 270, 290, 300, 315, 315, 300, 290, 270, 270, 270, 200, 200, 200, 200, 180, 180, 190, 200, 200, 200, 200, 200, 200]
const HOURS: WindHour[] = KTS.map((v, i) => ({ mps: k(v), gustMps: k(v + 3), fromDeg: FROMS[i] }))
const NOWW: WindHour = { mps: k(2), gustMps: k(2), fromDeg: null }
const say = (mps: number) => `${Math.round(mps * KT_PER_MPS)} kt`
const EAST = 90

describe('the big word', () => {
  it('"Calm" under 5 kt, the speed from 5 kt, a dash when not said', () => {
    expect(nowWord(k(2), say)).toBe('Calm')
    expect(nowWord(k(4.9), say)).toBe('Calm')
    expect(nowWord(k(5), say)).toBe('5 kt')
    expect(nowWord(k(8), say)).toBe('8 kt')
    expect(nowWord(null, say)).toBe('—')
  })
})

describe('what is next, in one line', () => {
  it('the mockup: calm now, "Building to 8 kt from the NW by noon"', () => {
    const n = nextWind(k(2), HOURS, span, NOW)
    expect(n?.kind).toBe('building')
    expect(nextWords(n, say, NY)).toBe('Building to 8 kt from the NW by noon')
  })
  it('easing to calm says calm, never "0 kt"; all calm says so; steady keeps the speed', () => {
    const easing = KTS.map((_, i) => ({ mps: k(i < 1 ? 9 : 1), gustMps: null, fromDeg: 0 }))
    expect(nextWords(nextWind(k(9), easing, span, NOW), say, NY)).toBe('Easing to calm by 9a')
    const calm = KTS.map(() => ({ mps: k(2), gustMps: null, fromDeg: 0 }))
    expect(nextWords(nextWind(k(1), calm, span, NOW), say, NY)).toBe('Calm the next 12 h')
    const steady = KTS.map(() => ({ mps: k(12), gustMps: null, fromDeg: 0 }))
    expect(nextWords(nextWind(k(12), steady, span, NOW), say, NY)).toBe('Steady around 12 kt the next 12 h')
  })
  it('nothing said: no line', () => {
    expect(nextWind(null, HOURS, span, NOW)).toBeNull()
    expect(nextWind(k(3), KTS.map(() => ({ mps: null, gustMps: null, fromDeg: null })), span, NOW)).toBeNull()
  })
})

describe('directions point where the wind goes', () => {
  it('"NW → SE": from, then to; calm has none', () => {
    expect(dirPair(k(8), 315)).toBe('NW → SE')
    expect(dirPair(k(6), 270)).toBe('W → E')
    expect(dirPair(k(3), 315)).toBeNull()
    expect(dirPair(k(8), null)).toBeNull()
  })
  it('the chart\'s arrows, one every 3 h from now: TO = FROM + 180, and none (a dot) in a calm hour', () => {
    const p = windLine(HOURS, span, NOW, k(2), (m) => m * KT_PER_MPS, () => true)
    expect(p.arrows.length).toBe(24 / ARROW_STEP_H)
    expect(p.arrows[0].toDeg).toBeNull() // 8a, 2 kt: calm
    expect(p.arrows[1].toDeg).toBe(120) // 11a, 7 kt from 300
    expect(p.arrows[2].toDeg).toBe(120) // 2p, 7 kt from 300
    for (const [i, a] of p.arrows.entries()) {
      const h = HOURS[i * ARROW_STEP_H]
      if (a.toDeg !== null) expect(a.toDeg).toBe(((h.fromDeg as number) + 180) % 360)
    }
  })
  it('the scale clears the highest gust; nights are runs; now is the dot at the wind now', () => {
    const dark = (t: Date) => t.getUTCHours() >= 22 || t.getUTCHours() < 12
    const p = windLine(HOURS, span, NOW, k(2), (m) => m * KT_PER_MPS, (t) => !dark(t))
    expect(p.top).toBe(15)
    expect(p.ticks).toEqual([0, 5, 10, 15])
    expect(p.nights.length).toBe(1)
    expect(p.now?.v).toBeCloseTo(2, 5)
    /* An hour not said breaks the line: no point, never a zero. */
    const gap = HOURS.map((h, i) => (i === 5 ? { mps: null, gustMps: null, fromDeg: null } : h))
    expect(windLine(gap, span, NOW, null, (m) => m, () => true).wind[5]).toBeNull()
  })
})

describe('the hour rows', () => {
  it('now and every 2 h: the home tile\'s hours; calm rows say Calm with no direction', () => {
    const rows = hourRows(HOURS, span, NOW, NOWW)
    expect(rows.map((r) => r.at.getUTCHours() - 5)).toEqual([8, 10, 12, 14, 16, 18])
    expect(rows[0].now && rows[0].calm && rows[0].dir === null).toBe(true)
    expect(rows[2].dir).toBe('NW → SE')
    expect(rows[5].calm).toBe(true)
    expect(rows[5].dir).toBeNull()
  })
})

describe('At the beach', () => {
  it('the mockup\'s shape: "Offshore by 10a" and "Calm now. Turns WNW (blowing out to sea) around 10a, back to calm after 4p."', () => {
    const b = beachWords(NOWW, HOURS, span, NOW, EAST, NY)
    expect(b?.title).toBe('Offshore by 10a')
    expect(b?.line).toBe('Calm now. Turns WNW (blowing out to sea) around 10a, back to calm after 4p.')
    expect(b?.fromDeg).toBe(290)
  })
  it('onshore now, then calm', () => {
    const on = KTS.map((_, i) => ({ mps: k(i < 3 ? 9 : 2), gustMps: null, fromDeg: 90 }))
    const b = beachWords(null, on, span, NOW, EAST, NY)
    expect(b?.title).toBe('Onshore until 11a')
    expect(b?.line).toBe('Onshore now, from the E (blowing in from the sea). Calm from 11a.')
  })
  it('never "safe", never "clear"', () => {
    const b = beachWords(NOWW, HOURS, span, NOW, EAST, NY)
    expect(`${b?.title} ${b?.line}`).not.toMatch(/\bsafe\b|\bclear\b/i)
  })
})

describe('On the water', () => {
  it('glassy under 3 kt, ripples 3–7, choppy over 7', () => {
    expect(waterFace(k(2.9))).toBe('glassy')
    expect(waterFace(k(3))).toBe('ripples')
    expect(waterFace(k(7))).toBe('ripples')
    expect(waterFace(k(7.1))).toBe('choppy')
    expect(waterFace(null)).toBeNull()
  })
  it('"Glassy until 9a, reflections" / "Ripples from 9a"', () => {
    const w = waterWords(NOWW, HOURS, span, NOW, NY)
    expect(w?.title).toBe('Glassy until 9a, reflections')
    expect(w?.line).toBe('Ripples from 9a')
  })
})

describe('By height · next 12 h', () => {
  const aloft = KTS.map((v) => k(v * 1.6))
  it('twelve hours, four rows, a number a cell; amber over 10 kt', () => {
    const g = heightGrid(HOURS, aloft, span, NOW, null)
    expect(g.rows.map((r) => r.ft)).toEqual([400, 200, 100, 0])
    expect(g.rows.every((r) => r.cells.length === 12)).toBe(true)
    expect(g.limitMps * KT_PER_MPS).toBeCloseTo(GRID_LIMIT_KT, 6)
    const ground = g.rows[3].cells
    expect(ground.map((c) => Math.round((c.mps as number) * KT_PER_MPS))).toEqual(KTS.slice(0, 12))
    expect(ground.some((c) => c.over)).toBe(false)
    const top = g.rows[0].cells
    expect(top.filter((c) => c.over).map((c) => Math.round((c.mps as number) * KT_PER_MPS))).toEqual([11, 13, 13, 11])
  })
  it('the drone\'s rating, when set, is the limit', () => {
    const g = heightGrid(HOURS, aloft, span, NOW, k(12))
    expect(g.drone).toBe(true)
    expect(g.rows[0].cells.filter((c) => c.over).length).toBe(2)
  })
  it('an hour not said is no number, never amber', () => {
    const g = heightGrid(HOURS.map(() => ({ mps: null, gustMps: null, fromDeg: null })), aloft.map(() => null), span, NOW, null)
    expect(g.rows.flatMap((r) => r.cells).every((c) => c.mps === null && !c.over)).toBe(true)
  })
})

describe('the station by its place (3.4)', () => {
  it('"Cape Henry station"; an airport as it is, never "airport station"', () => {
    expect(stationSaid('Cape Henry')).toBe('Cape Henry station')
    expect(stationSaid('Oceana airport')).toBe('Oceana airport')
  })
})
