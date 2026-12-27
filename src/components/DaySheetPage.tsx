import { useCallback, useEffect, useMemo, useState } from 'react'
import { daySheet, dayWords, fullMoonRows, lightSpans, shiftDate, warningsLine, type BandKind, type DayHour, type DaySheet } from '../core/daySheet.ts'
import { formatClock, formatShortClock, zoneForScreen, deviceTimeZone } from '../core/timezone.ts'
import { venueClock } from '../lib/forecast.ts'
import { DAY_REFRESH_MS, dayWxOf, fetchDayForecast, type DayForecast } from '../lib/daySheetData.ts'
import { renderSheet, shareSheet, type SheetPicture } from '../lib/daySheetImage.ts'
import { formatWind, windIn, windUnitLabel, type Units } from '../lib/units.ts'
import { useSkyGlassNow } from '../lib/useSkyGlassNow.ts'
import { PageShell } from './PageShell.tsx'
import { SkyGlass } from './SkyGlass.tsx'
import '../styles/weather-glass.css'
import '../styles/surf-glass.css'
import '../styles/daysheet.css'
import { publicPlaceName } from '../core/placeWords.ts'

/*
 * THE DAY SHEET (Batch SIMPLE-3, Section 4; board Day_Sheet.png): Menu › Plan
 * a shoot opens this, for the spot you are at and today. A strip of the sun's
 * height over the day on its bands, an hour a row from first light to last
 * light, one warnings line, then Share as image and Add positions ›, which is
 * the planner, unchanged. Every number is src/core/daySheet.ts; this draws.
 *
 * POLISH-3 5, the new look: the Surf and Weather pages' glass, not a style of
 * its own. The drawn sky behind (src/components/SkyGlass.tsx, the sky now at
 * the spot), the grey glass cards (.wglass__card), their small caps labels
 * (.wglass__label) and second lines (.sglass__small); daysheet.css keeps only
 * what is the sheet's own (the strip, the bands, the hour grid).
 *
 * FOG IS A SEAM, `fogAt`: where fog risk is high in the hour starting at an
 * instant (null where it was not worked out). Not given, no fog mark.
 */
export interface DaySpot {
  id: string
  name: string
  lat: number
  lon: number
}

interface Props {
  /** The spot the sheet opens on (the app's current one). */
  here: DaySpot
  /** Other saved spots, for the picker at the top. */
  spots?: readonly DaySpot[]
  units: Units
  onBack: () => void
  /**
   * "Add positions ›": the planner, asked for by this tap (src/lib/planner.ts
   * askPlanner), handed the day and spot on the sheet (PLAN A SHOOT v2: the 22
   * Dec test picked Wed 23 here and the map opened on Tue 22; App opens Pick
   * the shot on this day, src/config/flags.ts PLAN_SHOOT_V2).
   */
  onAddPositions: (day: { date: string; spot: DaySpot }) => void
  /** Fog risk by hour for a spot; see the header. */
  fogAt?: (spot: DaySpot, hourStart: Date) => boolean | null
  /** For tests: the clock. */
  clock?: () => Date
}

const BAND_WORD: Record<BandKind, string> = { golden: 'golden', side: 'side', top: 'top', color: 'color', blue: 'blue' }

function Arrow({ travel }: { travel: number }) {
  return (
    <svg className="dsheet__arrow" viewBox="0 0 24 24" aria-hidden="true" style={{ transform: `rotate(${Math.round(travel)}deg)` }}>
      <path d="M12 3v17M5.5 9.5 12 3l6.5 6.5" />
    </svg>
  )
}

const degrees = (n: number): string => `${n < 0 ? '−' : ''}${Math.abs(Math.round(n))}°`

