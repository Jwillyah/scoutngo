import { useEffect, useRef, useSyncExternalStore } from 'react'
import { savedTimeWords } from '../core/offlineForecast.ts'
import { cachedPaintWords } from '../lib/homeSnapshot.ts'
import { formatClock } from '../core/timezone.ts'
import { backOnline, CANT_REACH_WORDS, cantReachSays, lineSays, requestRefresh, useEngineView } from '../lib/freshness.ts'
import { connectivity } from '../lib/connectivity.ts'
import { isInstalled } from '../lib/displayMode.ts'
import { noAnswerRun, onNet } from '../lib/netLog.ts'

const noAnswerNow = () => noAnswerRun()

/*
 * THE ONE LINE ABOUT THE DATA (Batch SIMPLE-5, Section 0.8), at the top of
 * the home, from the one refresh engine (src/lib/freshness.ts engineView):
 *
 *   refreshing  a thin progress line along the top edge, 2 px, seen only when
 *               the refresh takes over 400 ms and faded out when it ends
 *               (Addendum E5, src/styles/home-tiles.css); no words, no layout.
 *               The home's one refresh indicator (F1: no "Refreshing" pill)
 *   failed      "Couldn't refresh · showing 4:02 PM · Retry" (Retry asks
 *               every source again), once, for the whole home: tiles never
 *               say it themselves
 *   offline     "Offline · forecast from 4:02 PM · may have changed" (A4), only when
 *               the phone says offline AND the app's check failed (F1,
 *               src/lib/useOnline.ts useHomeOnline); when the connection comes back
 *               every source is asked again, with no tap
 *
 *   can't reach (SIMPLE-8c, P0 b) in the installed app only, phone online and
 *               the last requests unanswered: "Can't reach the internet from
 *               the app. Check Settings › Cellular › Safari is on. Retry"
 *
 * "showing 4:02 PM" is the time the oldest source that failed last answered;
 * with no answer ever, the line says nothing about a time it does not know.
 */
export function RefreshLine({ online, timeZone, now, cachedAt = null }: { online: boolean; timeZone: string; now: Date; cachedAt?: number | null }) {
  const view = useEngineView()
  const was = useRef(online)
  /* Back online (the app's own check, src/lib/connectivity.ts, not only the browser's event): everything is asked again, the back-off lifted, once in 30 s (src/lib/freshness.ts backOnline). */
  useEffect(() => {
    if (online && !was.current) backOnline()
    was.current = online
  }, [online])
  const noAnswer = useSyncExternalStore(onNet, noAnswerNow, noAnswerNow)
  const says = cantReachSays(
    lineSays(view, online, (d) => formatClock(d, timeZone), (d) => savedTimeWords(d.getTime(), now, timeZone)),
    isInstalled(),
    typeof navigator === 'undefined' || navigator.onLine !== false,
    noAnswer,
  )
  const cantReach = says.kind === 'failed' && says.words === CANT_REACH_WORDS
  return (
    <>
      <span className="homep__progress" data-refreshing={says.kind === 'refreshing' ? '' : undefined} data-engine={view.state} data-oldest-at={view.oldestAt ?? undefined} aria-hidden="true" />
      {says.kind === 'failed' || says.kind === 'offline' ? (
        <p className="homep__alert homep__status" role="status" data-refresh-line={says.kind} data-cant-reach={cantReach ? '' : undefined} title={view.reasons.join(' · ')}>
          <span className="homep__statuswords">{says.words}</span>
          {says.kind === 'failed' ? (
            <>
              {/* The can't-reach words end in a full stop: Retry follows them, no dot between. */}
              {cantReach ? ' ' : ' · '}
              <button
                type="button"
                className="homep__retry"
                /* The explicit action: the home's passive tap leaves it alone (src/lib/freshness.ts tapNudges, EXPLICIT_REFRESH_ATTR). */
                data-explicit-refresh=""
                onClick={(e) => {
                  e.stopPropagation()
                  /* F1: the app's own check looks again too, so a check that failed while the sources answered is not kept. */
                  connectivity.check()
                  requestRefresh()
                }}
              >
                Retry
              </button>
            </>
          ) : null}
        </p>
      ) : cachedAt !== null ? (
        <p className="homep__alert homep__status" role="status" data-refresh-line="cached">
          <span className="homep__statuswords">{cachedPaintWords(cachedAt, now, timeZone)}</span>
        </p>
      ) : null}
    </>
  )
}
