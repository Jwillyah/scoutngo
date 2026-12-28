/*
 * ONE SPOT, IN WORDS AND STEPS (PLAN A SHOOT v2, 3 and 4, boards PS_Plan and
 * PS_Shot; patch plan2-34). Everything a position's card and its page say,
 * worked out from the layout (src/core/planPositions.ts): where to stand in
 * plain words with the numbers in them, the settings, the moon's size in the
 * frame, the day's steps, the weather risk and the calendar file. Code only.
 *
 * SETTINGS are the exposure table's (src/core/exposure.ts STARTING_EXPOSURE,
 * the moon as a sunlit rock, "a starting point, not an answer"). Where the
 * table has no row (a twilight landscape, the sun) the step says to meter it
 * rather than carry a number nobody computed (as src/core/moonrisePlan.ts).
 * As the sky darkens the moon's own exposure does not change; what changes
 * is how far the pier falls under it, so the steps give the bracket for the
 * pier in whole stops from the moon's setting (EV arithmetic, the definition,
 * src/core/exposure.ts ev100), snapped to the shutter stops a camera has.
 */
import { compassPoint, compassPoint8 } from './field.ts'
import { bearingBetween, destinationPoint, distanceMeters, type LatLon } from './geo.ts'
import { foldLine, icsStamp, icsText } from './ics.ts'
import { startingExposure, STARTING_EXPOSURE_LABEL, type StartingExposure } from './exposure.ts'
import { SHUTTER_STOPS, shutterWords } from './playground.ts'
import { riskAt, shortDay, type Risk } from './shotMoments.ts'
import type { DayWxName } from './daySheet.ts'
import { moonDiameterDeg, type PlanSpot, type ShootLayout } from './planPositions.ts'
import type { PlanLight, PlanMoment } from './shootPlan.ts'
import { getSunPosition } from './sun.ts'
import { formatShortClock } from './timezone.ts'

const MIN = 60_000

/** The day forecast's reader, with the gusts the plan's chip and risk box read too (the same hourly answer, src/lib/tideSheetData.ts BRIEF_WIND_NAMES). */
export type PlanWx = (name: DayWxName | 'wind_gusts_10m' | 'wind_speed_120m' | 'temperature_2m', at: Date) => number | null
/** Arrive this long before the first thing worth a frame, rounded down to 5 minutes. */
export const ARRIVE_MIN = 20
/** The second calendar alarm, after the first. */
export const SECOND_ALARM_MIN = 15
/** The sun's altitude at the "darker" step: halfway into civil twilight. */
export const DARKER_SUN_DEG = -3

export type LengthUnit = 'ft' | 'm'

const WORD: Record<string, string> = { N: 'north', NE: 'northeast', E: 'east', SE: 'southeast', S: 'south', SW: 'southwest', W: 'west', NW: 'northwest' }
const way = (bearing: number) => WORD[compassPoint8(bearing)] ?? compassPoint8(bearing)

/** "about 190 ft": feet to the nearest 10 (5 under 50), metres to the nearest 5 (1 under 20). */
export function aboutLength(meters: number, unit: LengthUnit): string {
  const v = unit === 'ft' ? meters / 0.3048 : meters
  const step = unit === 'ft' ? (v < 50 ? 5 : 10) : v < 20 ? 1 : 5
  return `about ${Math.max(step, Math.round(v / step) * step).toLocaleString('en-US')} ${unit}`
}

const deg = (d: number) => `${Math.round(d)}°`

/** The nearest point of the pier's line (base to end) to a stand point. */
function nearestOnPier(p: LatLon, base: LatLon, end: LatLon): LatLon {
  let best = base
  let d = Infinity
  const len = distanceMeters(base, end)
  const b = bearingBetween(base, end)
  for (let i = 0; i <= 50; i += 1) {
    const q = destinationPoint(base, b, (len * i) / 50)
    const dq = distanceMeters(p, q)
    if (dq < d) [best, d] = [q, dq]
  }
  return best
}

const bodyWord = (l: ShootLayout) => (l.body === 'moon' ? 'moon' : 'sun')

