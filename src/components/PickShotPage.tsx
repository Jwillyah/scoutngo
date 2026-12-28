import { useCallback, useEffect, useMemo, useState } from 'react'
import type { DayWx } from '../core/daySheet.ts'
import { shiftDate } from '../core/daySheet.ts'
import { kitAskDue, kitSummary, type KitState } from '../core/kitPick.ts'
import { localDate } from '../core/moonTimes.ts'
import { customMoment, momentChips, shortDay, suggestMoments, SUGGEST_COUNT, type Suggestion } from '../core/shotMoments.ts'
import { momentDate, type PlanMoment } from '../core/shootPlan.ts'
import { deviceTimeZone, zoneForScreen } from '../core/timezone.ts'
import type { AirspaceAtPoint } from '../core/airspaceCard.ts'
import type { PlanGround } from '../core/planGround.ts'
import { shotAim } from '../core/seeItFirst.ts'
import { dayWxOf, fetchDayForecast, type DayForecast } from '../lib/daySheetData.ts'
import { useSkyGlassNow } from '../lib/useSkyGlassNow.ts'
import { coastFacing } from '../lib/coast.ts'
import { oceanFacing } from '../lib/waterNear.ts'
import { KitSheet } from './KitSheet.tsx'
import { LineupSheet } from './LineupSheet.tsx'
import { SeeItFirstSheet } from './SeeItFirstSheet.tsx'
import { PageShell } from './PageShell.tsx'
import { SkyGlass } from './SkyGlass.tsx'
import '../styles/weather-glass.css'
import '../styles/surf-glass.css'
import '../styles/shoot-plan.css'
import '../styles/lineup-scout.css'

/*
 * PICK THE SHOT (PLAN A SHOOT v2, 2, board PS_Pick; patch plan2-12). The
 * spot, "What's the shot": the moments code suggests for the next 7 days,
 * ranked (src/core/shotMoments.ts), each with its day, time, direction, why
 * and weather risk word; Other time · Line-up · See it first; the kit at the
 * bottom with Edit. A row picked is the plan's moment (src/core/shootPlan.ts),
 * shown in the chips above "Plan this ›", and that is what the map is handed.
 * Nothing here is "now": before a pick there is no moment, and a pick
 * replaces whatever was there.
 *
 * The Day sheet's own look (src/components/DaySheetPage.tsx): the drawn sky,
 * the glass cards. Line-up and See it first (sections 5 and 6, patch
 * plan2-56) open their sheets: src/components/LineupSheet.tsx, whose row
 * tapped is the plan's moment, and src/components/SeeItFirstSheet.tsx.
 */
export interface PickSpot {
  name: string
  lat: number
  lon: number
}

interface Props {
  spot: PickSpot
  /** The ocean's facing at the spot (src/lib/waterNear.ts oceanFacing); null inland or unknown. Absent: looked up here, as the home does. */
  facing?: number | null
  /** The day picked on the Day sheet: its moments lead and Other time opens on it. */
  focusDate?: string | null
  kit: KitState
  onKit: (next: KitState) => void
  /** "Import a kit file": the file's text; what was done, in words. */
  onImportKit: (text: string) => string
  /** Whether the kit was asked for on this phone before (src/lib/kitAsked.ts). */
  kitAsked: boolean
  onKitAsked: () => void
  /** PLAN_V2_BY_HAND (src/config/flags.ts): Other time's "Set up by hand ›", the old setup wizard. Absent: no such button. */
  onByHand?: () => void
  /** "Plan this ›": the picked moment becomes the plan's. */
  onPlan: (moment: PlanMoment) => void
  onBack: () => void
  /** A moment already picked (coming back to the page). */
  picked?: PlanMoment | null
  /** For tests: the clock, and the forecast in place of asking for it. */
  clock?: () => Date
  wx?: DayWx | null
  /** For tests: the beach for Line-up, and the air for See it first, in place of reading the map tiles and the baked data. */
  ground?: PlanGround | 'unavailable'
  air?: AirspaceAtPoint | null
}

type Sheet = null | 'kit' | 'kit-ask' | 'other' | 'lineup' | 'scout'

