/*
 * THE HOME'S TILES AND ITS ONE MOMENT (Batch SIMPLE-2, Section 2; boards
 * Home_P_Surf, Home_P_Shoot, Home_P_Fish). Pure: no fetching, no clock of
 * its own, no model. Every window here is one the app already computes
 * (the sky call, the glassy rule, the calm-water run, the surf call's first
 * Fun hour, the moon's moments); this only says which tiles in which order,
 * and which of those windows, if any, is worth the gold card at the top.
 *
 *   Surf          Surf · Tide · Wind · Sky · Fish · Drone
 *   Shoot         Sky · Drone · Wind · Tide · Surf · Fish
 *   Fish          Fish · Tide · Wind · Water · Sky · Surf   (Water, not Drone)
 *   Drone         the Surf order with Drone second
 *   Just weather  the Shoot order
 *   not asked     the Surf order
 */
import type { Activity } from './homeDay.ts'
import { isGlassy, windToBeach } from './coastFacing.ts'
import { compassPoint } from './field.ts'
import { formatClock, formatShortHour } from './timezone.ts'
import type { FogSay } from './fogRisk.ts'
import { spanWords } from './homeDay.ts'
import type { BigMoonriseMoment, MoonMoment } from './moonNights.ts'
import { EVENT_LINGER_MS } from './skyCall.ts'
import { gapConfirmed } from './briefing.ts'
import { windowNow, windowWord } from './colorNow.ts'
import { skyStep, STEP_WORD, type SkyStep, type StepEvidence } from './skyStep.ts'

export type Persona = Activity
export type TileKind = 'surf' | 'tide' | 'wind' | 'sky' | 'fish' | 'drone' | 'water'

const SURF_ORDER: readonly TileKind[] = ['surf', 'tide', 'wind', 'sky', 'fish', 'drone']
const SHOOT_ORDER: readonly TileKind[] = ['sky', 'drone', 'wind', 'tide', 'surf', 'fish']
const FISH_ORDER: readonly TileKind[] = ['fish', 'tide', 'wind', 'water', 'sky', 'surf']

/** The five tiles under and beside Weather, one order for every persona (Batch SIMPLE-5, Section 2): Sky + Drone, Wind + Tide, then Surf, the wide one at the foot. */
export const HOME_ORDER: readonly TileKind[] = ['sky', 'drone', 'wind', 'tide', 'surf']

/**
 * The tiles, in order. `fishOn` is src/config/flags.ts HOME_FISH_TILE: off
 * (the default here, and the flag's value), HOME_ORDER for everyone; on, the
 * old six tiles in the persona's order.
 */
export function tileOrder(p: Persona | null, fishOn = false): TileKind[] {
  if (!fishOn) return [...HOME_ORDER]
  if (p === 'shoot' || p === 'weather') return [...SHOOT_ORDER]
  if (p === 'fish') return [...FISH_ORDER]
  if (p === 'drone') {
    const rest = SURF_ORDER.filter((k) => k !== 'surf' && k !== 'drone')
    return ['surf', 'drone', ...rest]
  }
  return [...SURF_ORDER]
}

/* ------------------------------------------------------------ moments */

export type MomentKind = 'warning' | 'sky' | 'glassy' | 'fish' | 'swell' | 'moonrise' | 'rain' | 'fog'

/** Which page the gold card opens. */
/** 'sky-night': the Sky page opened on its Night tab (the moonrise moment, Batch SIMPLE-2). */
/** 'weather': the Weather page (rain and fog, Batch SIMPLE-3, Sections 1 and 1b). */
export type MomentTarget = 'sky' | 'sky-night' | 'surf' | 'fish' | 'weather'

export interface Moment {
  kind: MomentKind
  /** When it starts (or the event). */
  at: Date
  /** The small gold line ("Glassy · 6–8 AM"). */
  eyebrow: string
  /** The one line under it. */
  line: string
  target: MomentTarget
  /** Shown whatever the persona's rank (a Supermoon, src/core/moonMoment.ts). */
  always?: boolean
  /**
   * SIMPLE-8d-2c, 6.2: the line alone, no eyebrow, at the body size (the full moon headline,
   * src/core/fullMoonHeadline.ts). With its eyebrow the card was 2 rows taller and at 375 x 667
   * as the home-screen app the five tiles under it lost their pictures (scripts/audit-home-fit.mjs).
   */
  oneLine?: boolean
  /** Batch SIMPLE-3, Section 0.6: when its window ends; from then the card is gone (pickMoment with a clock). Absent: it stands until the builder drops it. */
  until?: Date
  /** SIMPLE-8d-2f 4c: a sky card's step (src/core/skyStep.ts), what a full moon's card yields to at MOON_YIELDS_FROM. */
  step?: SkyStep
}