/**
 * WHERE TO STAND, in plain words with the computed numbers: "Waterline,
 * about 190 ft south of the pier, so the pier end sits at 57°. Slide about
 * 10 ft north every 5 min to keep the moon on it."
 */
export function standWords(s: PlanSpot, l: ShootLayout, unit: LengthUnit): string {
  const pier = l.target?.pier ?? null
  const ground = s.ground === 'sand' ? 'Waterline' : 'Just up from the water'
  const where = (() => {
    if (pier === null) return `${ground}`
    const q = nearestOnPier(s.at, pier.base, pier.end)
    const off = distanceMeters(q, s.at)
    return off < 10 ? `${ground}, beside the pier` : `${ground}, ${aboutLength(off, unit)} ${way(bearingBetween(q, s.at))} of the pier`
  })()
  const aim =
    s.role === 'lineup'
      ? `so the pier end sits at ${deg(s.aimDeg)}`
      : s.aimsAt === 'target'
        ? `facing the pier end at ${deg(s.aimDeg)} ${compassPoint(s.aimDeg)}`
        : `facing the ${bodyWord(l)} at ${deg(s.aimDeg)} ${compassPoint(s.aimDeg)}`
  const slide = s.slide === null ? '' : s.slide.meters < 1 ? ` The ${bodyWord(l)} stays on it for a few minutes; no need to move.` : ` Slide ${aboutLength(s.slide.meters, unit)} ${way(s.slide.bearing)} every 5 min to keep the ${bodyWord(l)} on it.`
  return `${where}, ${aim}.${slide}`
}

/** "The moon on the pier end": what the shot is, from the role (code, not a model). */
export function shotLine(s: PlanSpot, l: ShootLayout): string {
  const b = bodyWord(l)
  const pier = l.target?.pier !== null && l.target?.pier !== undefined
  if (s.role === 'lineup') return `The ${b} sitting on the pier end`
  if (s.role === 'long') return `The ${b} big over the horizon`
  if (s.role === 'wide') return pier ? `The whole pier with the ${b} low over the ocean` : `The beach with the ${b} low over the ocean`
  return `People at the waterline in front of the ${b}`
}

export const LIGHT_WORDS: Record<PlanLight, string> = { front: 'Front light', side: 'Side light', back: 'Back light', silhouette: 'Silhouette' }
export const LIGHT_SAY: Record<PlanLight, string> = {
  front: 'the sun is behind you',
  side: 'the sun is off to one side',
  back: 'the sun is ahead of you',
  silhouette: 'the bright sky is behind the subject',
}

/** The moon's width as a share of the frame's height (the short side), at the spot's best time. Null for the sun or with no lens. */
export function moonFramePct(s: PlanSpot, l: ShootLayout, p: LatLon): number | null {
  if (l.body !== 'moon' || s.optic === null) return null
  return (moonDiameterDeg(s.bestAt, p) / s.optic.vFOV) * 100
}

export interface Settings {
  exposure: StartingExposure | null
  /** "1/125 · f/11 · ISO 100", or what to do instead. */
  words: string
}

const exposureWords = (e: StartingExposure) => `${shutterWords(e.seconds)} · f/${e.aperture} · ISO ${e.iso}`
const METER: Settings = { exposure: null, words: 'Meter it: no table row for this light' }

/** The settings for a position at its best time. */
export function spotSettings(s: PlanSpot, l: ShootLayout): Settings {
  if (l.body !== 'moon' || s.role === 'wide') return METER
  const e = startingExposure('moon', 'twilight')
  return e === null ? METER : { exposure: e, words: `${exposureWords(e)} (${STARTING_EXPOSURE_LABEL})` }
}

/** A shutter `stops` slower than `seconds`, on the nearest stop a camera has. */
export function slowerBy(seconds: number, stops: number): number {
  const want = seconds * 2 ** stops
  return SHUTTER_STOPS.reduce((a, b) => (Math.abs(Math.log2(b / want)) < Math.abs(Math.log2(a / want)) ? b : a))
}

