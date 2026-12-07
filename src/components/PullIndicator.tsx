import { PULL_CLEAR_PX, pullIndicatorBox, type PullState } from '../core/pullGesture.ts'
import { formatClock } from '../core/timezone.ts'

/*
 * The pull's one indicator (Batch SIMPLE-6, H5): a small spinner in the gap
 * the sliding page opens above the content, turning with the pull, spinning
 * while the refresh runs; then, if every source answered, "Updated 4:18 PM"
 * for a second. Its box is the gap less PULL_CLEAR_PX at each end, and it
 * clips: nothing it draws can reach a tile (src/core/pullGesture.ts
 * pullIndicatorBox). Nothing in the settle back or at rest.
 */
export function PullIndicator({ pull, timeZone }: { pull: PullState; timeZone: string }) {
  const { phase, offset, updatedAt } = pull
  if (phase === 'idle' || phase === 'settling') return null
  const box = pullIndicatorBox(offset)
  const gap = box.top * 2 + box.size
  return (
    <div className="homep__pullind" data-pull-phase={phase} style={{ top: `calc(var(--safe-top, 0px) + ${PULL_CLEAR_PX}px)`, height: `${Math.max(0, gap - 2 * PULL_CLEAR_PX)}px` }}>
      {phase === 'updated' && updatedAt !== null ? (
        <p className="homep__updated" role="status">
          Updated {formatClock(new Date(updatedAt), timeZone)}
        </p>
      ) : (
        <svg
          className="homep__spinner"
          viewBox="0 0 24 24"
          width={box.size}
          height={box.size}
          aria-hidden="true"
          style={{ opacity: phase === 'refreshing' ? 1 : box.opacity, transform: phase === 'refreshing' ? undefined : `rotate(${box.turn}deg)` }}
        >
          <path d="M12 3a9 9 0 1 1-8.5 6" />
          <path d="M3.5 3.5v5.5h5.5" />
        </svg>
      )}
    </div>
  )
}
