/*
 * "IMPORT A KIT FILE" (PLAN A SHOOT v2, 1; patch plan2-12). A JSON file
 * chosen on the phone, read on the phone. Two shapes: a ScoutNGo file with a
 * kit in it (Settings' backup, Kit's export), read by the same reader as
 * Restore (src/lib/scoutFile.ts readScoutFile), or a bare kit profile
 * ({ bodies, lenses, drones }), revived by the same code that revives the
 * stored kit, so a broken entry is dropped exactly as it would be on reload.
 * Nothing is sent anywhere, and nothing about the file is kept but the kit.
 */
import { readScoutFile, type FileKit } from './scoutFile.ts'
import { defaultSelection, reviveKitProfile } from './kitSelection.ts'
import { kitIsEmpty } from '../core/kit.ts'

export type KitFileResult = { ok: true; kit: FileKit } | { ok: false; reason: string }

export function readKitFile(text: string): KitFileResult {
  const scout = readScoutFile(text)
  if (scout.ok && scout.file.kit !== null) return { ok: true, kit: scout.file.kit }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, reason: 'That file is not valid JSON.' }
  }
  if (typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { lenses?: unknown }).lenses)) {
    const profile = reviveKitProfile(parsed)
    if (!kitIsEmpty(profile)) return { ok: true, kit: { profile, selection: defaultSelection(profile), shelved: [] } }
  }
  return { ok: false, reason: 'No kit in that file.' }
}
