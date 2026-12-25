/*
 * THE SURF HOME'S BUOY AND CAMS TILES (POLISH-3 1). The Surf-only home drew
 * Weather, Surf, Tide and Wind and left its third row empty. Two tiles fill
 * it, each from what the Surf page already reads (one source for each fact):
 *
 *   Buoy   the buoy card's lead, the sea heading for this beach
 *          (src/core/buoyCard.ts, the section 0 selector): its height,
 *          period and direction; "≈ X ft at this beach" (src/core/spotSkill.ts
 *          buoyFaceFt at the read's facing and factor, the Surf page's number);
 *          the wind chop blowing out to sea as its own line; and the verdict
 *          against the forecast (src/lib/surfGlass.ts buoyVsForecastNow) only
 *          when the card says the buoy speaks for this beach.
 *   Cams   the nearest two surf cams that face the water, free ones first,
 *          each a link out to its owner's page.
 *
 * Pure: words and picks only. A part the reading does not give is left out,
 * never filled in.
 */
import { buoyCard, chopLine, type BuoyCardIn } from './buoyCard.ts'
import { compassPoint } from './field.ts'
import type { CamAt } from './camPick.ts'

export interface HomeBuoyIn extends BuoyCardIn {
  /** The buoy's place, as the Surf page's tile names it ("Cape Henry"). */
  name: string
}

export interface HomeBuoyWords {
  /** "Cape Henry". */
  name: string
  /** "2.6 ft". */
  value: string
  /** "12 s ESE": the period and where it comes from, what the reading gave; null when it gave neither. */
  detail: string | null
  /** "≈ 3.1 ft at this beach"; null when it cannot be set against the beach. */
  here: string | null
  /** "+ 5.6 ft wind chop, blowing out to sea"; null when there is none. */
  chop: string | null
  /** "matches the forecast", …; null unless the buoy speaks for this beach and a forecast range is known. */
  verdict: string | null
}

export function homeBuoyWords(b: HomeBuoyIn, facingDeg: number | null, faceFt: number | null, verdict: string | null): HomeBuoyWords {
  const card = buoyCard(b, facingDeg)
  const lead = card.lead
  return {
    name: b.name,
    value: `${lead.ft.toFixed(1)} ft`,
    detail: [lead.periodS === null || !Number.isFinite(lead.periodS) ? null : `${Math.round(lead.periodS)} s`, lead.fromDeg === null || !Number.isFinite(lead.fromDeg) ? null : compassPoint(lead.fromDeg)].filter((x) => x !== null).join(' ') || null,
    here: faceFt === null || !Number.isFinite(faceFt) ? null : `≈ ${faceFt.toFixed(1)} ft at this beach`,
    chop: card.chop === null ? null : chopLine(card.chop),
    verdict: card.speaks ? verdict : null,
  }
}

/** How many cams the tile lists. */
export const HOME_CAMS = 2

/** The nearest cams that face the water (their facing worked from the sea), free before paid, then the nearest. */
export function homeCams(list: readonly CamAt[], n = HOME_CAMS): CamAt[] {
  return list
    .filter((c) => c.cam.facingIs === 'sea' && c.cam.facing !== null && Number.isFinite(c.cam.facing))
    .sort((a, b) => Number(a.cam.access === 'paid') - Number(b.cam.access === 'paid') || a.km - b.km)
    .slice(0, n)
}
