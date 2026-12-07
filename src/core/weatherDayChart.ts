/*
 * THE WEATHER PAGE'S ONE CHART, AS GEOMETRY (Addendum 5, F5: "today's orange
 * line is unreadable: no scale, no labels"). The next 24 hours from the hour
 * now, in the chart's own units (an SVG viewBox CHART_W wide, the card's
 * inner width on a 390 px phone, so one unit is one screen pixel there).
 * Pure: it places the numbers it is given; the component only draws.
 *
 * From the top, one row each, so no two kinds of words can meet:
 *
 *   fog row      the fog windows shaded full height, each labelled where it
 *                starts: "Fog possible", or "Fog now" only where
 *                src/core/fogRisk.ts fogSay says 'now' (Addendum 6, G8)
 *   temperature  the line; its number at the start (left gutter), the high
 *                (above its point), the low (below its point), the end
 *                (right gutter)
 *   rain         bars of the chance, on a 0 / 50 / 100 % scale in the left
 *                gutter; the bars' own "%" over them, the biggest first, one
 *                that would sit on another left off (its bar stays)
 *   hours        a tick every 3 hours on the wall clock (12a 3a 6a ...) and
 *                "now" at the now line; a tick's word under "now" gives way
 *
 * A temperature the forecast did not give breaks the line, never a zero; a
 * rain chance it did not give draws no bar. Every word carries its box
 * (estimated from its length at FONT), and tests/weatherDayChart.test.ts
 * holds that no two boxes meet; scripts/audit-pages.mjs measures the drawn
 * ones in the browser.
 */
import type { Box } from './chartLabels.ts'
import { overlaps } from './chartLabels.ts'
import { fogSay, type FogHour } from './fogRisk.ts'
import { formatShortHour, wallClock } from './timezone.ts'

/** Hours after the hour now (25 points: now's hour and the next 24). */
export const DAY_CHART_HOURS = 24
/** The card's inner width at 390 px: the page's 16 px sides and the card's 12 px padding, each side. */
export const CHART_W = 390 - 2 * 16 - 2 * 12
export const CHART_H = 182
/** The words' size, in chart units (= px at 390). */
export const FONT = 11
/** A generous average glyph width for FONT (system UI digits run about 0.55 em). */
export const CHAR_W = FONT * 0.62
/** Rain bars start here (a chance, 0 to 1); under it a bar is noise. */
export const RAIN_MIN = 0.1
/** A tick every this many hours, on the wall clock. */
export const TICK_EVERY_H = 3

export interface DayChartHour {
  at: Date
  /** Degrees C; null: the forecast did not say. */
  tempC: number | null
  /** 0 to 1; null: not said. */
  rain: number | null
}

export type Anchor = 'start' | 'middle' | 'end'

export interface ChartWord {
  text: string
  x: number
  /** The baseline. */
  y: number
  anchor: Anchor
  box: Box
}

export type TempRole = 'start' | 'high' | 'low' | 'end'

export interface DayChart {
  width: number
  height: number
  /** The temperature's area. */
  plot: Box
  /** SVG path segments, one per unbroken run of temperatures. */
  lines: string[]
  temps: (ChartWord & { roles: TempRole[]; at: Date; tempC: number; px: number; py: number })[]
  bars: { x: number; y: number; w: number; h: number; at: Date; chance: number }[]
  barWords: (ChartWord & { at: Date })[]
  /** The rain scale: 0, 50 and 100 %, each with its gridline's y. */
  scale: (ChartWord & { pct: number; lineY: number })[]
  /** "rain not said" / "rain under 10%" in the rain row when there is no bar; null otherwise. */
  rainNote: ChartWord | null
  /** One every TICK_EVERY_H wall-clock hours; `word` null where it gave way to "now". */
  ticks: { x: number; at: Date; word: ChartWord | null }[]
  now: { x: number; word: ChartWord } | null
  fog: { x: number; w: number; from: Date; to: Date; say: 'now' | 'possible'; word: ChartWord | null }[]
  /** The row bounds, for the component. */
  rows: { fogTop: number; barTop: number; barBottom: number }
}

const PAD_L = 36
const PAD_R = 36
const FOG_BASE = 11
const PLOT_TOP = 34
const PLOT_BOTTOM = 84
const BAR_TOP = 114
const BAR_BOTTOM = 150
const TICK_BASE = CHART_H - 5

/** A word's box: its estimated width at FONT, from the ascent over the baseline to the descent under it. */
export function wordBox(text: string, x: number, y: number, anchor: Anchor): Box {
  const w = text.length * CHAR_W + 2
  const left = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2
  return { x: left, y: y - FONT * 0.85, w, h: FONT }
}

const word = (text: string, x: number, y: number, anchor: Anchor): ChartWord => ({ text, x, y, anchor, box: wordBox(text, x, y, anchor) })

