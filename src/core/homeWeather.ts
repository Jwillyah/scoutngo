import { getTimes } from 'suncalc'
import type { SkyIcon } from './homeDay.ts'
import { localDate } from './moonTimes.ts'
import type { RainNow } from './rainNow.ts'
import { formatShortClock, formatShortHour, wallClock } from './timezone.ts'

/*
 * THE HOME'S WEATHER TILE, WORKED OUT (Batch SIMPLE-3, Sections 2.2, 2.5
 * and 1b). Pure: the hours, the clock and the spot in; what the tile draws
 * out. src/components/TileHome.tsx draws it.
 *
 * THE STRIP. The next STRIP_HOURS (48) hours from this one, each a slot of
 * one fixed width (6 on show, the rest a sideways scroll, never squashed:
 * "Now6p7p…" ran together on 23 Nov). The first is "Now"; the first hour of
 * a new day says the day ("Wed") in place of "12a". The sunrise and sunset
 * in the span each get a slot of their own between the hours they fall in,
 * at their own time, the way the Weather page puts them in its hours. Rain
 * is said under the icon only at RAIN_SHOW_PCT (20%) or more: a "10%" on
 * every hour would be noise.
 *
 * THE LINE. One short phrase: the sky in a word, and on a fast-cloud day
 * (src/core/skyWord.ts cloudRange: rows at 20 kt or more swinging 30% or
 * more) "clouds moving fast" after the word for where the range sits, never
 * the "0–100%" the range used to print.
 *
 * THE RAIN STRIP. When it is raining now or rain is due within two hours
 * (src/core/rainNow.ts), the next two hours in 15-minute bars take the
 * line's place, with the rain's own phrase.
 */

export const STRIP_HOURS = 48
export const RAIN_SHOW_PCT = 20
const HOUR = 3_600_000

/**
 * SIMPLE-8c, 0 (decided 11 Dec): ONE threshold for saying a rain chance,
 * RAIN_SHOW_PCT, everywhere: the home strip, the Weather page's hours, its
 * 7-day rows and the storm outlook's rain line. Before, the home said a dry
 * hour's chance from 20%, the Weather page from 10%, so the page showed
 * hours the home did not. A chance (0..1) under it says nothing; null (the
 * forecast did not say) says nothing. Returns the whole percent to print.
 */
export function rainChanceShown(chance: number | null): number | null {
  if (chance === null || !Number.isFinite(chance) || chance * 100 < RAIN_SHOW_PCT) return null
  return Math.round(chance * 100)
}

export interface StripSlot {
  kind: 'hour' | 'sun'
  /** The hour's start, or the sunrise or sunset itself, ms. */
  at: number
  /** The first hour of a day after today's: its weekday is its label. */
  dayBreak: boolean
  icon: SkyIcon | null
  tC: number | null
  /** The chance of rain, %, only when RAIN_SHOW_PCT or more; else null. */
  rainPct: number | null
  /** SIMPLE-8d-1d 4: the Now slot while the sky word or the radar says rain ("Rain", no chance). */
  rainNow?: boolean
  sun: 'sunrise' | 'sunset' | null
}

export interface StripIn {
  now: Date
  timeZone: string
  lat: number
  lon: number
  /** The hour's sky, temperature and chance of rain (%), read at `t` (the hour's half past, or now for the first); `mm`, the forecast's rain in the hour starting at `slotAt` (SIMPLE-8b). */
  hour: (t: Date, first: boolean, slotAt: number) => { icon: SkyIcon | null; tC: number | null; rainPct: number | null; mm?: number | null }
  hours?: number
  /** SIMPLE-8, 4.8: the nowcast's quarter hours (src/core/rainNow.ts bars: start ms, mm), so an hour it says rains shows rain. */
  nowcast?: readonly { from: number; mm: number | null }[] | null
  /** SIMPLE-8d-2i, 9: the nowcast says it is raining at the spot now (src/core/rainNow.ts state 'raining'): the Now slot says "Rain", never a chance. */
  rainingNow?: boolean
}