/** "Tripod" or "Tripod or handheld", from the focal length and the light. */
export function support(s: PlanSpot, l: ShootLayout): string {
  const dark = l.events.sunset !== null && s.bestAt.getTime() >= l.events.sunset.getTime() - 5 * MIN
  return (s.optic?.focalMm ?? 0) >= 135 || dark ? 'Tripod' : 'Tripod or handheld'
}

export interface Step {
  at: Date
  /** "Arrive", "Moonrise", "Clears the haze", "Sunset", "Darker", "Last light". */
  title: string
  what: string
  /** The settings from here on; null where the step does not change them. */
  settings: string | null
}

const floor5 = (t: number) => Math.floor(t / (5 * MIN)) * 5 * MIN

/** The day's steps, in time order, settings changing where the light does. */
export function planSteps(l: ShootLayout, m: PlanMoment, p: LatLon): Step[] {
  const ev = l.events
  const moonE = startingExposure('moon', 'twilight')
  const moonWords = moonE === null ? METER.words : exposureWords(moonE)
  const out: Step[] = []
  const first = l.spots[0]
  const push = (at: Date | null, title: string, what: string, settings: string | null) => {
    if (at !== null) out.push({ at, title, what, settings })
  }
  const evening = m.kind === 'full-moonrise' || m.kind === 'sunset' || m.kind === 'golden' || (m.kind === 'custom' && l.window.from.getTime() > (ev.sunrise?.getTime() ?? 0) + 6 * 3_600_000)
  const darker = (() => {
    if (ev.sunset === null || !evening) return null
    return firstBelow(ev.sunset, DARKER_SUN_DEG, p)
  })()
  const where = first === undefined ? 'the spot' : 'position 1'
  if (m.kind === 'full-moonrise') {
    const startAt = ev.moonrise ?? l.window.from
    push(new Date(floor5(startAt.getTime() - ARRIVE_MIN * MIN)), 'Arrive', `Tripod up at ${where}, focused on the pier end${l.target?.pier ? '' : ' or the horizon'}.`, null)
    push(ev.moonrise, 'Moonrise', 'The top of the moon shows, low in the haze and dim.', 'Meter it: the moon is dimmer in the haze than the table’s')
    push(l.clears, 'Clears the haze', 'The moon is 2° up: the line-up.', `${moonWords} for the moon`)
    push(ev.sunset, 'Sunset', 'The pink band rises opposite the sun: the wide shot.', moonE === null ? null : `Moon ${moonWords}; bracket +2 stops (${shutterWords(slowerBy(moonE.seconds, 2))}) for the pier`)
    push(darker, 'Darker', 'The pier falls further under the moon.', moonE === null ? null : `Moon ${moonWords}; bracket +4 stops (${shutterWords(slowerBy(moonE.seconds, 4))}) for the pier`)
    push(ev.lastLight, 'Last light', 'The moon alone; the pier goes to a silhouette.', `${moonWords} for the moon`)
  } else if (m.kind === 'full-moonset') {
    push(ev.firstLight === null ? null : new Date(floor5(ev.firstLight.getTime() - ARRIVE_MIN * MIN)), 'Arrive', `Tripod up at ${where}.`, null)
    push(ev.firstLight, 'First light', 'The sky brightens behind you.', `${moonWords} for the moon`)
    push(ev.sunrise, 'Sunrise', 'The moon is low over the water.', `${moonWords} for the moon`)
    push(l.clears, 'Into the haze', 'The moon is 2° up and going down into the haze.', 'Meter it: the moon dims in the haze')
    push(ev.moonset, 'Moonset', 'The moon is gone.', null)
  } else if (m.kind === 'sunrise') {
    push(ev.firstLight === null ? null : new Date(floor5(ev.firstLight.getTime() - ARRIVE_MIN * MIN)), 'Arrive', `Tripod up at ${where}.`, null)
    push(ev.firstLight, 'First light', 'The colour comes before the sun.', METER.words)
    push(ev.sunrise, 'Sunrise', 'The sun on the horizon.', METER.words)
    push(l.clears, 'Clears the haze', 'The sun is 2° up.', METER.words)
  } else if (m.kind === 'custom') {
    push(new Date(floor5(m.at - ARRIVE_MIN * MIN)), 'Arrive', `Set up at ${where}.`, null)
    push(new Date(m.at), 'Your time', 'The moment you picked.', METER.words)
  } else {
    push(ev.goldenStarts === null ? null : new Date(floor5(ev.goldenStarts.getTime() - ARRIVE_MIN * MIN)), 'Arrive', `Set up at ${where}.`, null)
    push(ev.goldenStarts, 'Golden hour', 'The sun is 6° up: low, warm light.', METER.words)
    push(ev.sunset, 'Sunset', 'The sun goes down.', METER.words)
    push(darker, 'Darker', 'Halfway into twilight.', METER.words)
    push(ev.lastLight, 'Last light', 'The sun is 6° down.', null)
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime())
}

