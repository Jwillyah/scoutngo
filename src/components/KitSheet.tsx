import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { sensorLabel, type SensorName } from '../core/fov.ts'
import { addBody, addDrone, addLens, hasFieldErrors, validateBody, validateDrone, validateLens, type FieldErrors } from '../core/kitEdit.ts'
import { addPick, packNew, pickList, removeItem, setPacking, type KitState, type PickKind } from '../core/kitPick.ts'
import { PICK_BRANDS, type PickBrand } from '../data/kitPickList.ts'
import '../styles/weather-glass.css'
import '../styles/shoot-plan.css'

/*
 * KIT, ONCE (PLAN A SHOOT v2, 1, board PS_Kit; patch plan2-12). A sheet over
 * the plan, never a page the plan drops you on: "What's coming with you?",
 * the cameras, lenses and drone, each from "Pick from the list" or "+ Add",
 * a lens marked not packing, "How you shoot", "Import a kit file". Done (or
 * Not now) closes it and the plan goes on where it was. Everything is the
 * pure functions of src/core/kitPick.ts; App stores the result on the phone.
 */
interface Props {
  state: KitState
  onChange: (next: KitState) => void
  /** A chosen file's text: what was done, in words ("Kit replaced"), or why not. */
  onImport: (text: string) => string
  onClose: () => void
  /** The first time a plan needs a lens: one line over the sheet saying why it opened. */
  intro?: string | null
  /**
   * PLAN A SHOOT v2, 8 (plan2-78): over the whole app, portalled to the body:
   * what Menu › Kit and Settings › Camera + lenses or Drone open with
   * PLAN_SHOOT_V2 on, in place of the old Kit drawer (its "02", its squares
   * and "Shelve"). Off, the sheet sits inside the page that opened it.
   */
  over?: boolean
  /** Over the app: the old drawer's two doors, "Try your settings on a photo" and the Viewfinder, at the list's foot. */
  foot?: ReactNode
}

type View = { at: 'list' } | { at: 'pick'; kind: PickKind } | { at: 'add'; kind: PickKind }

const KIND_WORDS: Record<PickKind, { title: string; one: string }> = {
  body: { title: 'Cameras', one: 'camera' },
  lens: { title: 'Lenses', one: 'lens' },
  drone: { title: 'Drone', one: 'drone' },
}

export function KitSheet({ state, onChange, onImport, onClose, intro = null, over = false, foot = null }: Props) {
  const [view, setView] = useState<View>({ at: 'list' })
  const [note, setNote] = useState<string | null>(null)
  const sheet = (
    <div className={`kitsheet${over ? ' kitsheet--over' : ''}`} role="dialog" aria-label="Your kit" data-kit-sheet>
      <div className="kitsheet__panel">
        {view.at === 'list' ? (
          <KitList state={state} onChange={onChange} onPick={(kind) => setView({ at: 'pick', kind })} onAdd={(kind) => setView({ at: 'add', kind })} intro={intro} note={note} onFile={(text) => setNote(onImport(text))} onClose={onClose} foot={foot} />
        ) : view.at === 'pick' ? (
          <PickFromList kind={view.kind} state={state} onChange={onChange} onBack={() => setView({ at: 'list' })} />
        ) : (
          <AddByHand kind={view.kind} state={state} onChange={onChange} onBack={() => setView({ at: 'list' })} />
        )}
      </div>
    </div>
  )
  return over ? createPortal(sheet, document.body) : sheet
}

function Head({ title, back, onBack, children }: { title: string; back: string; onBack: () => void; children?: ReactNode }) {
  return (
    <div className="kitsheet__head">
      <p className="kitsheet__title">{title}</p>
      {children}
      <button type="button" className="kitsheet__done" onClick={onBack}>
        {back}
      </button>
    </div>
  )
}

