import { useState } from 'react'
import { lastPlansBackup, plansNudge } from '../lib/backup.ts'
import { backUpPlans, mergePlans, readPlansFile, restoreWords } from '../lib/planKeep.ts'
import { dayWords } from '../lib/savedWords.ts'
import type { Spot } from '../lib/spots.ts'

export interface PlansKeep {
  /** The saved plans (the saved spots), as App holds them. */
  spots: Spot[]
  /** The merged list after a restore. */
  onSpots: (next: Spot[]) => void
}

const readLast = (): Date | null => {
  try {
    return lastPlansBackup(localStorage)
  } catch {
    return null
  }
}

/*
 * SETTINGS › PLANS (SIMPLE-8b 1.5, 2): Back up plans, one .json through the
 * share sheet (src/lib/planKeep.ts backUpPlans), and Restore, which merges:
 * one plan per id, the newer save winning. Their cloud, not ours; nothing here
 * talks to a server. Rows as the rest of Settings.
 */
export function PlansSection({ spots, onSpots }: PlansKeep) {
  const [note, setNote] = useState<string | null>(null)
  const [last, setLast] = useState<Date | null>(readLast)
  const n = spots.length
  /* Read once when Settings opens: the nudge's words, if it is due. */
  const [nudge] = useState<string | null>(() => {
    try {
      return plansNudge(localStorage, Date.now())
    } catch {
      return null
    }
  })

  const backUp = () => {
    void backUpPlans(spots).then((r) => {
      if (r === 'cancelled') return
      setLast(readLast())
      setNote(r === 'shared' ? `${n} ${n === 1 ? 'plan' : 'plans'} backed up.` : `${n} ${n === 1 ? 'plan' : 'plans'} saved as a file. Keep it somewhere off this phone.`)
    })
  }

  const restore = async (file: File | undefined) => {
    if (file === undefined) return
    const read = readPlansFile(await file.text().catch(() => ''))
    if (!read.ok) {
      setNote(read.reason)
      return
    }
    const merged = mergePlans(spots, read.spots)
    onSpots(merged.spots)
    setNote(restoreWords(merged, read.skipped))
  }

  return (
    <>
      <button type="button" className="set2__row set2__row--tap" data-plans-backup onClick={backUp} disabled={n === 0}>
        <span className="set2__text">
          <span className="set2__label">Back up plans</span>
          <span className="set2__sub">{nudge ?? (n === 0 ? 'No plans saved yet' : `${n} ${n === 1 ? 'plan' : 'plans'} · one file, through the share sheet`)}</span>
        </span>
        <span className="set2__value">{last === null ? 'Never' : `Last ${dayWords(last.toISOString())}`}</span>
        <span className="set2__chev" aria-hidden="true">›</span>
      </button>
      <label className="set2__row set2__row--tap kept__restore" data-plans-restore>
        <span className="set2__text">
          <span className="set2__label">Restore plans</span>
          <span className="set2__sub">Adds the plans in a backup file; keeps yours</span>
        </span>
        <span className="set2__chev" aria-hidden="true">›</span>
        <input type="file" accept=".json,application/json" className="kept__file" aria-label="Restore plans from a file" onChange={(e) => {
          void restore(e.target.files?.[0])
          e.target.value = ''
        }} />
      </label>
      {note === null ? null : (
        <p className="set2__note" role="status">
          {note}
        </p>
      )}
    </>
  )
}
