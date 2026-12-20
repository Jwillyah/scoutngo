/*
 * "OUR RECORD" (SIMPLE-8, 4.2; docs/our-record.md B): how our forecasts did,
 * a section per feature, from the region's daily file (src/core/ourRecord.ts).
 * NOT REACHABLE YET (src/config/flags.ts OUR_RECORD_PAGE): the job that
 * writes the file and the page's place in the app are Jwilly's decisions
 * (docs/our-record.md, open questions 1 and 3). With no file, it says so.
 */
import { recordView, type DayMark, type OurRecordFile } from '../core/ourRecord.ts'
import { Page } from './Page.tsx'
import { publicPlaceName } from '../core/placeWords.ts'

const MARK_WORD: Record<Exclude<DayMark, null>, string> = { hit: 'called right', near: 'within one step', miss: 'missed' }

/** `file`: the region's record; null when there is none (not published, or it didn't load). */
export function OurRecordPage({ file, onClose }: { file: OurRecordFile | null; onClose: () => void }) {
  const sections = recordView(file)
  return (
    <Page title="Our record" className="setpage set2 rec" back onClose={onClose}>
      {file === null ? (
        <p className="set2__note rec__none" data-record-none>
          No record yet. Each day, once it starts, our forecasts at a few chosen spots are checked against what stations, buoys and tide gauges measured, and the hits and the misses are shown here.
        </p>
      ) : (
        <p className="set2__note" data-record-window>
          {file.window.days} days to {file.window.to} · {file.spots.map(publicPlaceName).join(', ')}
        </p>
      )}
      {file === null
        ? null
        : sections.map((s) => (
            <section key={s.id} className="set2__sec" aria-label={s.title} data-record-section={s.id}>
              <p className="set2__title">{s.title}</p>
              <div className="set2__card rec__card">
                <p className="rec__line">{s.line}</p>
                {s.days.length === 0 ? null : (
                  <p className="rec__strip" aria-label={`Last ${s.days.length} days`}>
                    {s.days.map((d, i) => (
                      <span key={i} className={`rec__day rec__day--${d ?? 'none'}`} title={d === null ? 'not scored' : MARK_WORD[d]} />
                    ))}
                  </p>
                )}
                {s.misses.map((m) => (
                  <p key={m} className="rec__miss">
                    {m}
                  </p>
                ))}
              </div>
            </section>
          ))}
    </Page>
  )
}