function KitList({ state, onChange, onPick, onAdd, intro, note, onFile, onClose, foot }: { state: KitState; onChange: (s: KitState) => void; onPick: (k: PickKind) => void; onAdd: (k: PickKind) => void; intro: string | null; note: string | null; onFile: (text: string) => void; onClose: () => void; foot: ReactNode }) {
  const { profile, bag } = state
  const empty = profile.bodies.length + profile.lenses.length + profile.drones.length === 0
  const rows: Record<PickKind, { id: string; name: string; meta: string; packing: boolean }[]> = {
    body: profile.bodies.map((b) => ({ id: b.id, name: b.name, meta: sensorLabel(b.sensor), packing: bag.bodyIds.includes(b.id) })),
    lens: profile.lenses.map((l) => ({ id: l.id, name: l.name, meta: l.minFocalLength === l.maxFocalLength ? `${l.minFocalLength}mm` : `${l.minFocalLength}-${l.maxFocalLength}mm`, packing: bag.lensIds.includes(l.id) })),
    drone: profile.drones.map((d) => ({ id: d.id, name: d.name, meta: d.cameras.map((c) => `${c.equiv35}mm`).join(' · '), packing: bag.droneIds.includes(d.id) })),
  }
  return (
    <>
      <Head title="What's coming with you?" back={empty ? 'Not now' : 'Done'} onBack={onClose} />
      <div className="kitsheet__body">
        {intro === null ? null : <p className="kitsheet__intro" data-kit-intro>{intro}</p>}
        {(['body', 'lens', 'drone'] as const).map((kind) => (
          <section key={kind} className="kitsheet__group" aria-label={KIND_WORDS[kind].title} data-kit-group={kind}>
            <p className="wglass__label">{KIND_WORDS[kind].title}</p>
            {rows[kind].length === 0 ? <p className="kitsheet__none">No {KIND_WORDS[kind].one} yet</p> : null}
            {rows[kind].map((r) => (
              <div key={r.id} className={`kitsheet__row${r.packing ? '' : ' kitsheet__row--out'}`} data-kit-item={r.id}>
                <span className="kitsheet__name">
                  {r.name}
                  {r.name.includes(r.meta) ? null : <span className="kitsheet__meta"> · {r.meta}</span>}
                </span>
                {kind === 'lens' ? (
                  <button type="button" className="kitsheet__pill" aria-pressed={!r.packing} data-not-packing={r.id} onClick={() => onChange({ profile, bag: setPacking(bag, 'lens', r.id, !r.packing) })}>
                    {r.packing ? 'Packing' : 'Not packing'}
                  </button>
                ) : null}
                <button type="button" className="kitsheet__x" aria-label={`Remove ${r.name}`} onClick={() => onChange(removeItem(state, kind, r.id))}>
                  ×
                </button>
              </div>
            ))}
            <div className="kitsheet__adds">
              <button type="button" className="kitsheet__pill" data-pick-list={kind} onClick={() => onPick(kind)}>
                Pick from the list
              </button>
              <button type="button" className="kitsheet__pill" data-add-own={kind} onClick={() => onAdd(kind)}>
                + Add
              </button>
            </div>
          </section>
        ))}
        <label className="kitsheet__group kitsheet__how">
          <span className="wglass__label">How you shoot</span>
          <input className="kitsheet__input" value={bag.styleNotes} maxLength={120} placeholder="Optional: wide, backlit, long lens" onChange={(e) => onChange({ profile, bag: { ...bag, styleNotes: e.target.value } })} data-how-you-shoot />
          <span className="kitsheet__small">Plans lean toward it: tighter framing, backlight.</span>
        </label>
        <label className="kitsheet__pill kitsheet__file">
          Import a kit file
          <input
            type="file"
            accept=".json,application/json"
            className="kitsheet__fileinput"
            data-import-kit
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file !== undefined) void file.text().then(onFile)
            }}
          />
        </label>
        {note === null ? null : <p className="kitsheet__note" role="status">{note}</p>}
        {foot === null ? null : <div className="kitsheet__adds kitsheet__foot">{foot}</div>}
        <p className="kitsheet__small">Saved on this phone. Nothing leaves it.</p>
      </div>
    </>
  )
}

