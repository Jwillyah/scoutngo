/*
 * THE MARINE ZONES' ALERTS, ONE LINE EACH (SIMPLE-8d-2c, 6.1): on the Surf
 * page and the Drone page, the words the home's alert sheet leads with
 * ("Gale Watch, Wed 7 PM to Thu 1 PM: south winds 25 to 30 kt, gusts to 40
 * kt", src/core/marineAlerts.ts). Nothing when there is none or none was
 * read: never a line saying the water is clear.
 */
import { marineAlertLines } from '../core/marineAlerts.ts'
import { useMarineAlerts } from '../lib/coastData.ts'
import { windSayFor, type Units } from '../lib/units.ts'
import type { LatLon } from '../core/geo.ts'

export function MarineAlertLines({ at, now, timeZone, units, className }: { at: LatLon | null; now: Date; timeZone: string; units: Pick<Units, 'wind'>; className: string }) {
  const lines = marineAlertLines(useMarineAlerts(at), now, timeZone, windSayFor(units.wind))
  if (lines.length === 0) return null
  return (
    <>
      {lines.map((l) => (
        <span key={l} className={className} data-marine-alert role="note">
          {l}
        </span>
      ))}
    </>
  )
}