/**
 * SIMPLE-8, 4.8: the rain row's bars to draw: only the wet quarter hours,
 * each its slot (0..n-1) and height as a share of the wettest. A dry quarter
 * drew a 1.5 px stub, and a row of them read as a stray dashed line under the
 * tile; now a dry quarter is empty space.
 */
export function rainBarsDrawn(bars: readonly { from: number; mm: number | null }[]): { slot: number; from: number; share: number }[] {
  const top = Math.max(0.5, ...bars.map((b) => b.mm ?? 0))
  return bars.flatMap((b, slot) => (b.mm === null || !(b.mm > 0) ? [] : [{ slot, from: b.from, share: Math.max(WET_BAR_MIN_SHARE, b.mm / top) }]))
}

/**
 * SIMPLE-8, 4.8: does the nowcast put rain in the hour starting at
 * `hourStart`. 9 Dec at 8:15 AM the card said "Rain in 39 min · from 8:55 AM"
 * while the strip's 9a showed a plain cloud and no chance: the strip read the
 * hourly forecast only.
 */
export function nowcastWetHour(bars: readonly { from: number; mm: number | null }[] | null | undefined, hourStart: number): boolean {
  return (bars ?? []).some((b) => b.mm !== null && b.mm > 0 && b.from >= hourStart && b.from < hourStart + HOUR)
}

/*
 * SIMPLE-8b (decided 10 Dec): EACH hour that has rain shows its own rain icon
 * and its chance, not only the hour the nowcast reaches. Before, an hour got
 * the rain icon only when the nowcast (the next two hours of radar) put rain
 * in it; a later hour the forecast rained in kept its cloud, with a "60%"
 * under it or nothing. An hour has rain when the nowcast puts rain in it, the
 * forecast's own sky for it is wet (drizzle, rain, snow, a storm: its icon is
 * already that one), or the forecast puts RAIN_HOUR_MM or more in it. Its
 * chance is said whatever it is (the forecast's own number, never one made up);
 * a dry hour says its chance only from the screen's own floor (the home's
 * RAIN_SHOW_PCT) and otherwise nothing, never a dash.
 */
export const RAIN_HOUR_MM = 0.1
const WET_ICONS: ReadonlySet<SkyIcon> = new Set<SkyIcon>(['drizzle', 'rain', 'snow', 'storm'])

/** One hour's rain as a strip draws it: its icon (the rain icon when it has rain and its own sky is not already wet), its chance (%) or null, and whether it has rain. */
export function rainHour(i: { icon: SkyIcon | null; pct: number | null; mm: number | null; nowcastWet: boolean; now?: boolean }, showFromPct: number = RAIN_SHOW_PCT): { icon: SkyIcon | null; pct: number | null; wet: boolean; rainingNow: boolean } {
  const skyWet = i.icon !== null && WET_ICONS.has(i.icon)
  const wet = i.nowcastWet || skyWet || (i.mm !== null && Number.isFinite(i.mm) && i.mm >= RAIN_HOUR_MM)
  const pctOk = i.pct !== null && Number.isFinite(i.pct)
  /*
   * SIMPLE-8d-1d 4 (found 14 Dec, 6): "Now 35%" under "Light rain now". In the
   * Now slot the sky word (the station's report, the satellite) and the
   * radar's nowcast are what is seen: when either says rain, Now says "Rain",
   * never the model's chance of it.
   */
  if (i.now === true && (i.nowcastWet || skyWet)) return { icon: skyWet ? i.icon : 'rain', pct: null, wet: true, rainingNow: true }
  return {
    icon: wet && !skyWet ? 'rain' : i.icon,
    pct: pctOk && (wet || (i.pct as number) >= showFromPct) ? Math.round(i.pct as number) : null,
    wet,
    rainingNow: false,
  }
}

/** What a strip's rain line says under an hour: "Rain" in the Now slot while it rains, else the chance, else nothing. */
export const rainCellWords = (r: { pct: number | null; rainingNow?: boolean }): string => (r.rainingNow === true ? 'Rain' : r.pct === null ? '' : `${r.pct}%`)

const weekday = (at: Date, timeZone: string) => new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short' }).format(at)

