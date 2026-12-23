/*
 * THE FRESHNESS LINE (Batch SIMPLE-8d-2c, 6.3; Jwilly, 22 Dec 10:34 AM):
 * every forecast page says, in the same quiet line in the same place, how old
 * its forecast is and which models made it:
 *
 *   "Updated 40 min ago · ECMWF + HRRR"
 *
 * ONE SELECTOR, src/components/FreshLine.tsx its one drawing. It replaces the
 * Surf page's "Updated 9:12 AM" (src/core/surfDayView.ts updatedLine, from
 * 0cbf08f), which said a clock where this says an age.
 *
 *   the age     when THIS PHONE fetched the answer (weatherStore's
 *               fetchedAt), never a model's run time (SIMPLE-8d-2b, 4,
 *               Jwilly 21 Dec: no run time, no next-update estimate);
 *               unknown -> "Updated —"
 *   the models  only those whose numbers the page holds: the caller passes
 *               the Open-Meteo ids it asked for AND got values back for; an
 *               id this table does not name is left out, never guessed.
 *               Open-Meteo's own pick ("best_match", no models= in the
 *               request) is not named (8d-2e; it was "Open-Meteo best match"), because which
 *               centre's run it chose is not in the answer: naming GFS or
 *               HRRR there would name a model that may not have been used.
 */

const MIN = 60_000
const HOUR = 60 * MIN

/** Open-Meteo model ids to the short names the app already says (src/core/modelSkill.ts, skyFire.ts, windModelsData.ts agree). */
export const FRESH_MODEL_NAME: Readonly<Record<string, string>> = {
  gfs_hrrr: 'HRRR',
  gfs_seamless: 'GFS',
  gfs_global: 'GFS',
  ncep_nbm_conus: 'NBM',
  ecmwf_ifs025: 'ECMWF',
  ecmwf_aifs025_single: 'AIFS',
  icon_seamless: 'ICON',
  gem_seamless: 'GEM',
  ecmwf_wam025: 'ECMWF WAM',
  nws: 'NWS',
  noaa_tides: 'NOAA tides',
}

/**
 * SIMPLE-8d-2d, 6.3: the ids for a wind that came from one service or the
 * other (src/lib/useBriefing.ts WindFrom): Open-Meteo's own pick, or the NWS
 * hourly forecast it falls back to; nothing when which one is not known.
 * Open-Meteo's answer names no model (22 Dec, a live answer's keys: latitude,
 * longitude, generationtime_ms, utc_offset_seconds, timezone,
 * timezone_abbreviation, elevation, hourly_units, hourly), so its pick is
 * not named (8d-2e), never a centre.
 */
export function windModels(from: 'open-meteo' | 'nws' | null | undefined): string[] {
  return from === 'nws' ? ['nws'] : from === 'open-meteo' ? ['best_match'] : []
}

/** "just now", "40 min ago", "3 h ago", "2 days ago". Negative or unknown ages are not said. */
export function ageWords(fetchedAt: Date | null, now: Date): string {
  if (fetchedAt === null || Number.isNaN(fetchedAt.getTime())) return '—'
  const ms = now.getTime() - fetchedAt.getTime()
  if (ms < MIN) return 'just now'
  if (ms < HOUR) return `${Math.floor(ms / MIN)} min ago`
  if (ms < 48 * HOUR) return `${Math.floor(ms / HOUR)} h ago`
  return `${Math.floor(ms / (24 * HOUR))} days ago`
}

/** The models said, in the order given, each once; ids the table does not name are left out. */
export function modelWords(used: readonly string[]): string | null {
  const names: string[] = []
  for (const id of used) {
    const n = FRESH_MODEL_NAME[id]
    if (n !== undefined && !names.includes(n)) names.push(n)
  }
  return names.length === 0 ? null : names.join(' + ')
}

/*
 * SIMPLE-8d-2e (Jwilly, 22 Dec evening): say what the app does, not a
 * service's name. Open-Meteo's own pick ("best_match") is not named at all
 * (which centre it chose is not in its answer); the detail lives in "How we
 * got this". The Weather page says how many of the blend's models answered
 * (src/lib/blendData.ts, state.models), Surf the wave model and the buoy
 * whose reading the page shows.
 */
/** "6 models blended" for the blend's models that answered; one model, its name; none, nothing. */
export function blendWords(models: readonly string[]): string | null {
  if (models.length >= 2) return `${models.length} models blended`
  return models.length === 1 ? modelWords(models) : null
}

/** "wave model + Cape Henry buoy": the marine answer, and the buoy whose reading is on the page; neither, nothing. */
export function surfWords(wave: boolean, buoyName: string | null): string | null {
  const parts = [...(wave ? ['wave model'] : []), ...(buoyName === null || buoyName === '' ? [] : [`${buoyName} buoy`])]
  return parts.length === 0 ? null : parts.join(' + ')
}

/** "Updated 40 min ago · ECMWF + HRRR"; "Updated —" with no fetch time; no " · …" with no source said. `words`, when given, says the source in place of the model names. */
export function freshLine(fetchedAt: Date | null, used: readonly string[], now: Date, words?: string | null): string {
  const models = words !== undefined ? words : modelWords(used)
  return `Updated ${ageWords(fetchedAt, now)}${models === null ? '' : ` · ${models}`}`
}

/**
 * SIMPLE-8d-2d, 6.3: which service the briefing's wind is from, and when this
 * phone fetched it. The NWS fallback when it answered (`nwsAt`, its fetch
 * time), else Open-Meteo when it answered (at `omAt`, the forecast cache's
 * fetch time), else what was kept with the wind already in hand: a failed
 * re-ask keeps the old wind, so it keeps that wind's source and time too.
 */
export function windAnswer(nwsAt: number | null, omAnswered: boolean, omAt: number | null, had: { windFrom?: 'open-meteo' | 'nws' | null; windAt?: number | null } | undefined): { windFrom: 'open-meteo' | 'nws' | null; windAt: number | null } {
  if (nwsAt !== null) return { windFrom: 'nws', windAt: nwsAt }
  if (omAnswered) return { windFrom: 'open-meteo', windAt: omAt }
  return { windFrom: had?.windFrom ?? null, windAt: had?.windAt ?? null }
}