function Strip({ sheet, tz }: { sheet: DaySheet; tz: string }) {
  if (sheet.span === null) return null
  const W = 342
  const x0 = 12
  const x1 = W - 12
  const from = sheet.span.from.getTime()
  const span = sheet.span.to.getTime() - from
  const X = (t: number) => x0 + ((t - from) / span) * (x1 - x0)
  const base = 70
  const Y = (a: number) => base - (Math.max(0, a) / sheet.maxAltitude) * 50
  const path = sheet.curve.map((c, i) => `${i === 0 ? 'M' : 'L'}${X(c.t).toFixed(1)} ${Y(c.altitude).toFixed(1)}`).join(' ')
  const e = sheet.edges
  const mark = (d: Date | null, text: string, anchor: 'start' | 'middle' | 'end') => (d === null ? null : (
    <text x={Math.min(x1, Math.max(x0, X(d.getTime())))} y={100} textAnchor={anchor} className="dsheet__tick">{text}</text>
  ))
  return (
    <svg className="dsheet__strip" viewBox={`0 0 ${W} 112`} role="img" aria-label="The sun's height over the day, on its light bands" data-strip>
      <path d={path} className="dsheet__curve" />
      {sheet.bands.map((b) => (
        <rect key={`${b.band}${b.from}`} x={X(b.from)} y={76} width={Math.max(1, X(b.to) - X(b.from))} height={10} className={`dsheet__band dsheet__band--${b.band}`} />
      ))}
      {sheet.nowAt === null ? null : (
        <g data-now>
          <line x1={X(sheet.nowAt)} x2={X(sheet.nowAt)} y1={8} y2={90} className="dsheet__now" />
          <text x={X(sheet.nowAt) + 4} y={16} className="dsheet__nowword">now</text>
        </g>
      )}
      {mark(e.sunrise, `rise ${formatShortClock(e.sunrise ?? new Date(0), tz)}`, 'start')}
      {e.noon === null ? null : mark(e.noon.at, `noon ${Math.round(e.noon.altitude)}°`, 'middle')}
      {mark(e.sunset, `set ${formatShortClock(e.sunset ?? new Date(0), tz)}`, 'end')}
    </svg>
  )
}