function firstBelow(from: Date, degUp: number, p: LatLon): Date | null {
  for (let i = 0; i <= 120; i += 1) {
    const t = new Date(from.getTime() + i * MIN)
    if (sunAltitude(t, p) <= degUp) return t
  }
  return null
}

const sunAltitude = (t: Date, p: LatLon) => getSunPosition(t, p.lat, p.lon).altitude

/** The window in the header, "4:36–5:21p": one meridiem when both share it. */
export function windowWords(l: ShootLayout): string {
  const a = formatShortClock(l.window.from, l.timeZone)
  const b = formatShortClock(l.window.to, l.timeZone)
  const tail = (s: string) => (/[ap]$/.test(s) ? s.slice(-1) : '')
  return tail(a) !== '' && tail(a) === tail(b) ? `${a.slice(0, -1)}–${b}` : `${a}–${b}`
}

export interface WeatherRisk {
  risk: Risk
  /** The numbers the word came from, a dash where the forecast did not say. */
  cloudPct: number | null
  rainPct: number | null
  gustMps: number | null
  /** When to look again: three hours before the window, or half an hour from now when that is later. */
  checkAgain: Date
}

/** The weather at the best time of position 1 (the window's start with none). */
export function weatherRisk(wx: PlanWx | null, l: ShootLayout, now: Date): WeatherRisk {
  const at = l.spots[0]?.bestAt ?? l.window.from
  const checkAgain = new Date(Math.max(now.getTime() + 30 * MIN, l.window.from.getTime() - 3 * 3_600_000))
  return {
    risk: riskAt(wx, at),
    cloudPct: wx?.('cloud_cover', at) ?? null,
    rainPct: wx?.('precipitation_probability', at) ?? null,
    gustMps: maxGust(wx, l),
    checkAgain,
  }
}

/** The strongest gust the forecast gives over the window, every 15 minutes; null where it did not say. */
export function maxGust(wx: PlanWx | null, l: ShootLayout): number | null {
  if (wx === null) return null
  let best: number | null = null
  for (let t = l.window.from.getTime(); t <= l.window.to.getTime(); t += 15 * MIN) {
    const g = wx('wind_gusts_10m', new Date(t))
    if (g !== null && (best === null || g > best)) best = g
  }
  return best
}

export interface ConditionChip {
  text: string
  spoken: string
}

const KT = 3600 / 1852

/**
 * Why the plan has no drone card, when it is the wind (src/core/droneSpot.ts
 * droneSpot, kind 'grounded'): the strongest gust over the drone's window at
 * its planned height (at 10 m when the forecast gave no wind aloft), over
 * the drone's published limit.
 */
export interface DroneGrounded {
  gustMps: number
  limitMps: number
  /** The height the gust was worked out at, feet; null: the forecast's 10 m. */
  heightFt: number | null
  droneName: string
}

/**
 * THE ONE CONDITION CHIP: gusts over the packed drone's published limit
 * ("Gusts 31 kt · no drone", the drone card's own verdict, so the chip and
 * the missing card cannot disagree), else gusts of 15 kt or more, else the
 * weather word at the best time. The drone's limit is the maker's, recorded
 * with its source (src/core/kit.ts maxWindMps); with none recorded, nothing
 * is said about flying. A dash where the forecast did not say.
 */