export function PickShotPage({ spot, facing: facingIn, focusDate = null, kit, onKit, onImportKit, kitAsked, onKitAsked, onPlan, onBack, onByHand, picked: pickedIn = null, clock, wx: wxIn, ground: groundIn, air: airIn }: Props) {
  const nowOf = useCallback(() => (clock === undefined ? new Date() : clock()), [clock])
  const [now] = useState<Date>(nowOf)
  const tz = useMemo(() => zoneForScreen(spot.lat, spot.lon, deviceTimeZone()), [spot.lat, spot.lon])
  const [picked, setPicked] = useState<PlanMoment | null>(pickedIn)
  const [sheet, setSheet] = useState<Sheet>(null)
  const [more, setMore] = useState(false)
  const [got, setGot] = useState<DayForecast | null>(null)
  useEffect(() => {
    if (wxIn !== undefined) return
    let live = true
    void fetchDayForecast({ lat: spot.lat, lon: spot.lon }).then((f) => {
      if (live) setGot(f)
    })
    return () => {
      live = false
    }
  }, [spot.lat, spot.lon, wxIn])
  const [looked, setLooked] = useState<{ key: string; facing: number | null } | null>(null)
  const spotKey = `${spot.lat},${spot.lon}`
  useEffect(() => {
    if (facingIn !== undefined) return
    let live = true
    void coastFacing({ lat: spot.lat, lon: spot.lon }).then((c) => {
      if (live) setLooked({ key: `${spot.lat},${spot.lon}`, facing: oceanFacing(c) })
    })
    return () => {
      live = false
    }
  }, [spot.lat, spot.lon, facingIn])
  const facing = facingIn !== undefined ? facingIn : looked !== null && looked.key === spotKey ? looked.facing : null
  const wx: DayWx | null = wxIn !== undefined ? wxIn : got === null ? null : dayWxOf(got.hourly)

  const list = useMemo(() => suggestMoments({ now, lat: spot.lat, lon: spot.lon, timeZone: tz, facing, wx, focusDate }), [now, spot.lat, spot.lon, tz, facing, wx, focusDate])
  const shown = more ? list : list.slice(0, SUGGEST_COUNT)
  const chips = picked === null ? [] : momentChips(picked, spot.lat, spot.lon)
  const summary = kitSummary(kit)
  const scene = useSkyGlassNow(spot, now, null, null, null)
  const ground = scene.band === 'golden' ? 'golden' : scene.band === 'day' ? 'day' : 'night'
  const same = (s: Suggestion) => picked !== null && picked.kind === s.moment.kind && picked.at === s.moment.at

  const planIt = () => {
    if (picked === null) return
    if (kitAskDue(kit, kitAsked)) {
      setSheet('kit-ask')
      return
    }
    onPlan(picked)
  }
  const closeKit = () => {
    const wasAsk = sheet === 'kit-ask'
    setSheet(null)
    if (!kitAsked) onKitAsked()
    if (wasAsk && picked !== null) onPlan(picked)
  }

  return (
    <PageShell
      kind="pshot wglass"
      title="Pick the shot"
      sub={`${spot.name} · ${focusDate === null ? 'next 7 days' : `from ${shortDay(focusDate)}`}`}
      ground={ground}
      backdrop={<SkyGlass scene={scene} />}
      onBack={sheet !== null ? () => setSheet(null) : onBack}
      how={<HowWePick />}
      footNote="Saved on this phone"
    >
      <div className="pshot" data-pick-shot data-focus={focusDate ?? ''} data-picked={picked === null ? '' : momentDate(picked)}>
        <section className="wglass__card sglass__card pshot__card" aria-label="What's the shot">
          <p className="wglass__label sglass__label">What's the shot</p>
          <ul className="pshot__list">
            {shown.map((s) => (
              <li key={`${s.moment.kind}${s.moment.at}`}>
                <button type="button" className={`pshot__row${same(s) ? ' pshot__row--on' : ''}`} aria-pressed={same(s)} data-moment={s.moment.kind} data-day={localDate(new Date(s.moment.at), tz)} onClick={() => setPicked(s.moment)}>
                  <span className="pshot__top">
                    <b className="pshot__title">{s.title}</b>
                    <span className={`pshot__risk pshot__risk--${s.risk.tone}`} aria-label={`Weather: ${s.risk.spoken}`}>
                      {s.risk.word}
                    </span>
                  </span>
                  <span className="pshot__when num">
                    {s.day} · {s.time} · {s.dir}
                    {s.litPct === null ? '' : ` · ${Math.round(s.litPct * 10) / 10}% lit`}
                  </span>
                  <span className="pshot__why">{s.why}</span>
                </button>
              </li>
            ))}
          </ul>
          {list.length > SUGGEST_COUNT ? (
            <button type="button" className="pshot__more" onClick={() => setMore(!more)}>
              {more ? 'Fewer' : `All ${list.length} moments`}
            </button>
          ) : null}
        </section>

        <div className="pshot__buttons">
          <button type="button" className="pshot__btn" data-other-time onClick={() => setSheet('other')}>
            Other time
          </button>
          <button type="button" className="pshot__btn" data-lineup onClick={() => setSheet('lineup')}>
            Line-up
          </button>
          <button type="button" className="pshot__btn" data-see-first onClick={() => setSheet('scout')}>
            See it first
          </button>
        </div>

        {chips.length === 0 ? (
          <p className="sglass__small pshot__hint">Pick a moment to plan it.</p>
        ) : (
          <ul className="pshot__chips" aria-label="The plan's moment" data-chips>
            {chips.map((c) => (
              <li key={c.kind + c.at} className="pshot__chip num" data-chip={c.kind} data-chip-day={localDate(new Date(c.at), tz)}>
                {c.text}
              </li>
            ))}
          </ul>
        )}
        <button type="button" className="pshot__btn pshot__btn--primary" data-plan-it disabled={picked === null} onClick={planIt}>
          Plan this ›
        </button>

        <section className="wglass__card sglass__card pshot__kit" aria-label="Your kit" data-kit-summary>
          <div className="pshot__kitline">
            <p className="wglass__label sglass__label">Your kit</p>
            <button type="button" className="pshot__edit" data-kit-edit onClick={() => setSheet('kit')}>
              Edit
            </button>
          </div>
          <p className="pshot__kittext">{summary.line}</p>
          {summary.style === null ? null : <p className="sglass__small">How you shoot: {summary.style}</p>}
        </section>
      </div>

      {sheet === 'kit' || sheet === 'kit-ask' ? (
        <KitSheet state={kit} onChange={onKit} onImport={onImportKit} onClose={closeKit} intro={sheet === 'kit-ask' ? 'The plan picks a lens for each spot. Add yours once; it stays on this phone.' : null} />
      ) : null}
      {sheet === 'other' ? (
        <OtherTime
          today={localDate(now, tz)}
          date={focusDate ?? (picked === null ? localDate(now, tz) : momentDate(picked))}
          onPick={(date, time) => {
            const m = customMoment(date, time, tz)
            if (m !== null) setPicked(m)
            setSheet(null)
          }}
          onClose={() => setSheet(null)}
          onByHand={onByHand}
        />
      ) : null}
      {sheet === 'lineup' ? (
        <LineupSheet
          spot={spot}
          facing={facing}
          timeZone={tz}
          now={now}
          onPick={(m) => setPicked(m)}
          onClose={() => setSheet(null)}
          ground={groundIn}
        />
      ) : null}
      {sheet === 'scout' ? <SeeItFirstSheet spot={spot} aim={shotAim(picked, spot) ?? facing} onClose={() => setSheet(null)} air={airIn} /> : null}
    </PageShell>
  )
}