export function DaySheetPage({ here, spots = [], units, onBack, onAddPositions, fogAt, clock }: Props) {
  const nowOf = useCallback(() => (clock === undefined ? new Date() : clock()), [clock])
  const [now, setNow] = useState<Date>(nowOf)
  const [spot, setSpot] = useState<DaySpot>(here)
  const tz = useMemo(() => zoneForScreen(spot.lat, spot.lon, deviceTimeZone()), [spot.lat, spot.lon])
  const today = venueClock(now, tz).date
  const [picked, setPicked] = useState<string | null>(null)
  const date = picked ?? today
  /* The forecast with the spot it was asked for, so a new spot never shows the last one's. */
  const [got, setGot] = useState<{ key: string; forecast: DayForecast | null } | null>(null)
  const spotKey = `${spot.lat},${spot.lon}`
  const forecast = got !== null && got.key === spotKey ? got.forecast : null
  const looked = got !== null && got.key === spotKey
  const [picture, setPicture] = useState<{ url: string; blob: Blob } | null>(null)
  const [shareNote, setShareNote] = useState<string | null>(null)

  /* The clock for the highlighted hour and the now line. */
  useEffect(() => {
    const id = window.setInterval(() => setNow(nowOf()), 60_000)
    return () => window.clearInterval(id)
  }, [nowOf])

  /* The forecast: on open, on a new spot, and every 30 minutes while open. */
  useEffect(() => {
    let cancelled = false
    const key = `${spot.lat},${spot.lon}`
    const load = () => {
      void fetchDayForecast({ lat: spot.lat, lon: spot.lon }).then((f) => {
        if (cancelled) return
        /* A failed refresh keeps the last answer, with its age. */
        setGot((prev) => (f === null && prev !== null && prev.key === key ? prev : { key, forecast: f }))
      })
    }
    load()
    const id = window.setInterval(load, DAY_REFRESH_MS)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [spot.lat, spot.lon])

  useEffect(
    () => () => {
      if (picture !== null) URL.revokeObjectURL(picture.url)
    },
    [picture],
  )

  const sheet = useMemo(
    () =>
      daySheet({
        date,
        lat: spot.lat,
        lon: spot.lon,
        timeZone: tz,
        now,
        wx: forecast === null ? null : dayWxOf(forecast.hourly),
        fogAt: fogAt === undefined ? undefined : (h) => fogAt(spot, h),
        windWords: (mps) => formatWind(mps, units.wind),
      }),
    [date, spot, tz, now, forecast, fogAt, units.wind],
  )
  const warning = warningsLine(sheet, forecast !== null)
  const age = forecast === null ? null : `${forecast.stale ? 'from' : 'updated'} ${formatClock(new Date(forecast.fetchedAt), tz)}`
  /* The sky behind, the Weather page's engine (src/lib/useSkyGlassNow.ts): the sun and moon now, the forecast's cloud this hour. */
  const coverNow = forecast === null ? null : dayWxOf(forecast.hourly)('cloud_cover', now)
  const scene = useSkyGlassNow(spot, now, null, coverNow === null ? null : { low: coverNow, mid: null, high: null }, null)
  const ground = scene.band === 'golden' ? 'golden' : scene.band === 'day' ? 'day' : 'night'
  const sub = `${spot.name} · ${dayWords(date)}`
  const last = shiftDate(today, 6)
  const unit = windUnitLabel(units.wind)

  const windCell = (r: DayHour): string => {
    const v = windIn(r.windMps, units.wind)
    return v === null ? '—' : `${Math.round(v)}${r.windFrom === null ? '' : ` ${r.windFrom}`}`
  }
  const pct = (v: number | null): string => (v === null ? '—' : `${Math.round(v)}%`)
  /* POLISH-3 5: the hour's light, its short form (the merged card above says it whole). */
  const shortLight = (r: DayHour): string => r.word.split(',')[0]
  const lightCell = (r: DayHour): string => `${shortLight(r)}${r.fog ? ' · fog' : ''}`
  const spans = lightSpans(sheet.rows, tz)
  const moon = fullMoonRows(date, spot.lat, spot.lon, tz)
  const sunCell = (r: DayHour): string => degrees(r.altitude)

  const share = async () => {
    setShareNote(null)
    const pic: SheetPicture = {
      title: 'Day sheet',
      /* SIMPLE-8d-1d, 5.4: the picture leaves the phone, so never a house number. */
      sub: `${publicPlaceName(spot.name)} · ${dayWords(date)}`,
      head: ['Time', 'Sun', 'Light', 'Cloud', `Wind ${unit}`, 'Rain'],
      rows: sheet.rows.map((r) => ({ cells: [r.label, sunCell(r), lightCell(r), pct(r.cloud), windCell(r), pct(r.rain)], current: r.current, band: r.band })),
      warning,
      age,
    }
    const blob = await renderSheet(pic)
    if (blob === null) {
      setShareNote("The picture didn't draw on this phone")
      return
    }
    const result = await shareSheet(blob, `day-sheet-${date}.png`)
    if (result === 'show') setPicture({ url: URL.createObjectURL(blob), blob })
  }

  return (
    <PageShell kind="dsheet wglass" title="Day sheet" sub={sub} ground={ground} backdrop={<SkyGlass scene={scene} />} onBack={picture === null ? onBack : () => setPicture(null)} how={<HowWeGotThis />} footNote="Works offline · saved on this phone">
      <div className="dsheet">
        <div className="dsheet__pick">
          <label className="dsheet__field">
            <span className="dsheet__fl">Spot</span>
            <select
              className="dsheet__ctl"
              value={spot.id}
              onChange={(e) => {
                const all = [here, ...spots]
                setSpot(all.find((s) => s.id === e.target.value) ?? here)
              }}
            >
              {[here, ...spots.filter((s) => s.id !== here.id)].map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="dsheet__field">
            <span className="dsheet__fl">Day</span>
            <input className="dsheet__ctl" type="date" value={date} min={today} max={last} onChange={(e) => setPicked(e.target.value === '' ? null : e.target.value)} />
          </label>
        </div>
        <p className="sglass__small dsheet__age" data-age>
          {age === null ? (looked ? 'The forecast did not say' : 'Getting the forecast…') : age} · auto every 30 min
        </p>
        {sheet.rows.length === 0 ? (
          <p className="wglass__card sglass__words dsheet__none">The sun has no first or last light here on this day.</p>
        ) : (
          <>
            <section className="wglass__card sglass__card dsheet__chart" aria-label="The sun over the day">
              <p className="wglass__label sglass__label">The sun · light bands</p>
              <Strip sheet={sheet} tz={tz} />
              <ul className="dsheet__legend" aria-label="Light bands">
                {(['golden', 'side', 'top', 'color', 'blue'] as const).map((b) => (
                  <li key={b}>
                    <span className={`dsheet__swatch dsheet__band--${b}`} aria-hidden="true" /> {BAND_WORD[b]}
                  </li>
                ))}
              </ul>
            </section>
            {/* POLISH-3 5: what the light does for the shot, identical hours merged. */}
            {spans.length === 0 ? null : (
              <section className="wglass__card sglass__card dsheet__spans" aria-label="The light for the shot" data-light-spans>
                <p className="wglass__label sglass__label">The light for the shot</p>
                {spans.map((x) => (
                  <p key={x.from.getTime()} className="dsheet__span">
                    <b className="num">{x.label}</b> · {x.words}
                  </p>
                ))}
              </section>
            )}
            {/* POLISH-3 5: on a full-moon day, its rise and set with direction and % lit. */}
            {moon.length === 0 ? null : (
              <section className="wglass__card sglass__card dsheet__spans" aria-label="Full moon" data-full-moon>
                <p className="wglass__label sglass__label">Full moon</p>
                {moon.map((m) => (
                  <p key={m.kind} className="dsheet__span" data-moon={m.kind}>
                    <b>{m.kind === 'rise' ? 'Moonrise' : 'Moonset'}</b> <span className="num">{formatShortClock(m.at, tz)}</span> · {m.dir} · {m.litPct}% lit
                  </p>
                ))}
              </section>
            )}
            <section className="wglass__card dsheet__table" aria-label="The day by the hour">
              <p className="wglass__label sglass__label dsheet__tlabel">By the hour</p>
              <div className="dsheet__row dsheet__row--head" aria-hidden="true">
                <span>Time</span>
                <span>Sun</span>
                <span>Light</span>
                <span>Cloud</span>
                <span>Wind {unit}</span>
                <span>Rain</span>
              </div>
              {sheet.rows.map((r) => (
                <div key={r.start.getTime()} className={`dsheet__row${r.current ? ' dsheet__row--now' : ''}`} data-hour={r.label} aria-current={r.current ? 'time' : undefined}>
                  <b className="dsheet__t">{r.label}</b>
                  <span className="dsheet__sun num">
                    <Arrow travel={r.travel} />
                    {sunCell(r)}
                  </span>
                  <span className="dsheet__light">
                    <span className="dsheet__lw">
                      {r.band === null ? null : <i className={`dsheet__dot dsheet__band--${r.band}`} aria-hidden="true" />}
                      <span data-light>{shortLight(r)}</span>
                    </span>
                    {r.fog ? <span className="dsheet__fog" data-fog> · fog</span> : null}
                  </span>
                  <span className="num">{pct(r.cloud)}</span>
                  <span className="num">{windCell(r)}</span>
                  <span className={`num${r.rain === 0 ? ' dsheet__faint' : ''}`}>{pct(r.rain)}</span>
                </div>
              ))}
            </section>
            {warning === null ? null : (
              <p className="wglass__card sglass__words dsheet__warn" data-warnings>
                {warning}
              </p>
            )}
          </>
        )}
        {shareNote === null ? null : <p className="dsheet__warn">{shareNote}</p>}
        <div className="dsheet__actions">
          <button type="button" className="dsheet__btn dsheet__btn--primary" data-share disabled={sheet.rows.length === 0} onClick={() => void share()}>
            Share as image
          </button>
          <button type="button" className="dsheet__btn" data-add-positions data-date={date} onClick={() => onAddPositions({ date, spot })}>
            Add positions ›
          </button>
        </div>
      </div>
      {picture === null ? null : (
        <div className="dsheet__show" role="dialog" aria-label="The day sheet as a picture" data-picture>
          <p className="dsheet__showhint">Press and hold the picture to save it</p>
          <img className="dsheet__img" src={picture.url} alt={`The day sheet, ${sub}`} />
          <button type="button" className="dsheet__btn" onClick={() => setPicture(null)}>
            Close
          </button>
        </div>
      )}
    </PageShell>
  )
}

function HowWeGotThis() {
  return (
    <>
      <p>The sun's height and direction, and the golden, color and blue times, are worked out on this phone from the date and the spot (the same marks as the Sky page).</p>
      <p>Cloud, wind and rain chance are the hourly forecast. Fog is shown where the fog risk for that hour is high. Where the forecast did not say, there is a dash.</p>
      <p>Golden is the sun from 6° up to the horizon (sunset), Color from sunset to 4° down, Blue from 4° to 6° down, the morning the other way. Warm side light is the sun 6° to 15° up, side light (good shape) 15° to 30°, hard top light 30° and up. Soft is cloud cover of 60% or more; flat light, 90% or more. Hours with the same light are said together. On a full-moon day (at least 95% lit at noon) the moon's rise and set are listed with their direction. The arrow is the way the light travels.</p>
      <p>The picture is drawn on this phone. It goes nowhere unless you share it.</p>
    </>
  )
}

export default DaySheetPage