/** A middle-anchored word kept inside [lo, hi]: moved in, never cut. */
function clampWord(text: string, x: number, y: number, lo: number, hi: number): ChartWord {
  const w = text.length * CHAR_W + 2
  const cx = Math.min(Math.max(x, lo + w / 2), hi - w / 2)
  return word(text, cx, y, 'middle')
}

/** Every word the chart places, in one list (the overlap test and the audit read it). */
export function chartWords(c: DayChart): ChartWord[] {
  return [...c.temps, ...c.barWords, ...c.scale, ...(c.rainNote === null ? [] : [c.rainNote]), ...c.ticks.flatMap((t) => (t.word === null ? [] : [t.word])), ...(c.now === null ? [] : [c.now.word]), ...c.fog.flatMap((f) => (f.word === null ? [] : [f.word]))]
}

/** Runs of hours fogSay has words for, each from its first hour to the end of its last; "now" when any hour in it says so. */
export function fogBands(fog: readonly FogHour[]): { from: Date; to: Date; say: 'now' | 'possible' }[] {
  const out: { from: Date; to: Date; say: 'now' | 'possible' }[] = []
  let run: FogHour[] = []
  const close = () => {
    if (run.length > 0) out.push({ from: run[0].at, to: new Date(run[run.length - 1].at.getTime() + 3_600_000), say: run.some((h) => fogSay(h) === 'now') ? 'now' : 'possible' })
    run = []
  }
  for (const h of [...fog].sort((a, b) => a.at.getTime() - b.at.getTime())) {
    const prev = run[run.length - 1]
    if (fogSay(h) === null) close()
    else {
      if (prev !== undefined && h.at.getTime() - prev.at.getTime() > 3_600_000) close()
      run.push(h)
    }
  }
  close()
  return out
}

export interface DayChartIn {
  /** Hourly, from the hour now (DAY_CHART_HOURS + 1 of them). */
  hours: readonly DayChartHour[]
  now: Date
  timeZone: string
  /** The temperature as the page says it: "58°". */
  temp: (c: number) => string
  /** The fog by hour (src/core/fogRisk.ts fogAt); empty when not worked out. */
  fog?: readonly FogHour[]
  /** The hour's word for a tick; formatShortHour by default ("3p", or "15"). */
  hourWord?: (at: Date) => string
}