export function conditionChip(wx: PlanWx | null, l: ShootLayout, grounded: DroneGrounded | null, wind: (mps: number) => string): ConditionChip {
  const w = weatherRisk(wx, l, l.window.from)
  if (grounded !== null) {
    const where = grounded.heightFt === null ? 'at 10 m' : `at ${grounded.heightFt} ft`
    return { text: `Gusts ${wind(grounded.gustMps)} · no drone`, spoken: `Gusts to ${wind(grounded.gustMps)} ${where} over the drone's window, over the ${grounded.droneName}'s published limit of ${wind(grounded.limitMps)}: no drone card` }
  }
  const g = w.gustMps
  if (g !== null && g * KT >= 15) return { text: `Gusts ${wind(g)}`, spoken: `Gusts to ${wind(g)} over the window` }
  if (w.risk.tone === 'unknown') return { text: 'Forecast –', spoken: 'The forecast did not say' }
  return { text: w.risk.word, spoken: w.risk.spoken }
}

/**
 * THE PLAN AS A CALENDAR FILE, made on the phone: one event over the shoot
 * (from Arrive to the window's end) with two alarms, at Arrive and
 * SECOND_ALARM_MIN after (4:00 and 4:15 PM on 23 Dec), and the steps and the
 * positions in its notes. No coordinates and no address in it: the spot's
 * name only.
 */
export function planIcs(l: ShootLayout, m: PlanMoment, spotName: string, title: string, lines: readonly string[], stamp: Date, p: LatLon): string {
  const steps = planSteps(l, m, p)
  const start = steps[0]?.at ?? l.window.from
  const end = l.window.to.getTime() > start.getTime() ? l.window.to : new Date(start.getTime() + 60 * MIN)
  const clock = (d: Date) => formatShortClock(d, l.timeZone)
  const notes = [...steps.map((s) => `${clock(s.at)} ${s.title}: ${s.what}${s.settings === null ? '' : ` ${s.settings}.`}`), '', ...lines, '', 'Times and directions are arithmetic for this place and date; the weather is not.']
  return icsCalendar({
    uid: `scoutngo-plan-${l.date}-${m.kind}`,
    stamp,
    start,
    end,
    summary: `${title} · ${spotName}`,
    notes: notes.join('\n'),
    alarms: [
      { afterStartMin: 0, words: `${title}: time to set up` },
      { afterStartMin: SECOND_ALARM_MIN, words: `${title}: ${SECOND_ALARM_MIN} min on, be on the first frame` },
    ],
  })
}

export interface IcsEvent {
  uid: string
  stamp: Date
  start: Date
  end: Date
  summary: string
  notes: string
  /** Each alarm, in whole minutes after the event's start (0: at the start). */
  alarms: readonly { afterStartMin: number; words: string }[]
}

/**
 * ONE EVENT AS A CALENDAR FILE, made on the phone. The plan's (planIcs) and
 * the drone card's (src/core/droneSpot.ts droneIcs) are this one builder. No
 * coordinates and no address go in: the caller passes the spot's name only.
 */
export function icsCalendar(e: IcsEvent): string {
  const alarm = (afterMin: number, words: string) => ['BEGIN:VALARM', `TRIGGER:PT${Math.max(0, Math.round(afterMin))}M`, 'ACTION:DISPLAY', `DESCRIPTION:${icsText(words)}`, 'END:VALARM']
  const out = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ScoutNGo//Plan//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${icsText(e.uid)}`,
    `DTSTAMP:${icsStamp(e.stamp)}`,
    `DTSTART:${icsStamp(e.start)}`,
    `DTEND:${icsStamp(e.end)}`,
    `SUMMARY:${icsText(e.summary)}`,
    `DESCRIPTION:${icsText(e.notes)}`,
    ...e.alarms.flatMap((a) => alarm(a.afterStartMin, a.words)),
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return `${out.map(foldLine).join('\r\n')}\r\n`
}

export const planIcsFilename = (l: ShootLayout) => `scoutngo-plan-${l.date}.ics`

/** The header's day words, "Wed 23". */
export const planDay = (l: ShootLayout) => shortDay(l.date)
