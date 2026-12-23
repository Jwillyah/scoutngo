import { useState } from 'react'
import { freshLine } from '../core/freshLine.ts'
import { formatClock } from '../core/timezone.ts'

/** What a forecast page knows of its forecast: when this phone fetched it (ms or a Date; null not known), the model ids it holds numbers from, and, when the page says its source in words (src/core/freshLine.ts blendWords, surfWords), those words. */
export interface Fresh {
  fetchedAt: number | Date | null
  models: readonly string[]
  words?: string | null
  now: Date
  /** The spot's zone, for the exact time a tap shows. */
  timeZone?: string
}

/*
 * THE FRESHNESS LINE (SIMPLE-8d-2c, 6.3): "Updated 40 min ago · 6 models
 * blended", src/core/freshLine.ts's words, drawn once, here, and placed by
 * PageShell (its `fresh` prop) at the end of every forecast page's scroll,
 * before the safety line: the same quiet line in the same place on every
 * page. SIMPLE-8d-2e: a tap shows the exact time ("Updated 4:52 PM"), a
 * second tap the age again.
 */
export function FreshLine({ fresh }: { fresh: Fresh }) {
  const [exact, setExact] = useState(false)
  const at = fresh.fetchedAt === null ? null : fresh.fetchedAt instanceof Date ? fresh.fetchedAt : new Date(fresh.fetchedAt)
  const line = freshLine(at, fresh.models, fresh.now, fresh.words)
  const canExact = at !== null && fresh.timeZone !== undefined
  const shown = exact && canExact ? line.replace(/^Updated [^·]*?(?= ·|$)/, `Updated ${formatClock(at, fresh.timeZone as string)}`) : line
  return (
    <p className="freshline" data-fresh>
      {canExact ? (
        <button type="button" className="freshline__tap" onClick={() => setExact((e) => !e)} aria-pressed={exact}>
          {shown}
        </button>
      ) : (
        shown
      )}
    </p>
  )
}