export function dayChart(i: DayChartIn): DayChart {
  const W = CHART_W
  const H = CHART_H
  const n = i.hours.length
  const plot: Box = { x: PAD_L, y: PLOT_TOP, w: W - PAD_L - PAD_R, h: PLOT_BOTTOM - PLOT_TOP }
  const t0 = n === 0 ? i.now.getTime() : i.hours[0].at.getTime()
  const t1 = n <= 1 ? t0 + DAY_CHART_HOURS * 3_600_000 : i.hours[n - 1].at.getTime()
  const xAt = (t: number) => PAD_L + ((t - t0) / Math.max(1, t1 - t0)) * plot.w
  const inside = (t: number) => t >= t0 && t <= t1

  /* The temperature. */
  const known = i.hours.map((h, k) => ({ k, at: h.at, c: h.tempC })).filter((p): p is { k: number; at: Date; c: number } => p.c !== null && Number.isFinite(p.c))
  const lo = known.length === 0 ? null : Math.min(...known.map((p) => p.c))
  const hi = known.length === 0 ? null : Math.max(...known.map((p) => p.c))
  const yAt = (c: number) => (lo === null || hi === null || hi === lo ? (PLOT_TOP + PLOT_BOTTOM) / 2 : PLOT_BOTTOM - ((c - lo) / (hi - lo)) * (PLOT_BOTTOM - PLOT_TOP))
  const lines: string[] = []
  let run: string[] = []
  const flush = () => {
    if (run.length > 1) lines.push(run.join(' '))
    run = []
  }
  i.hours.forEach((h) => {
    if (h.tempC === null || !Number.isFinite(h.tempC)) flush()
    else run.push(`${run.length === 0 ? 'M' : 'L'}${xAt(h.at.getTime()).toFixed(1)} ${yAt(h.tempC).toFixed(1)}`)
  })
  flush()

  const temps: DayChart['temps'] = []
  if (known.length > 0 && lo !== null && hi !== null) {
    const first = known[0]
    const last = known[known.length - 1]
    const hiP = known.find((p) => p.c === hi) as (typeof known)[number]
    const loP = known.find((p) => p.c === lo) as (typeof known)[number]
    const roles = new Map<number, TempRole[]>()
    const add = (k: number, r: TempRole) => roles.set(k, [...(roles.get(k) ?? []), r])
    add(first.k, 'start')
    if (last.k !== first.k) add(last.k, 'end')
    /* A flat day: the start and the end say it; a high and a low would say the same number twice. */
    if (hi !== lo) {
      add(hiP.k, 'high')
      add(loP.k, 'low')
    }
    for (const [k, r] of roles) {
      const p = known.find((q) => q.k === k) as (typeof known)[number]
      const px = xAt(p.at.getTime())
      const py = yAt(p.c)
      const text = i.temp(p.c)
      /* The start and the end stand in their gutters, level with their points; the high over its point, the low under. */
      const w = r.includes('start') ? word(text, PAD_L - 5, py + FONT * 0.35, 'end') : r.includes('end') ? word(text, W - PAD_R + 5, py + FONT * 0.35, 'start') : r.includes('high') ? clampWord(text, px, py - 7, PAD_L, W - PAD_R) : clampWord(text, px, py + FONT + 4, PAD_L, W - PAD_R)
      temps.push({ ...w, roles: r, at: p.at, tempC: p.c, px, py })
    }
  }

  /* The rain. */
  const barW = Math.max(4, Math.min(9, plot.w / Math.max(1, n) - 3))
  const barH = BAR_BOTTOM - BAR_TOP
  const bars = i.hours.flatMap((h) => (h.rain === null || !Number.isFinite(h.rain) || h.rain < RAIN_MIN || !inside(h.at.getTime()) ? [] : [{ x: xAt(h.at.getTime()) - barW / 2, y: BAR_BOTTOM - Math.min(1, h.rain) * barH, w: barW, h: Math.max(2, Math.min(1, h.rain) * barH), at: h.at, chance: Math.min(1, h.rain) }]))
  const scale = [0, 50, 100].map((pct) => {
    const lineY = BAR_BOTTOM - (pct / 100) * barH
    return { ...word(`${pct}%`, PAD_L - 5, lineY + FONT * 0.35, 'end'), pct, lineY }
  })
  const barWords: DayChart['barWords'] = []
  for (const b of [...bars].sort((a, c) => c.chance - a.chance || a.at.getTime() - c.at.getTime())) {
    const w = clampWord(`${Math.round(b.chance * 100)}%`, b.x + b.w / 2, b.y - 3, PAD_L, W - PAD_R)
    if (barWords.some((o) => overlaps(o.box, w.box, 0))) continue
    barWords.push({ ...w, at: b.at })
  }
  const said = i.hours.some((h) => h.rain !== null && Number.isFinite(h.rain))
  const rainNote = bars.length > 0 ? null : word(said ? `rain under ${Math.round(RAIN_MIN * 100)}% all day` : 'rain not said', PAD_L + plot.w / 2, BAR_BOTTOM - barH / 2 + FONT * 0.35, 'middle')

  /* The hours: "now", then a tick every TICK_EVERY_H on the wall clock. */
  /* "now" centred on its line (the tick row's left gutter is free), so the next tick keeps its word. */
  const now = inside(i.now.getTime()) ? { x: xAt(i.now.getTime()), word: clampWord('now', xAt(i.now.getTime()), TICK_BASE, 0, W) } : null
  const hourWord = i.hourWord ?? ((d: Date) => formatShortHour(d, i.timeZone))
  const ticks: DayChart['ticks'] = []
  for (let t = Math.ceil(t0 / 3_600_000) * 3_600_000; t <= t1; t += 3_600_000) {
    const wall = wallClock(new Date(t), i.timeZone)
    if (wall === null || wall.hour % TICK_EVERY_H !== 0) continue
    const at = new Date(t)
    const w = clampWord(hourWord(at), xAt(t), TICK_BASE, 0, W)
    const blocked = (now !== null && overlaps(now.word.box, w.box, 0)) || ticks.some((o) => o.word !== null && overlaps(o.word.box, w.box, 0))
    ticks.push({ x: xAt(t), at, word: blocked ? null : w })
  }

  /* The fog. */
  const fog: DayChart['fog'] = []
  for (const b of fogBands(i.fog ?? [])) {
    const from = Math.max(t0, b.from.getTime())
    const to = Math.min(t1, b.to.getTime())
    if (to <= from) continue
    const x = xAt(from)
    const text = b.say === 'now' ? 'Fog now' : 'Fog possible'
    const wlen = text.length * CHAR_W + 2
    const w = word(text, Math.min(Math.max(x + 3, PAD_L), W - wlen), FOG_BASE, 'start')
    fog.push({ x, w: xAt(to) - x, from: new Date(from), to: new Date(to), say: b.say, word: fog.some((o) => o.word !== null && overlaps(o.word.box, w.box, 0)) ? null : w })
  }

  return { width: W, height: H, plot, lines, temps, bars, barWords, scale, rainNote, ticks, now, fog, rows: { fogTop: 0, barTop: BAR_TOP, barBottom: BAR_BOTTOM } }
}