/**
 * THE MOON AND THE SUNSET (SIMPLE-8d-2f 4c; Jwilly, 8d-2e section 0): the
 * full moon's card (`always`, src/core/fullMoonHeadline.ts) outranks the
 * sunset's only when the sunset call is 2 or lower. At this step or more the
 * sunset's colour is the card; the moon's line stays on the Sky page.
 */
export const MOON_YIELDS_FROM: SkyStep = 3

/**
 * A SHORT HOME KEEPS ITS PICTURES (SIMPLE-8d-2h step 1). Under SHORT_HOME_PX
 * of height (the short-screen rules in src/styles/home-tiles.css: 390 x 664
 * with Safari's bars, 375 x 667) a card over five tiles left them under 4.75rem
 * and their pictures went (the home fit audit, 23 Dec: content 63-74 px). There
 * a sunset of 3 gives its card back: the Sky tile already says the same call
 * ("Some color · sunset 5:05p · look WSW"), and the moon keeps its card as
 * before. A Go (4-5) keeps its card on every screen.
 */
export const SHORT_HOME_PX = 700
export function homeMoments(found: readonly (Moment | null)[], short: boolean): (Moment | null)[] {
  return short ? found.map((m) => (m !== null && m.kind === 'sky' && (m.step ?? 4) < 4 ? null : m)) : [...found]
}

/**
 * THE MOON AS A ROW (SIMPLE-8d-2h step 1): when a sky card at MOON_YIELDS_FROM
 * or more took the card from a full moon's, the moon's line shows under it as
 * one row; null otherwise (the moon has the card, or there is no moon card).
 */
export function moonRowLine(found: readonly (Moment | null)[], picked: Moment | null): string | null {
  if (picked === null || picked.kind !== 'sky' || (picked.step ?? 0) < MOON_YIELDS_FROM) return null
  const moon = found.find((m): m is Moment => m !== null && m.kind === 'moonrise' && m.always === true)
  return moon === undefined ? null : moon.line
}

/** How far ahead each moment counts (Batch SIMPLE-2, Section 2.3). */
export const MOMENT_AHEAD_MS: Record<MomentKind, number> = {
  sky: 3 * 3_600_000,
  glassy: 12 * 3_600_000,
  fish: 2 * 3_600_000,
  swell: 24 * 3_600_000,
  /* "today": the builder checks the local date. */
  moonrise: 24 * 3_600_000,
  /* Batch SIMPLE-3, Section 1b: "Rain in 20 min", within the hour. */
  rain: 3_600_000,
  /* Batch SIMPLE-3, Section 1.2: fog now, or a likely window starting within 3 h. */
  fog: 3 * 3_600_000,
  /* Batch SIMPLE-4, 3.6: an NWS warning counts while it is in force, never ahead. */
  warning: 0,
}

/** Which moment wins, per persona; the first that exists is the card. */
/*
 * Batch SIMPLE-3: rain coming ("Rain in 20 min") ranks for Surf, Shoot and
 * Drone only (Section 1b.2) and straight after the persona's own first
 * moment; fog for everyone, after rain. A Supermoon outranks all (`always`).
 */
export const MOMENT_RANK: Record<Persona, readonly MomentKind[]> = {
  surf: ['glassy', 'rain', 'fog', 'swell', 'sky', 'fish', 'moonrise'],
  shoot: ['sky', 'rain', 'fog', 'moonrise', 'glassy', 'swell', 'fish'],
  weather: ['sky', 'fog', 'moonrise', 'glassy', 'swell', 'fish'],
  fish: ['fish', 'fog', 'glassy', 'moonrise', 'sky', 'swell'],
  drone: ['sky', 'rain', 'fog', 'glassy', 'moonrise', 'swell', 'fish'],
}