/**
 * SIMPLE-8b, 1.12: when an hour slot reads the forecast: now for the first
 * slot, else the hour's half past. The home's strip and the Weather page's
 * read the one rain series (the briefing's precipitation_probability) at this
 * time, so the two say one chance for one hour (10 Dec: the home's 10a 9%,
 * the page's 33%, the page reading the six-model blend's).
 */
export const stripReadAt = (slotAt: number, now: Date, first: boolean): Date => (first ? now : new Date(slotAt + HOUR / 2))

/** The highest chance (0..1) among `hours` from `from` to the end of `day` (the venue's date); null when none was said. */
export function restOfDayChance(hours: readonly { at: number; chance: number | null }[], from: number, day: string, timeZone: string): number | null {
  const said = hours.filter((h): h is { at: number; chance: number } => h.at >= from && h.chance !== null && Number.isFinite(h.chance) && localDate(new Date(h.at), timeZone) === day)
  return said.length === 0 ? null : Math.max(...said.map((h) => h.chance))
}

/** The strip's slots: the hours from this one on, the sunrises and sunsets among them in time order. */
export function weatherStrip(i: StripIn): StripSlot[] {
  const n = i.hours ?? STRIP_HOURS
  const start = Math.floor(i.now.getTime() / HOUR) * HOUR
  const end = start + n * HOUR
  const hours: StripSlot[] = Array.from({ length: n }, (_, k) => {
    const at = start + k * HOUR
    const first = k === 0
    const v = i.hour(stripReadAt(at, i.now, first), first, at)
    const wall = wallClock(new Date(at), i.timeZone)
    /* SIMPLE-8, 4.8: an hour the nowcast says rains shows rain, and the forecast's own chance whatever it is (never a number made up for it). SIMPLE-8b: so does every later hour the forecast rains in (rainHour). */
    /* Now is the observed sky's (the one sky word and the radar's nowcast), never the forecast's amount over it. */
    const r = rainHour({ icon: v.icon, pct: v.rainPct, mm: first ? null : (v.mm ?? null), nowcastWet: nowcastWetHour(i.nowcast, at) || (first && i.rainingNow === true), now: first })
    return {
      kind: 'hour',
      at,
      dayBreak: !first && wall !== null && wall.hour === 0,
      icon: r.icon,
      tC: v.tC,
      rainPct: r.pct,
      ...(r.rainingNow ? { rainNow: true } : {}),
      sun: null,
    }
  })
  const suns: StripSlot[] = []
  for (let d = -1; d <= Math.ceil(n / 24) + 1; d += 1) {
    const t = getTimes(new Date(start + d * 86_400_000 + 12 * HOUR), i.lat, i.lon)
    for (const [kind, e] of [['sunrise', t.sunrise], ['sunset', t.sunset]] as const) {
      if (!(e instanceof Date) || Number.isNaN(e.getTime())) continue
      const ms = e.getTime()
      if (ms <= i.now.getTime() || ms >= end || suns.some((s) => Math.abs(s.at - ms) < HOUR)) continue
      suns.push({ kind: 'sun', at: ms, dayBreak: false, icon: null, tC: null, rainPct: null, sun: kind })
    }
  }
  return [...hours, ...suns].sort((a, b) => a.at - b.at || (a.kind === 'hour' ? -1 : 1))
}

/** What a slot says on top: "Now" for the first shown, the weekday at a day break, the hour ("5p"), or a sunrise or sunset's own time ("4:49p"). */
export function slotLabel(s: StripSlot, first: boolean, timeZone: string): string {
  if (s.kind === 'sun') return formatShortClock(new Date(s.at), timeZone)
  if (first) return 'Now'
  if (s.dayBreak) return weekday(new Date(s.at), timeZone)
  return formatShortHour(new Date(s.at), timeZone)
}

/** The slots still to show at `now`: a kept strip's passed hours dropped, so the first is this hour. */
export function stripFrom(slots: readonly StripSlot[], now: Date): StripSlot[] {
  const start = Math.floor(now.getTime() / HOUR) * HOUR
  return slots.filter((s) => (s.kind === 'hour' ? s.at >= start : s.at > now.getTime()))
}