function OtherTime({ today, date: start, onPick, onClose, onByHand }: { today: string; date: string; onPick: (date: string, time: string) => void; onClose: () => void; onByHand?: () => void }) {
  const [date, setDate] = useState(start < today ? today : start)
  const [time, setTime] = useState('17:00')
  return (
    <div className="kitsheet" role="dialog" aria-label="Other time" data-other-sheet>
      <div className="kitsheet__panel">
        <div className="kitsheet__head">
          <p className="kitsheet__title">Other time</p>
          <button type="button" className="kitsheet__done" onClick={onClose}>
            Cancel
          </button>
        </div>
        <div className="kitsheet__body">
          <label className="kitsheet__field">
            <span className="kitsheet__fl">Day</span>
            <input className="kitsheet__input" type="date" value={date} min={today} max={shiftDate(today, 365)} onChange={(e) => setDate(e.target.value === '' ? today : e.target.value)} />
          </label>
          <label className="kitsheet__field">
            <span className="kitsheet__fl">Time</span>
            <input className="kitsheet__input" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
          <button type="button" className="kitsheet__pill kitsheet__pill--primary" data-use-time onClick={() => onPick(date, time)}>
            Use this time
          </button>
          {onByHand === undefined ? null : (
            <button type="button" className="kitsheet__pill" data-by-hand onClick={onByHand}>
              Set up place and window by hand ›
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function HowWePick() {
  return (
    <>
      <p>Every moment is worked out on this phone from the date and the spot: the sun's rise, set and golden hour (the sun 6° up), last and first light (the sun 6° down), and the moon's rise and set with how much of it is lit.</p>
      <p>A full moon here is 95% lit or more, rising within 90 minutes of sunset or setting within 90 minutes of sunrise. "Over the ocean" means the rise or set is within 60° of the way the beach faces.</p>
      <p>The weather word is the hourly forecast at that time: Rain at a 40% chance or more, Overcast at 90% cloud, Clouds at 60%, Windy at 15 kt, Fair otherwise. A dash means the forecast did not say (past 7 days, or no forecast yet). Ranked full moons first, then sunsets, sunrises and golden hours, the weather next, sooner first.</p>
      <p>Times are on the spot's own clock.</p>
    </>
  )
}