/** The one moment for the top, or null: nothing worth it, and the top stays empty. */
export function pickMoment(found: readonly (Moment | null)[], persona: Persona | null, now: Date | null = null): Moment | null {
  const rank = MOMENT_RANK[persona ?? 'surf']
  /* Batch SIMPLE-3, Section 0.6: a card whose window has ended is gone, whatever kept it. */
  const have = found.filter((m): m is Moment => m !== null && (now === null || m.until === undefined || m.until.getTime() > now.getTime()))
  /* Batch SIMPLE-4, 3.6: an NWS warning beats everything, the Supermoon included. Then the persona's order. */
  const warning = have.filter((m) => m.kind === 'warning').sort((a, b) => a.at.getTime() - b.at.getTime())[0]
  if (warning !== undefined) return warning
  const always = have.filter((m) => m.always === true).sort((a, b) => a.at.getTime() - b.at.getTime())[0]
  /* SIMPLE-8d-2f 4c: a moon card yields to a sky card at MOON_YIELDS_FROM or more. */
  const brightSky = have.filter((m) => m.kind === 'sky' && (m.step ?? 0) >= MOON_YIELDS_FROM).sort((a, b) => a.at.getTime() - b.at.getTime())[0]
  if (always !== undefined && always.kind === 'moonrise' && brightSky !== undefined) return brightSky
  if (always !== undefined) return always
  for (const k of rank) {
    const m = have.filter((x) => x.kind === k).sort((a, b) => a.at.getTime() - b.at.getTime())[0]
    if (m !== undefined) return m
  }
  return null
}

const clock = (d: Date, timeZone: string) => formatClock(d, timeZone).replace(/:00 /, ' ')
/**
 * WARNING (Batch SIMPLE-4, 3.6): an NWS warning in force here (the point's
 * alerts or the marine zone's), said as the NWS names it. Only a Warning:
 * a Watch, an Advisory or a Statement stays in the alert line above the
 * card. Never a model's word, never "all clear" when there is none.
 */
export function warningMoment(alerts: readonly { event: string; ends: Date | null }[], now: Date, timeZone: string): Moment | null {
  const live = alerts.filter((a) => /\bwarning$/i.test(a.event.trim()) && (a.ends === null || a.ends.getTime() > now.getTime()))
  if (live.length === 0) return null
  /* The one ending last holds the card; an alert with no end stands until the NWS drops it. */
  const first = live[0]
  const ends = live.some((a) => a.ends === null) ? null : new Date(Math.max(...live.map((a) => (a.ends as Date).getTime())))
  const more = live.length > 1 ? ` · +${live.length - 1} more` : ''
  return {
    kind: 'warning',
    at: now,
    eyebrow: `NWS · ${first.event.trim()}`,
    line: `${ends === null ? 'In force now' : `In force until ${clock(ends, timeZone)}`}${more}`,
    target: 'weather',
    ...(ends === null ? {} : { until: ends }),
  }
}

