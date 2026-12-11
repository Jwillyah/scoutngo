/*
 * KEEP SAVED PLANS SAFE WITHOUT US HOLDING ANYTHING (SIMPLE-8b 1.5).
 *
 * Plans stay on this phone only; the risk is losing them. So, with what the
 * phone and the person already own, and nothing on a server of ours:
 *
 *   1. the first saved plan asks the browser to keep this site's storage
 *      (navigator.storage.persist), and, once and only in a browser tab, says
 *      "Add ScoutNGo to your Home Screen so your plans stay put." (Safari
 *      clears a site's storage after 7 days of use without a visit; the
 *      installed app is exempt);
 *   2. Settings › Plans › Back up plans: one .json ScoutNGo file
 *      (src/lib/scoutFile.ts, schema-versioned) through the share sheet, or a
 *      download where the browser cannot share a file; Restore merges it back,
 *      one plan per id, the newer save winning;
 *   3. the plan as a link, after the # (src/lib/planShare.ts);
 *   4. the plan in the person's own calendar, the share link in its notes
 *      (src/core/shootIcs.ts);
 *   5. the quiet nudge, "5 plans only on this phone · Back up"
 *      (src/lib/backup.ts plansNudge).
 *
 * A "plan" is a saved spot (src/lib/spots.ts): a venue, its window, the kit
 * and the positions, under a name. The file and the link carry exactly that.
 */
import { shootDayIcs } from '../core/shootIcs.ts'
import { askToPersist, markPlansBackedUp } from './backup.ts'
import { isInstalled } from './displayMode.ts'
import { saveText } from './saveText.ts'
import { buildScoutFile, readScoutFile, scoutFilename } from './scoutFile.ts'
import { mergeSpots, type Spot } from './spots.ts'
import { resolveWindow } from './venue.ts'

export const HOME_SCREEN_HINT = 'Add ScoutNGo to your Home Screen so your plans stay put.'
export const HOME_SCREEN_HINT_KEY = 'scoutngo.plans.homeScreenHint.v1'

type Store = Pick<Storage, 'getItem' | 'setItem'>

/**
 * After a plan is saved: the home-screen line, the first time only and never
 * in the installed app; null otherwise. The first time also asks the browser to
 * keep the storage (inside the tap, where Chrome is likelier to agree).
 */
export function afterPlanSaved(
  store: Store | null = typeof localStorage === 'undefined' ? null : localStorage,
  installed: boolean = isInstalled(),
  persist: () => unknown = askToPersist,
): string | null {
  if (store === null) return null
  try {
    if (store.getItem(HOME_SCREEN_HINT_KEY) !== null) return null
    store.setItem(HOME_SCREEN_HINT_KEY, new Date().toISOString())
  } catch {
    /* No storage: nothing kept to lose, and no line. */
    return null
  }
  void Promise.resolve(persist()).catch(() => undefined)
  return installed ? null : HOME_SCREEN_HINT
}

/* ------------------------------------------------------ back up and restore */

/** The plans as one ScoutNGo file's text: the same format every export writes. */
export function plansFileText(spots: Spot[], now: Date = new Date()): string {
  return JSON.stringify(buildScoutFile({ spots }, now), null, 2)
}

export type PlansRead = { ok: true; spots: Spot[]; skipped: number } | { ok: false; reason: string }

/** The plans in a file the person picked: a plans backup, a full backup, a spots export or one plan. */
export function readPlansFile(text: string): PlansRead {
  const read = readScoutFile(text)
  if (!read.ok) return read
  const spots = [...read.file.spots, ...(read.file.plan === null ? [] : [read.file.plan])]
  if (spots.length === 0) return { ok: false, reason: 'That file has no plans in it.' }
  return { ok: true, spots, skipped: read.file.skippedSpots }
}

export interface PlansMerge {
  spots: Spot[]
  added: number
  updated: number
  /** Plans in the file that were older than (or the same as) the one here: left as they were. */
  kept: number
}

/**
 * Restore merges, never replaces: a plan whose id is new is added; one whose
 * id is here already is taken only when the file's save is newer. Then the
 * usual collapse of one place searched two ways (src/lib/spots.ts mergeSpots).
 */
export function mergePlans(existing: Spot[], incoming: Spot[]): PlansMerge {
  const here = new Map(existing.map((s) => [s.id, s]))
  const taken = new Map<string, Spot>()
  let added = 0
  let updated = 0
  let kept = 0
  for (const s of incoming) {
    const mine = taken.get(s.id) ?? here.get(s.id)
    if (mine === undefined) {
      added += 1
      taken.set(s.id, s)
    } else if (Date.parse(s.savedAt) > Date.parse(mine.savedAt)) {
      if (!taken.has(s.id)) updated += 1
      taken.set(s.id, s)
    } else {
      kept += 1
    }
  }
  return { spots: mergeSpots(existing, [...taken.values()]), added, updated, kept }
}

/** What a restore did, in one line. */
export function restoreWords(m: PlansMerge, skipped = 0): string {
  const parts = [`${m.added} added`, ...(m.updated > 0 ? [`${m.updated} updated`] : []), ...(m.kept > 0 ? [`${m.kept} already here`] : [])]
  return `Plans restored: ${parts.join(', ')}${skipped > 0 ? `; ${skipped} unreadable, left out` : ''}.`
}

type ShareNav = { share?: (d: ShareData) => Promise<void>; canShare?: (d: ShareData) => boolean }

/**
 * THE SHARE SHEET (Files, iCloud Drive, Google Drive, AirDrop, mail): their
 * cloud, not ours. Where the browser cannot share a file it is downloaded.
 * Remembered as backed up only when it went.
 */
export async function backUpPlans(
  spots: Spot[],
  nav: ShareNav = typeof navigator === 'undefined' ? {} : (navigator as ShareNav),
  save: (text: string, name: string) => void = (text, name) => saveText(text, 'application/json', name),
  store: Pick<Storage, 'setItem'> | null = typeof localStorage === 'undefined' ? null : localStorage,
  now: Date = new Date(),
): Promise<'shared' | 'saved' | 'cancelled'> {
  const name = scoutFilename('plans', now)
  const text = plansFileText(spots, now)
  try {
    const file = new File([text], name, { type: 'application/json' })
    if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] }) === true) {
      await nav.share({ files: [file], title: 'ScoutNGo plans' })
      if (store !== null) markPlansBackedUp(store, now)
      return 'shared'
    }
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') return 'cancelled'
  }
  save(text, name)
  if (store !== null) markPlansBackedUp(store, now)
  return 'saved'
}

/* ------------------------------------------------------------ the calendar */

/**
 * The plan in the person's own calendar: the shoot day's .ics (the window,
 * golden hour, the end of civil twilight, each with an alarm), with the share
 * link in its notes so opening the event opens the plan. Null when the plan
 * has no window yet (no date, or the time zone table is not in).
 */
export function planIcs(spot: Spot, link: string | null, now: Date = new Date()): { text: string; filename: string } | null {
  const w = resolveWindow(spot.venue)
  if (w === null) return null
  const text = shootDayIcs({
    name: spot.name,
    lat: w.lat,
    lon: w.lon,
    start: w.start,
    end: w.end,
    stamp: now,
    uid: `scoutngo-${w.lat.toFixed(5)}-${w.lon.toFixed(5)}-${w.start.toISOString()}`,
    link,
  })
  return { text, filename: `scoutngo-shoot-${w.start.toISOString().slice(0, 10)}.ics` }
}