/** How many light bars stand in for the hours while the forecast is on its way: the strip's six on screen, and one under the fade. */
export const STRIP_WAIT_SLOTS = 7

/**
 * What the strip shows (SIMPLE-4). Never an empty strip: bars while the
 * forecast is on its way, the hours once it answered, and words when it
 * answered with none.
 */
export function stripState(waiting: boolean, slots: number): 'loading' | 'hours' | 'none' {
  if (slots > 0) return 'hours'
  return waiting ? 'loading' : 'none'
}

/* ------------------------------------------------------------- the line */

/** "Partly cloudy · clouds moving fast" on a fast-cloud day; else the sky's one word. Null when neither is known. */
export function skyPhrase(word: string | null, fast: { lo: number; hi: number } | null): string | null {
  if (fast === null) return word
  const mid = (fast.lo + fast.hi) / 2
  const where = mid < 25 ? 'Mostly clear' : mid > 75 ? 'Mostly cloudy' : 'Partly cloudy'
  return `${where} · clouds moving fast`
}

/* ------------------------------------------------------------- the rain strip */

/*
 * SIMPLE-8b, 1.12 (10 Dec 8:47 AM: a blue dashed mark before "Rain starts
 * ~10:15 AM", after 4.8 took the dry stubs out). The bars run two hours from
 * now; rain due in 75 min is two light quarters at the right end of the 64 px
 * strip, each drawn at the 1.5 px floor: a dash, not a picture of rain. The
 * bars now come with the line only while it rains, or with a wet quarter in
 * the first RAIN_BARS_AHEAD_MS; rain due later is said in words alone. A wet
 * quarter drawn is at least WET_BAR_MIN_SHARE of the box tall.
 */
export const RAIN_BARS_AHEAD_MS = HOUR
export const WET_BAR_MIN_SHARE = 0.3

/** The 2-hour rain strip goes with the line when it is raining now or rain is due within RAIN_BARS_AHEAD_MS. */
export function rainStripShown(r: RainNow | null, now: Date): boolean {
  if (r === null) return false
  if (r.state === 'raining') return true
  if (r.state === 'starting' && r.startsAt !== null && r.startsAt.getTime() - now.getTime() <= RAIN_BARS_AHEAD_MS) return true
  return r.bars.some((b) => b.mm !== null && b.mm > 0 && b.from.getTime() < now.getTime() + RAIN_BARS_AHEAD_MS)
}

/* ------------------------------------------------------------- the sky tile's cloud band */

/** The cover in a word for the Sky tile's band: "overcast", "cloudy", "some cloud", "little cloud". */
export function coverWord(pct: number): string {
  return pct >= 88 ? 'overcast' : pct >= 60 ? 'cloudy' : pct >= 25 ? 'some cloud' : 'little cloud'
}

/**
 * The Sky tile's band (Home_Visual): the cloud now and, by the event, the
 * first hour it changes: "overcast now · clears 4p" (60% or more now, an
 * hour under 40% later), "little cloud now · clouds 4p" (under 40% now, an
 * hour at 70% or more later). `later` are the hours from now to the event.
 * Null without the cover now.
 */
export function cloudBandWords(nowPct: number | null, later: readonly { at: Date; pct: number | null }[], timeZone: string): string | null {
  return cloudBand(nowPct, later, timeZone)?.words ?? null
}

/**
 * The band with the time its turn names (Batch SIMPLE-5, Section 0.9): a held
 * band is shown against now (bandNow), so "clears 2p" is never said at 4:24.
 */
