import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { API_KEY_STORAGE } from '../lib/apiKey.ts'
import { API_KEY_SAY } from './ApiKeyField.tsx'
import { CallSheetCard } from './CallSheetCard.tsx'

/*
 * BATCH SAFETY §1: with no key everything but the AI text still works (the
 * plan's numbers are code: tests/byokNoServer.test.ts), and Settings says where
 * the key lives and where it goes.
 */
describe('no key: the call sheet asks for one and calls nothing', () => {
  it('the card asks for a key, points at Settings, offers no Write, and fetches nothing', () => {
    try {
      localStorage.removeItem(API_KEY_STORAGE)
    } catch {
      /* No storage: readApiKey reads none, which is the case under test. */
    }
    const spy = vi.spyOn(globalThis, 'fetch')
    const html = renderToStaticMarkup(<CallSheetCard context={null} onOpenKey={() => {}} />)
    expect(html).toContain('Add your API key')
    expect(html).toContain('Settings › More, under AI key and model')
    expect(html).not.toContain('Tell it the shoot.')
    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
  })
})

describe('the Settings copy', () => {
  it('says where the key lives and where it goes', () => {
    expect(API_KEY_SAY).toMatch(/Your key stays on this phone\. It[’']s sent only to Anthropic, never to us/)
  })
})
