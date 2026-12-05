import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SpotPicker } from './SpotPicker.tsx'

/* SIMPLE-5, S4/B4: the nothing-found state offers a pasted maps link and a dropped pin. A server render is before any answer, so only what is always there is held here; the link reading is in src/core/mapsLink.test.ts and the state is on the contact sheet. */
describe('SpotPicker', () => {
  it('does not show the paste box before the search has answered', () => {
    const html = renderToStaticMarkup(<SpotPicker title="Find a spot" saved={[]} around={{ lat: 36.85, lon: -75.97 }} initialQuery="Chics beach" onPick={() => {}} onDropPin={() => {}} />)
    expect(html).not.toContain('Paste a Google or Apple Maps link')
    expect(html).toContain('Only the words you type are sent')
  })
})
