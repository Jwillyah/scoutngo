/*
 * THE PLAN MAP'S AUDIT-ONLY ROWS (SIMPLE-8d-1c, 2; batch-simple8d-shoot-trim.md
 * "Hide for launch"). The Map panel's Weather row (Off · Rain · Wind · Clouds ·
 * Tide), Hazards with its "What is mapped here" link, Light map, the Skyline
 * tool and the separate Sun arc and Moon path rows (the one "Sun and moon
 * lines" switch stays) are hidden from everyone. They are not deleted: the
 * surface, map layers, what-leaves and gesture audits drive them, so the
 * audits' browsers turn them back on with this key, as they do STILL_KEY
 * (scripts/gate/playwright.mjs, scripts/cdp.mjs). Nothing in the app writes
 * it and there is no setting for it; a phone that never had it set sees the
 * trimmed panel.
 */
export const PLAN_AUDIT_ROWS_KEY = 'scoutngo.planAuditRows.v1'

/** The Map panel row ids shown only with the audit key: Hazards, Light map, Sun arc, Moon path. */
export const AUDIT_ONLY_ROWS: readonly string[] = ['hazards', 'lightmap', 'sun', 'moon']

/** True only where the audits set the key; false for every phone, and wherever storage throws. */
export function planAuditRows(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(PLAN_AUDIT_ROWS_KEY) === 'on'
  } catch {
    return false
  }
}