/** "1 h 10 m", "25 m"; under a minute "now" (Batch SIMPLE-3, Section 0.6: never "0 m"). */
export function leadWords(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60_000))
  if (m < 1) return 'now'
  /* Batch SIMPLE-7, S2.6 (7 Dec: "RAIN IN 6 M"): minutes are "min", never a bare "m" (metres). */
  if (m < 60) return `${m} min`
  return m % 60 === 0 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 60)} h ${m % 60} min`
}

/**
 * SKY: a Likely call (the one sky call's Go) for an event within 3 h, or
 * its colour on now. From src/core/skyCall.ts, never a second opinion.
 *
 * Batch SIMPLE-5, A1 (4 Dec, 5:01 PM: "COLOR ON NOW · Sunset color likely
 * 4:47 PM · look WSW" under a grey deck, the sunset 14 min gone):
 * - "Color on now" can't be measured. It is said only for a Likely whose gap
 *   toward the sun was seen open in the last 30 min (`gapAt`,
 *   src/core/briefing.ts gapConfirmed); otherwise "Sunset window now ·
 *   no gap seen toward the sun" (Batch SIMPLE-6, H12: the old "color
 *   unlikely" under a call of Some color said two things).
 * - A time that has passed is never said as if it is coming: "Sunset was
 *   4:47 PM".
 * - Look is the sun's azimuth at the event (`sunDeg`), always (A2).
 */
export function skyMoment(c: { kind: 'sunrise' | 'sunset'; event: Date; call: 'Go' | 'Maybe' | 'Skip' | null; from: Date | null; to?: Date | null; sunDeg: number; gapAt?: Date | null; read?: StepEvidence | { gapAt?: Date | null } | null; step?: SkyStep | null } | null, now: Date, timeZone: string): Moment | null {
  if (c === null) return null
  /* SIMPLE-8d-2h step 1 (Jwilly, run 23 Dec): a sunset of 3 (Some color) keeps the card too, not only a Go (4-5). */
  if (c.call !== 'Go' && !(c.call === 'Maybe' && (c.step ?? 0) >= MOON_YIELDS_FROM)) return null
  const start = c.from ?? c.event
  const lead = c.event.getTime() - now.getTime()
  if (lead > MOMENT_AHEAD_MS.sky) return null
  /* Batch SIMPLE-3, Section 0.6: the card ends with the colour (src/core/skyCall.ts colourOver: its window's end, or 20 min after the event). */
  const until = new Date(Math.max(c.event.getTime() + EVENT_LINGER_MS, c.to?.getTime() ?? 0))
  if (now.getTime() >= until.getTime()) return null
  /* Inside the window, past the event, or under a minute to it: on now, never "Coming up · 0 m". */
  const on = now.getTime() >= start.getTime() || lead < 60_000
  const name = c.kind === 'sunset' ? 'Sunset' : 'Sunrise'
  const look = `look ${compassPoint(c.sunDeg)}`
  const passed = now.getTime() >= c.event.getTime()
  const gapAt = c.gapAt ?? c.read?.gapAt ?? null
  /* Batch SIMPLE-6, H12: the Go's step, 4 or 5 (src/core/skyStep.ts); with neither the step nor the read, Go's lower step, Good. */
  const step = c.step ?? (c.read != null && 'call' in c.read ? skyStep(c.read) : null) ?? 4
  if (on && !gapConfirmed(gapAt, now, c.event)) return { kind: 'sky', at: c.event, eyebrow: windowNow(c.kind), line: `${windowWord({ call: c.call, event: c.event, gapAt, step }, now)} · ${look}`, target: 'sky', until, step }
  return {
    kind: 'sky',
    at: c.event,
    eyebrow: on ? 'Color on now' : `Coming up · ${leadWords(lead)}`,
    line: passed ? `${name} was ${clock(c.event, timeZone)} · ${look}` : `${name} ${clock(c.event, timeZone)} · ${STEP_WORD[step]} · ${look}`,
    target: 'sky',
    until,
    step,
    /* SIMPLE-8d-2h step 1: a 3 (Some color) is the line alone, its time in it ("Sunset 4:52 PM · Some color · look WSW"): it fits the short homes. */
    ...(step < 4 && !on ? { oneLine: true } : {}),
  }
}

/**
 * CLEAN (Batch SIMPLE-3, Section 0.3): the one surf window (src/lib/surfTapIn.ts
 * surfWindow: the next clean daylight stretch with surf, from the one series)
 * when it starts within 12 h, said in the Surf page's own word and its own
 * times, with the call's size for its first hour. Replaces the glassy rule
 * over the briefing's wind on the home (23 Nov 11:07 AM: "1–3 ft until 5 PM"
 * on the card, "clean 10a–11p" on the chart, "11a–11p" on the Best row).
 */
export function cleanMoment(w: { from: Date; to: Date; words: string; size: string | null; dark?: boolean } | null, now: Date, timeZone: string): Moment | null {
  if (w === null || w.to.getTime() <= now.getTime()) return null
  if (w.from.getTime() - now.getTime() > MOMENT_AHEAD_MS.glassy) return null
  const on = w.from.getTime() <= now.getTime()
  return {
    kind: 'glassy',
    at: on ? now : w.from,
    eyebrow: on ? `Clean now · until ${w.dark === true ? 'dark' : clock(w.to, timeZone)}` : `Clean · ${w.words}`,
    line: w.size ?? 'clean water',
    target: 'surf',
    until: w.to,
  }
}

/**
 * GLASSY: the next daylight run of glassy water (src/core/coastFacing.ts
 * isGlassy: under 5 kt, or offshore) starting within 12 h, at a beach (a
 * facing). The wind is the forecast's by the hour.
 */
export function glassyMoment(i: { hours: readonly { at: Date; mps: number | null; fromDeg: number | null }[]; facing: number | null; daylight: (t: Date) => boolean; now: Date; timeZone: string; sizeAt?: (t: Date) => string | null }): Moment | null {
  if (i.facing === null) return null
  const facing = i.facing
  const glassy = (h: { mps: number | null; fromDeg: number | null }) => h.mps !== null && isGlassy(h.mps, h.fromDeg === null ? null : windToBeach(h.fromDeg, facing))
  const ahead = [...i.hours].filter((h) => h.at.getTime() + 1_800_000 > i.now.getTime() && h.at.getTime() <= i.now.getTime() + MOMENT_AHEAD_MS.glassy && i.daylight(h.at)).sort((a, b) => a.at.getTime() - b.at.getTime())
  const first = ahead.findIndex(glassy)
  if (first < 0) return null
  let last = first
  while (last + 1 < ahead.length && glassy(ahead[last + 1]) && ahead[last + 1].at.getTime() - ahead[last].at.getTime() <= 5_400_000) last += 1
  /* The hours are stamped at their half past: the run is from the hour's start to the last hour's end. */
  const from = new Date(Math.max(i.now.getTime(), ahead[first].at.getTime() - 1_800_000))
  const to = new Date(ahead[last].at.getTime() + 1_800_000)
  const on = from.getTime() <= i.now.getTime()
  const size = i.sizeAt?.(from) ?? null
  const w = ahead[first]
  const side = w.fromDeg === null ? null : windToBeach(w.fromDeg, facing)
  const wind = w.mps !== null && w.mps < 2.6 ? 'light wind' : side === 'offshore' ? 'offshore' : 'light wind'
  return {
    kind: 'glassy',
    at: from,
    eyebrow: on ? `Glassy now · until ${clock(to, i.timeZone)}` : `Glassy · ${spanWords(from, to, i.timeZone)}`,
    line: [size, wind].filter((x) => x !== null).join(', '),
    target: 'surf',
  }
}

/**
 * FISH: the old home's calm-water run (wind under 10 kt for 3 h or more,
 * src/components/Home.tsx windowRows) when it starts within 2 h, with the
 * tide's next turn. No bite window is invented: the run is the wind's.
 */
export function fishMoment(run: { from: Date; to: Date } | null, turn: { kind: 'high' | 'low'; at: Date } | null, now: Date, timeZone: string): Moment | null {
  if (run === null) return null
  const lead = run.from.getTime() - now.getTime()
  if (lead < 0 || lead > MOMENT_AHEAD_MS.fish) return null
  return {
    kind: 'fish',
    at: run.from,
    eyebrow: `Calm water · from ${clock(run.from, timeZone)}`,
    line: `${spanWords(run.from, run.to, timeZone)}${turn === null ? '' : ` · ${turn.kind} tide ${clock(turn.at, timeZone)}`}`,
    target: 'fish',
    until: run.to,
  }
}

/**
 * SWELL: the surf call's first Fun-or-better hour still to come within 24 h,
 * when it is not on now (src/core/homeCards.ts firstFun over the one surf
 * series).
 */
export function swellMoment(fun: Date | 'now' | null, words: string | null, now: Date, timeZone: string): Moment | null {
  if (fun === null || fun === 'now') return null
  if (fun.getTime() - now.getTime() > MOMENT_AHEAD_MS.swell) return null
  return {
    kind: 'swell',
    at: fun,
    eyebrow: `Surf picks up · ${clock(fun, timeZone)}`,
    line: words === null ? 'Fun or better from then' : `${words} from then`,
    target: 'surf',
    until: fun,
  }
}

/** MOONRISE: a Big moonrise (src/core/moonNights.ts moonMoments) on today's date. */
export function moonriseMoment(moments: readonly MoonMoment[], today: string, timeZone: string): Moment | null {
  const m = moments.find((x): x is BigMoonriseMoment => x.kind === 'big-moonrise' && x.date === today)
  if (m === undefined) return null
  return {
    kind: 'moonrise',
    at: m.moonrise.at,
    eyebrow: `Big moonrise · ${clock(m.moonrise.at, timeZone)}`,
    line: `${Math.round(m.lit * 100)}% lit · rises ${m.moonrise.compass}`,
    target: 'sky-night',
    /* Batch SIMPLE-3, Section 0.6: over with the rising, as the colour is 20 min after its event. */
    until: new Date(m.moonrise.at.getTime() + EVENT_LINGER_MS),
  }
}

/**
 * RAIN (Batch SIMPLE-3, Section 1b.2): rain due to start within the hour, by
 * the rain nowcast (src/core/rainNow.ts, src/lib/useFogRain.ts). "Rain in 20
 * min" / "Light · from 2:15 PM". Raining now is the weather tile's strip, not
 * a card. Gone once it has started.
 */
export function rainMoment(r: { state: string; startsAt: Date | null; intensity: string | null } | null, now: Date, timeZone: string): Moment | null {
  if (r === null || r.state !== 'starting' || r.startsAt === null) return null
  const lead = r.startsAt.getTime() - now.getTime()
  if (lead <= 0 || lead > MOMENT_AHEAD_MS.rain) return null
  const how = r.intensity === null ? 'Rain' : r.intensity.charAt(0).toUpperCase() + r.intensity.slice(1)
  return {
    kind: 'rain',
    at: r.startsAt,
    eyebrow: `Rain in ${leadWords(lead)}`,
    line: `${how} · from ${clock(r.startsAt, timeZone)}`,
    target: 'weather',
    until: r.startsAt,
  }
}

/**
 * SIMPLE-8, 4.9: a rain call the nowcast's next two updates cleared
 * (src/core/rainHold.ts) is not dropped without a word: "Rain no longer
 * expected", until FADE_MS after it cleared.
 */
export function rainGoneMoment(g: { call: { startsAt: number | null }; at: number } | null, now: Date, timeZone: string, fadeMs: number): Moment | null {
  if (g === null || now.getTime() - g.at >= fadeMs) return null
  if (g.call.startsAt !== null && now.getTime() >= g.call.startsAt) return null
  return {
    kind: 'rain',
    at: new Date(g.at),
    eyebrow: 'Rain no longer expected',
    line: g.call.startsAt === null ? 'The radar and the forecast cleared it' : `It was due ${clock(new Date(g.call.startsAt), timeZone)}`,
    target: 'weather',
    /* SIMPLE-8c, 8: never past the time it names. */
    until: new Date(g.call.startsAt === null ? g.at + fadeMs : Math.min(g.at + fadeMs, g.call.startsAt)),
  }
}

/**
 * FOG (Batch SIMPLE-3, Section 1.2): fog now, or a window starting within
 * 3 h (src/core/fogRisk.ts fogLine), said in the fog's own phrase. Addendum
 * 6, G8: "Fog now" only when src/core/fogRisk.ts fogSay says 'now' (an
 * observation in the last hour, no burning sun); a window ahead is only
 * "possible". Fog possible now stays a line, not a card. On the home the fog
 * is the alert strip's line now (src/core/alertStrip.ts), and this card is
 * off (src/config/flags.ts HOME_FOG_MOMENT).
 */
export function fogMoment(f: { line: string | null; now: { say: FogSay }; windows: readonly { from: Date; to: Date; level: string }[] } | null, now: Date): Moment | null {
  if (f === null || f.line === null) return null
  if (f.now.say === 'now') {
    const w = f.windows.find((x) => x.from.getTime() <= now.getTime() + 3_600_000)
    return { kind: 'fog', at: now, eyebrow: 'Fog now', line: f.line, target: 'weather', until: w?.to ?? new Date(now.getTime() + 3_600_000) }
  }
  const next = f.windows.find((x) => x.level === 'high' && x.from.getTime() > now.getTime() && x.from.getTime() - now.getTime() <= MOMENT_AHEAD_MS.fog)
  if (next === undefined) return null
  return { kind: 'fog', at: next.from, eyebrow: `Fog possible in ${leadWords(next.from.getTime() - now.getTime())}`, line: f.line, target: 'weather', until: next.to }
}

/**
 * The Surf tile's clean line (Batch SIMPLE-5, Section 2.4): the one surf
 * window (src/lib/surfTapIn.ts surfWindow, from the one series Surf Now reads;
 * the same window cleanMoment says), "clean until 5p" while it is on, "clean
 * 6a–8a" (the window's own words) while it is still to come; "until dark" /
 * "3p–dark" when sunset, not the surf, ends it. No window, or one
 * already over: null, and the tile says nothing about clean.
 */
export function cleanLine(w: { from: number; to: number; words: string; dark?: boolean } | null, now: Date, timeZone: string): string | null {
  if (w === null || w.to <= now.getTime()) return null
  return w.from <= now.getTime() ? `clean until ${w.dark === true ? 'dark' : formatShortHour(new Date(w.to), timeZone)}` : `clean ${w.words}`
}

/*
 * POLISH-3 1: THE SKY TILE NEVER SAYS "—" WHILE IT LOADS. The tile showed a
 * dash while the colour call was still on its way (the stations, the
 * satellite). Now: a call with its word, the word; no word yet and the sky
 * not settled, the skeleton (src/components/TileHome.tsx keeps the last
 * value shown on this phone in front of both, src/lib/homeSnapshot.ts); a
 * settled sky with no word, its line alone, no dash over it.
 */
export type SkyTileShows = 'value' | 'skeleton' | 'words'
export function skyTileShows(a: { word: string | null; hasLine: boolean; settled: boolean }): SkyTileShows {
  if (a.word !== null) return 'value'
  if (!a.settled || !a.hasLine) return 'skeleton'
  return 'words'
}