function PickFromList({ kind, state, onChange, onBack }: { kind: PickKind; state: KitState; onChange: (s: KitState) => void; onBack: () => void }) {
  const [brand, setBrand] = useState<PickBrand>('Sony')
  const owned = new Set([...state.profile.bodies, ...state.profile.lenses, ...state.profile.drones].map((x) => x.id))
  const list = pickList(kind, kind === 'drone' ? 'DJI' : brand)
  return (
    <>
      <Head title={`Pick ${kind === 'body' ? 'a camera' : kind === 'lens' ? 'lenses' : 'a drone'}`} back="Done" onBack={onBack} />
      <div className="kitsheet__body">
        {kind === 'drone' ? null : (
          <div className="kitsheet__brands" role="tablist" aria-label="Maker">
            {PICK_BRANDS.map((b) => (
              <button key={b} type="button" role="tab" aria-selected={b === brand} className={`kitsheet__brand${b === brand ? ' kitsheet__brand--on' : ''}`} onClick={() => setBrand(b)}>
                {b}
              </button>
            ))}
          </div>
        )}
        {list.map((x) => (
          <div key={x.id} className="kitsheet__row" data-pick={x.id}>
            <span className="kitsheet__name">
              {x.name}
              <span className="kitsheet__meta"> · {x.meta}</span>
            </span>
            <button type="button" className="kitsheet__pill" disabled={owned.has(x.id)} onClick={() => onChange(addPick(state, kind, x.id))}>
              {owned.has(x.id) ? 'Added' : 'Add'}
            </button>
          </div>
        ))}
      </div>
    </>
  )
}

function AddByHand({ kind, state, onChange, onBack }: { kind: PickKind; state: KitState; onChange: (s: KitState) => void; onBack: () => void }) {
  const [name, setName] = useState('')
  const [sensor, setSensor] = useState<SensorName>('fullFrame')
  const [wide, setWide] = useState('')
  const [long, setLong] = useState('')
  const [apsc, setApsc] = useState(false)
  const [grams, setGrams] = useState('')
  const [focals, setFocals] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const add = () => {
    const before = state.profile
    let after = before
    let errs: FieldErrors
    if (kind === 'body') {
      errs = validateBody({ name, sensor })
      if (!hasFieldErrors(errs)) after = addBody(before, { name, sensor })
    } else if (kind === 'lens') {
      const draft = { name, minFocalLength: wide, maxFocalLength: long === '' ? wide : long, apscOnly: apsc }
      errs = validateLens(draft)
      if (!hasFieldErrors(errs)) after = addLens(before, draft)
    } else {
      const draft = { name, weightGrams: grams, focalLengths: focals }
      errs = validateDrone(draft)
      if (!hasFieldErrors(errs)) after = addDrone(before, draft)
    }
    setErrors(errs)
    if (hasFieldErrors(errs)) return
    onChange({ profile: after, bag: packNew(before, after, state.bag) })
    onBack()
  }
  const field = (label: string, key: string, input: ReactNode) => (
    <label className="kitsheet__field">
      <span className="kitsheet__fl">{label}</span>
      {input}
      {errors[key] === undefined ? null : <span className="kitsheet__err">{errors[key]}</span>}
    </label>
  )
  return (
    <>
      <Head title={`Add a ${KIND_WORDS[kind].one}`} back="Cancel" onBack={onBack} />
      <div className="kitsheet__body">
        {field('Name', 'name', <input className="kitsheet__input" value={name} onChange={(e) => setName(e.target.value)} />)}
        {kind === 'body'
          ? field(
              'Sensor',
              'sensor',
              <select className="kitsheet__input" value={sensor} onChange={(e) => setSensor(e.target.value as SensorName)}>
                <option value="fullFrame">Full frame</option>
                <option value="apsc">APS-C</option>
              </select>,
            )
          : null}
        {kind === 'lens' ? (
          <>
            {field('Wide end, mm', 'minFocalLength', <input className="kitsheet__input" inputMode="numeric" value={wide} onChange={(e) => setWide(e.target.value)} />)}
            {field('Long end, mm (blank for a prime)', 'maxFocalLength', <input className="kitsheet__input" inputMode="numeric" value={long} onChange={(e) => setLong(e.target.value)} />)}
            <label className="kitsheet__check">
              <input type="checkbox" checked={apsc} onChange={(e) => setApsc(e.target.checked)} /> APS-C lens
            </label>
          </>
        ) : null}
        {kind === 'drone' ? (
          <>
            {field('Weight, g', 'weightGrams', <input className="kitsheet__input" inputMode="numeric" value={grams} onChange={(e) => setGrams(e.target.value)} />)}
            {field('Cameras, mm equivalent (24, 70)', 'focalLengths', <input className="kitsheet__input" value={focals} onChange={(e) => setFocals(e.target.value)} />)}
          </>
        ) : null}
        <button type="button" className="kitsheet__pill kitsheet__pill--primary" onClick={add}>
          Add
        </button>
      </div>
    </>
  )
}
