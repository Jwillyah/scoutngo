import { useState } from 'react'
import { deleteApiKey, readApiKey, readModelChoice, saveApiKey, saveModelChoice, type CallSheetModelChoice } from '../lib/apiKey.ts'

/** What the key is for and where it goes: the field's own words, and Settings' "i" for the AI key. */
export const API_KEY_SAY = 'For the call sheet. Your key stays on this phone. It’s sent only to Anthropic, never to us, and only when you press Write. Never in a backup file.'

/*
 * YOUR API KEY, in Settings › AI key (Batch G: here only). Stored on this phone and nowhere else, never in a
 * backup file, sent only to Anthropic when a call sheet is written, and gone
 * with one tap. Shown only as its last four characters once saved.
 */
export function ApiKeyField({ compact = false }: { compact?: boolean } = {}) {
  const [stored, setStored] = useState(readApiKey)
  const [draft, setDraft] = useState('')
  const [note, setNote] = useState<string | null>(null)
  const [model, setModel] = useState(readModelChoice)
  const MODEL_OPTIONS: { id: CallSheetModelChoice; label: string }[] = [
    { id: 'sonnet', label: 'Sonnet, cheaper' },
    { id: 'opus', label: 'Opus' },
  ]
  return (
    <div className="apikey">
      {compact ? null : (
        <>
          <p className="about__eyebrow about__eyebrow--dim">Your API key</p>
          <p className="apikey__say">{API_KEY_SAY}</p>
        </>
      )}
      {stored === null ? (
        <>
          <label className="field">
            <span className="field__label">Anthropic API key</span>
            <input
              className="input"
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="sk-ant-…"
            />
          </label>
          <button
            type="button"
            className="btn btn--small"
            disabled={draft.trim() === ''}
            onClick={() => {
              try {
                saveApiKey(draft)
                setStored(readApiKey())
                setDraft('')
                setNote('Saved on this phone.')
              } catch {
                setNote('This browser would not store it.')
              }
            }}
          >
            Save key
          </button>
        </>
      ) : (
        <div className="btn-row">
          <span className="apikey__held num">Key ending {stored.slice(-4)}</span>
          <button
            type="button"
            className="btn btn--small"
            onClick={() => {
              deleteApiKey()
              setStored(null)
              setNote('Deleted from this phone.')
            }}
          >
            Delete key
          </button>
        </div>
      )}
      <p className="about__unit-label">Model that writes it</p>
      <div className="seg" role="group" aria-label="Model that writes the call sheet">
        {MODEL_OPTIONS.map((option) => (
          <button
            type="button"
            key={option.id}
            className={`seg__btn${model === option.id ? ' seg__btn--on' : ''}`}
            aria-pressed={model === option.id}
            onClick={() => {
              saveModelChoice(option.id)
              setModel(option.id)
            }}
          >
            {option.label}
          </button>
        ))}
      </div>
      {note === null ? null : <p className="notice">{note}</p>}
    </div>
  )
}
