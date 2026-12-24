import { useState } from 'react'
import type { Activity } from '../core/homeDay.ts'
import { activitiesShown, ACTIVITY_LINES, ACTIVITY_WORDS } from '../lib/activities.ts'
import { ActivityIcon } from './ActivityIcon.tsx'
import { personasShown, PERSONA_LINES, PERSONA_WORDS, type Persona } from '../lib/persona.ts'
import { pickerTap, type Pick, type PickerRow } from '../core/homePicks.ts'
import { BrandMark } from './BrandMark.tsx'
import { Wordmark } from './Wordmark.tsx'

/*
 * "WHAT DO YOU DO OUTSIDE?" (Batch M, Section 2; board "HOME 8 Nov ·
 * picker"). Asked once, after "Where do you go?", and changeable in Settings
 * › What I do. Several at once. Kept on this phone only. It orders the home
 * and shows or hides cards and tools; it never removes data.
 *
 * `sheet`: the first-run question over the home, with Done and Not now
 * (Not now keeps everything showing, and it is asked again next launch).
 * `inline`: the same choices as toggles, for Settings; each tap is kept.
 */
interface ActivityPickerProps {
  variant: 'sheet' | 'inline'
  value: readonly Activity[] | null
  onDone: (picked: Activity[]) => void
  onLater?: () => void
}

