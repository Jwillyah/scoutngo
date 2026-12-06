import { useState } from 'react'
import type { KitProfile } from '../core/kit.ts'
import { addFromCatalog, CATALOG_BODIES, CATALOG_DRONES, CATALOG_LENSES, type CatalogPick } from '../core/kitCatalog.ts'
import { toggleId, type KitSelection } from '../lib/kitSelection.ts'
import { readScoutFile, type FileKit } from '../lib/scoutFile.ts'
import { Group } from './Panel.tsx'

/*
 * THE FIRST OPEN OF KIT (Batch SIMPLE-5, addendum 6, G1).
 *
 * A new user's kit is empty. Instead of somebody else's gear they get the
 * generic list (src/core/kitCatalog.ts) to tick what they shoot with, or Skip.
 * Picked entries are copied into their own kit and packed. Nothing about a
 * drone's wind limit is shown here: it belongs to a drone the user has, and
 * appears once one is chosen.
 *
 * IMPORT KIT reads a ScoutNGo file (the same shape Export everything writes)
 * the user picked, on this device. Nothing is sent anywhere.
 */

const EMPTY_PICK: CatalogPick = { bodyIds: [], lensIds: [], droneIds: [] }

const range = (min: number, max: number) => (min === max ? `${min}mm` : `${min}-${max}mm`)

function Row({ on, name, meta, onToggle }: { on: boolean; name: string; meta: string; onToggle: () => void }) {
  return (
    <li className="kit-row">
      <button type="button" className="kit-row__btn" aria-pressed={on} onClick={onToggle}>
        <span className="kit-row__box" aria-hidden="true" />
        <span className="kit-row__text">
          <span className="kit-row__name">{name}</span>
          <span className="kit-row__meta num">{meta}</span>
        </span>
      </button>
    </li>
  )
}

interface KitStartProps {
  kit: KitProfile
  value: KitSelection
  onKitChange: (next: KitProfile) => void
  onChange: (next: KitSelection) => void
  /** Done with the list: added, skipped or cancelled. */
  onClose: (skipped: boolean) => void
}

/** The generic list to pick from. */
export function KitStart({ kit, value, onKitChange, onChange, onClose }: KitStartProps) {
  const [pick, setPick] = useState<CatalogPick>(EMPTY_PICK)
  const count = pick.bodyIds.length + pick.lensIds.length + pick.droneIds.length
  const toggle = (key: keyof CatalogPick, id: string) => setPick({ ...pick, [key]: toggleId([...pick[key]], id) })

  const add = () => {
    onKitChange(addFromCatalog(kit, pick))
    /* What was just picked is what is coming: packed, like gear added by hand. */
    const fresh = (have: string[], ids: readonly string[]) => [...have, ...ids.filter((id) => !have.includes(id))]
    onChange({
      ...value,
      bodyIds: fresh(value.bodyIds, pick.bodyIds),
      lensIds: fresh(value.lensIds, pick.lensIds),
      droneIds: fresh(value.droneIds, pick.droneIds),
    })
    onClose(false)
  }

  return (
    <div className="kitstart">
      <p className="section__note">Pick what you shoot with. You can add your own or remove any of it later.</p>
      <Group title="Cameras">
        <ul className="kit-list">
          {CATALOG_BODIES.map((b) => (
            <Row key={b.id} on={pick.bodyIds.includes(b.id)} name={b.name} meta={b.sensor === 'apsc' ? 'APS-C' : 'Full frame'} onToggle={() => toggle('bodyIds', b.id)} />
          ))}
        </ul>
      </Group>
      <Group title="Lenses">
        <ul className="kit-list">
          {CATALOG_LENSES.map((l) => (
            <Row key={l.id} on={pick.lensIds.includes(l.id)} name={l.name} meta={`${range(l.minFocalLength, l.maxFocalLength)}${l.apscOnly === true ? ' · APS-C' : ''}`} onToggle={() => toggle('lensIds', l.id)} />
          ))}
        </ul>
      </Group>
      <Group title="Drones">
        <ul className="kit-list">
          {CATALOG_DRONES.map((d) => (
            <Row key={d.id} on={pick.droneIds.includes(d.id)} name={d.name} meta={`${d.weightGrams}g · ${d.cameras.map((c) => `${c.equiv35}mm`).join(' · ')}`} onToggle={() => toggle('droneIds', d.id)} />
          ))}
        </ul>
      </Group>
      <div className="btn-row">
        <button type="button" className="btn btn--small btn--primary" onClick={add} disabled={count === 0}>
          {count === 0 ? 'Add these' : `Add ${count}`}
        </button>
        <button type="button" className="btn btn--small" onClick={() => onClose(true)}>
          Skip
        </button>
      </div>
    </div>
  )
}

/** Kit › Import kit: a file picker, read here, put in place of this kit. */
export function ImportKit({ onImportKit }: { onImportKit: (kit: FileKit) => string }) {
  const [note, setNote] = useState<string | null>(null)
  const read = (file: File) => {
    file
      .text()
      .then((text) => {
        const result = readScoutFile(text)
        if (!result.ok) {
          setNote(result.reason)
          return
        }
        if (result.file.kit === null) {
          setNote('That file has no kit in it.')
          return
        }
        setNote(onImportKit(result.file.kit))
      })
      .catch(() => setNote('Could not read that file.'))
  }
  return (
    <>
      <label className="btn btn--small">
        Import kit
        <input
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file !== undefined) read(file)
          }}
        />
      </label>
      {note === null ? null : <p className="section__note">{note}</p>}
    </>
  )
}
