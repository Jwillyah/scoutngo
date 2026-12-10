/*
 * "OUR RECORD", ASKED FOR (SIMPLE-8, 4.2; docs/our-record.md B). One fixed
 * file per region from this app's own host, the same bytes for every phone:
 * no coordinates, no spot, no query string (the region is worked out on the
 * phone, src/lib/sharedSkillData.ts regionFor). Not asked while
 * OUR_RECORD_PAGE is off (src/config/flags.ts): the file is not published yet.
 * A missing or malformed file is null, and the page says "No record yet".
 */
import { validateOurRecord, type OurRecordFile } from '../core/ourRecord.ts'

/* Next to the shared model skill (/skill/v1), if the job is placed there (open question 1). */
export const RECORD_BASE = '/record/v1'
export const recordUrl = (region: string): string => `${RECORD_BASE}/${encodeURIComponent(region)}/latest.json`
const TIMEOUT_MS = 15_000

export async function fetchOurRecord(region: string, fetchImpl: typeof fetch = fetch): Promise<OurRecordFile | null> {
  try {
    const r = await fetchImpl(recordUrl(region), { signal: AbortSignal.timeout(TIMEOUT_MS) })
    return r.ok ? validateOurRecord(await r.json()) : null
  } catch {
    return null
  }
}