export function cloudBand(nowPct: number | null, later: readonly { at: Date; pct: number | null }[], timeZone: string, seen?: string | null): { words: string; head: string; turnAt: number | null } | null {
  if (nowPct === null || !Number.isFinite(nowPct)) return null
  /* S2.9.1: given what was SEEN (bandHeadSeen), only that may say now; null: nothing seen, nothing said. */
  if (seen === null) return null
  const head = `${seen ?? coverWord(nowPct)} now`
  /* A turn is said only when the model's now agrees with the seen word's side (cloudy side clears, light side clouds over). */
  const heavy = seen === undefined ? nowPct >= 60 : seen === 'overcast' || seen === 'cloudy'
  const light = seen === undefined ? nowPct < 40 : !heavy && seen !== 'some cloud'
  const turn = heavy && nowPct >= 60 ? later.find((h) => h.pct !== null && h.pct < 40) : light && nowPct < 40 ? later.find((h) => h.pct !== null && h.pct >= 70) : undefined
  if (turn === undefined) return { words: head, head, turnAt: null }
  return { words: `${head} · ${nowPct >= 60 ? 'clears' : 'clouds'} ${formatShortHour(turn.at, timeZone)}`, head, turnAt: turn.at.getTime() }
}

/*
 * "NOW" IS SEEN, NEVER MODELLED (Batch SIMPLE-7, S2.9.1; 7 Dec 4:44 PM near
 * Norfolk: the Sky tile's chip said "overcast now" under a mostly blue sky
 * with a few spreading contrails). The band's head came from the model's
 * total cloud_cover at this hour (cloudBand's nowPct), and the model's
 * total counts thin cirrus as cover. The rule is A1/H13's (src/core/skyFace.ts
 * nowSky): now is said from a station report under NOW_STATION_MS (45 min)
 * or a satellite frame under NOW_SAT_MS; a model's cloud % alone never says
 * now, so with neither the band says nothing. High cloud only (the station
 * sees nothing under its ceilometer, or the satellite sees cold cloud, while
 * the model has no low or mid deck) is "thin high cloud", never "overcast".
 */
export const THIN_HIGH_WORD = 'thin high cloud'
/** Under this, per cent, the model's low and mid layers are no deck: what is up there is high cloud. */
export const NO_DECK_PCT = 25
const SEEN_STATION: Record<string, string> = { Overcast: 'overcast', 'Mostly cloudy': 'cloudy', 'Partly cloudy': 'some cloud', 'Few clouds': 'little cloud', 'High cloud': THIN_HIGH_WORD }
export function bandHeadSeen(
  now: { word: string | null; from: 'station' | 'satellite' | 'forecast' | null },
  model: { low: number | null; mid: number | null; high: number | null } | null,
): string | null {
  if (now.word === null || (now.from !== 'station' && now.from !== 'satellite')) return null
  const noDeck = model !== null && (model.low ?? 0) < NO_DECK_PCT && (model.mid ?? 0) < NO_DECK_PCT
  const highUp = model !== null && (model.high ?? 0) >= NO_DECK_PCT
  if (now.from === 'station') {
    /* The ceilometer reaches 12,000 ft: a clear report under high cloud the model has is thin high cloud. */
    if (now.word === 'Clear') return noDeck && highUp ? THIN_HIGH_WORD : 'little cloud'
    return SEEN_STATION[now.word] ?? null
  }
  /* Infrared sees cold cloud, and thin cirrus and contrails are cold: with no deck under them they are thin high cloud. */
  if (now.word === 'No mid or high cloud') return 'no high cloud'
  if (noDeck) return THIN_HIGH_WORD
  return now.word === 'Cloud overhead' ? 'cloud overhead' : 'some cloud'
}

/**
 * A band as it may be said NOW: its turn only while that time is still to come,
 * and nothing when it was worked out (`madeAt`) over BAND_NOW_MS ago.
 * `turnAt` undefined is a band kept by an older build with no time beside it: its
 * head only, since whether its time has passed cannot be known.
 */
export const BAND_NOW_MS = 30 * 60_000
export function bandNow(band: string | null | undefined, turnAt: number | null | undefined, now: number, madeAt: number = now): string | null {
  if (band == null) return null
  /* "overcast now" worked out more than BAND_NOW_MS ago is not now: nothing, rather than an old "now". */
  if (now - madeAt > BAND_NOW_MS) return null
  const head = band.split(' · ')[0]
  if (turnAt === null) return band
  if (turnAt === undefined || turnAt <= now) return head
  return band
}