export function ActivityPicker({ variant, value, onDone, onLater }: ActivityPickerProps) {
  const [picked, setPicked] = useState<Activity[]>(() => [...(value ?? [])])
  const toggle = (a: Activity) => {
    const next = picked.includes(a) ? picked.filter((x) => x !== a) : [...picked, a]
    setPicked(next)
    if (variant === 'inline' && next.length > 0) onDone(next)
  }
  const list = (
    <ul className="actpick__list" role="group" aria-label="What do you do outside?">
      {activitiesShown().map((a) => {
        const on = picked.includes(a)
        return (
          <li key={a}>
            <button type="button" className={`actpick__opt${on ? ' actpick__opt--on' : ''}`} aria-pressed={on} onClick={() => toggle(a)}>
              <span className={`actpick__tile actpick__tile--${a}`}>
                <ActivityIcon activity={a} className="actpick__icon" />
              </span>
              <span className="actpick__text">
                <span className="actpick__word">{ACTIVITY_WORDS[a]}</span>
                <span className="actpick__line">{ACTIVITY_LINES[a]}</span>
              </span>
              <span className={`actpick__tick${on ? ' actpick__tick--on' : ''}`} aria-hidden="true">
                {on ? '✓' : ''}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
  if (variant === 'inline') {
    return (
      <div className="actpick actpick--inline">
        {list}
        <p className="actpick__note">Orders the home and shows the tools for what you pick. Kept on this phone only; nothing is hidden for good.</p>
      </div>
    )
  }
  /* Board Home8P: a page of its own over the home, the sky's ground, Continue at the bottom. */
  return (
    <div className="actpick actpick--sheet" role="dialog" aria-label="What do you do outside?">
      <div className="actpick__panel">
        <p className="actpick__brand brandlock">
          <BrandMark size={24} />
          <Wordmark />
        </p>
        <h2 className="actpick__title">What do you do outside?</h2>
        <p className="actpick__sub">Pick any. Your home screen shows these first. Change anytime.</p>
        {list}
        <div className="actpick__end">
          <button type="button" className="actpick__done" disabled={picked.length === 0} onClick={() => onDone(picked)}>
            Continue
          </button>
          {onLater === undefined ? null : (
            <button type="button" className="actpick__later" onClick={onLater}>
              Not now
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/*
 * "WHAT DO YOU DO OUTSIDE?", PICK ALL THAT APPLY (Batch SIMPLE-6, H4). The
 * rows are toggles with a check: Surf, Shoot, Drone (Fish with its flag),
 * Just weather. The first tapped leads the home and the rest follow in the
 * order tapped (src/core/homePicks.ts). Weather is always on, so "Just
 * weather" is picking nothing else: it turns the others off, and any other
 * turns it off. One button, Done, once one is on; a quiet "Show me
 * everything" (every tile). No "Not now". Asked once per phone; Settings ›
 * What I do has the same toggles.
 */
export function PicksPicker({ value, onDone, onEverything, onBack }: { value: readonly Pick[] | null; onDone: (picks: Pick[]) => void; onEverything: () => void; onBack?: () => void }) {
  /* 'weather' in the list is "Just weather" on. */
  const [on, setOn] = useState<PickerRow[]>(() => (value === null ? [] : value.length === 0 ? ['weather'] : [...value]))
  const rows: PickerRow[] = [...personasShown().filter((p): p is Pick => p !== 'weather'), 'weather']
  const toggle = (r: PickerRow) => setOn(pickerTap(on, r))
  const picks = on.filter((x): x is Pick => x !== 'weather')
  return (
    <div className={`actpick actpick--sheet actpick--persona actpick--multi${onBack === undefined ? '' : ' actpick--back'}`} role="dialog" aria-label="What do you do outside?">
      {/* SIMPLE-8b 1.12: the first run's first page has the pages' round ‹ back to the landing (src/lib/systemBack.ts finds .dpage__back, so the system Back and the edge swipe press it). */}
      {onBack === undefined ? null : (
        <button type="button" className="dpage__back actpick__back" aria-label="Back" onClick={onBack}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
      )}
      <div className="actpick__panel">
        <p className="actpick__brand brandlock">
          <BrandMark size={24} />
          <Wordmark />
        </p>
        <h2 className="actpick__title">What do you do outside?</h2>
        <p className="actpick__sub">Pick all that apply. Weather is always on. Change it anytime in Settings.</p>
        <ul className="actpick__list" role="group" aria-label="What do you do outside?">
          {rows.map((r) => {
            const lit = on.includes(r)
            const rank = r === 'weather' ? -1 : picks.indexOf(r)
            return (
              <li key={r}>
                <button type="button" className={`actpick__opt${lit ? ' actpick__opt--on' : ''}`} aria-pressed={lit} data-persona={r} data-pick-rank={rank < 0 ? undefined : rank + 1} onClick={() => toggle(r)}>
                  <span className={`actpick__tile actpick__tile--${r}`}>
                    <ActivityIcon activity={r} className="actpick__icon" />
                  </span>
                  <span className="actpick__text">
                    <span className="actpick__word">{PERSONA_WORDS[r]}</span>
                    <span className="actpick__line">{PERSONA_LINES[r]}</span>
                  </span>
                  <span className={`actpick__tick${lit ? ' actpick__tick--on' : ''}`} aria-hidden="true">
                    {lit ? '✓' : ''}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        <div className="actpick__end">
          <button type="button" className="actpick__done" disabled={on.length === 0} onClick={() => onDone(picks)}>
            Done
          </button>
          <button type="button" className="actpick__later actpick__all" onClick={onEverything}>
            Show me everything
          </button>
        </div>
      </div>
    </div>
  )
}

/*
 * "WHAT DO YOU DO OUTSIDE?", ONE TAP (Batch SIMPLE-2, Section 2), behind
 * PICKER_ONE_TAP (src/config/flags.ts) since SIMPLE-6 H4. Five
 * choices; a tap picks and goes on to the home, no Continue. "Not now" skips
 * (the home shows the Surf order, and the question comes back with the next
 * spot picked). The pick is the persona (src/lib/persona.ts), kept on this
 * phone only, and changed from the home's pill or Settings. The multi-pick
 * sheet above is Batch M's, behind ACTIVITY_MULTI (src/config/flags.ts).
 */
export function PersonaPicker({ value, onPick, onLater }: { value: Persona | null; onPick: (p: Persona) => void; onLater?: () => void }) {
  return (
    <div className="actpick actpick--sheet actpick--persona" role="dialog" aria-label="What do you do outside?">
      <div className="actpick__panel">
        <p className="actpick__brand brandlock">
          <BrandMark size={24} />
          <Wordmark />
        </p>
        <h2 className="actpick__title">What do you do outside?</h2>
        <p className="actpick__sub">One tap. Your home leads with it. Change it anytime in Settings.</p>
        <ul className="actpick__list" role="group" aria-label="What do you do outside?">
          {personasShown().map((p) => (
            <li key={p}>
              <button type="button" className={`actpick__opt${value === p ? ' actpick__opt--on' : ''}`} aria-pressed={value === p} data-persona={p} onClick={() => onPick(p)}>
                <span className={`actpick__tile actpick__tile--${p}`}>
                  <ActivityIcon activity={p} className="actpick__icon" />
                </span>
                <span className="actpick__text">
                  <span className="actpick__word">{PERSONA_WORDS[p]}</span>
                  <span className="actpick__line">{PERSONA_LINES[p]}</span>
                </span>
                <span className="actpick__tick" aria-hidden="true">
                  ›
                </span>
              </button>
            </li>
          ))}
        </ul>
        {onLater === undefined ? null : (
          <div className="actpick__end">
            <button type="button" className="actpick__later" onClick={onLater}>
              Not now
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
