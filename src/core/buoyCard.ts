/*
 * THE BUOY CARD, ONE SELECTOR (POLISH-3 0; 25 Dec 11:15, Sandbridge). The
 * Cape Henry card led with "5.9 ft · 5 s NW": 44099's whole sea, most of it
 * a 5.6 ft, 5 s wind sea from the NW blowing out to sea, while the swell that
 * reached the beach was 2.6 ft at 12 s from the ESE (NDBC 44099 .spec, 15:26
 * UTC: SwH 0.8 m SwP 11.8 s SwD ESE, WWH 1.7 m WWP 5.0 s WWD NW). Its verdict
 * said "smaller than forecast" under a 3–4 ft headline the beach matched.
 *
 * The beach number itself never counted that chop: src/core/surfTransform.ts
 * seaFaceFt gives a part 118° off the beach almost nothing. What was wrong is
 * what the card said, and that it judged the forecast with a buoy whose sea
 * mostly heads away from this beach. So:
 *
 *   lead     the parts moving toward the beach (from within LEAD_WITHIN_DEG
 *            of its facing), the biggest first: the reading the card leads
 *            with. No split from the buoy, or no facing: its whole sea.
 *   chop     a wind sea blowing out to sea (from further than
 *            LEAD_WITHIN_DEG off the facing), said as its own line
 *   speaks   the buoy speaks for this beach only when at least ANCHOR_REACH
 *            of its sea's energy heads for it (src/core/surfAnchor.ts, the
 *            rule the buoy anchor already holds to): only then does the card
 *            set it against the forecast. 25 Dec: 0.17, no verdict.
 */
import { ANCHOR_REACH } from './surfAnchor.ts'
import { angleApart } from './coastFacing.ts'
import { buoySeaParts, seaReach, type BuoySplitIn } from './surfTransform.ts'

const FT = 3.28084
export const LEAD_WITHIN_DEG = 90

export interface BuoyCardIn {
  waveM: number
  periodS: number | null
  fromDeg: number | null
  split?: BuoySplitIn | null
}

export interface BuoyCardPart {
  ft: number
  periodS: number | null
  fromDeg: number | null
}

export interface BuoyCard {
  /** What the card leads with: the sea heading for this beach. */
  lead: BuoyCardPart
  /** A wind sea blowing out to sea, said as its own line; null when there is none. */
  chop: BuoyCardPart | null
  /** The buoy's sea speaks for this beach: the card may set it against the forecast. */
  speaks: boolean
}

export function buoyCard(b: BuoyCardIn, facingDeg: number | null): BuoyCard {
  const whole: BuoyCardPart = { ft: b.waveM * FT, periodS: b.periodS, fromDeg: b.fromDeg }
  const reach = seaReach(buoySeaParts(b), facingDeg)
  const speaks = facingDeg === null || (reach !== null && reach >= ANCHOR_REACH)
  const s = b.split ?? null
  if (facingDeg === null || s === null) return { lead: whole, chop: null, speaks }
  const parts = buoySeaParts(b)
    .map((p, i) => ({ ...p, wind: i === 1 }))
    .filter((p): p is { heightM: number; periodS: number | null; fromDeg: number; wind: boolean } => p.heightM !== null && p.heightM > 0 && p.fromDeg !== null)
  const toward = parts.filter((p) => angleApart(p.fromDeg, facingDeg) <= LEAD_WITHIN_DEG).sort((a, c) => c.heightM - a.heightM)
  const away = parts.filter((p) => p.wind && angleApart(p.fromDeg, facingDeg) > LEAD_WITHIN_DEG)
  const ofPart = (p: { heightM: number; periodS: number | null; fromDeg: number }): BuoyCardPart => ({ ft: p.heightM * FT, periodS: p.periodS, fromDeg: p.fromDeg })
  return { lead: toward[0] === undefined ? whole : ofPart(toward[0]), chop: away[0] === undefined ? null : ofPart(away[0]), speaks }
}

/** The chop line: "+ 5.6 ft wind chop, blowing out to sea". */
export const chopLine = (c: BuoyCardPart): string => `+ ${c.ft.toFixed(1)} ft wind chop, blowing out to sea`
