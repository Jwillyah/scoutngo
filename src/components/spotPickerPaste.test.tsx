import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { SpotPicker } from './SpotPicker.tsx'

/* SIMPLE-8, 4.14: what the picker shows on the phone before any answer comes: a pasted position as its own row, our spots for a typo, from two letters, each row saying what it is. */
const render = (q: string) => renderToStaticMarkup(<SpotPicker title="Find a spot" saved={[]} around={{ lat: 36.85, lon: -75.98 }} initialQuery={q} onPick={() => {}} />)

describe('SpotPicker, SIMPLE-8 4.14', () => {
  it('a pasted coordinate is a "Dropped pin" row at the top, and nothing is asked', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const html = render('36.85, -75.97')
    expect(html).toContain('data-pasted')
    expect(html).toContain('Dropped pin')
    expect(html).toContain('36.85, -75.97')
    expect(html).not.toContain('Searching…')
    const link = render('https://www.google.com/maps/place/Rudee+Inlet/@36.8312,-75.9696,15z')
    expect(link).toContain('Rudee Inlet')
    expect(link).toContain('Dropped pin · 36.8312, -75.9696')
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  it('a typo finds our spot on the phone, the row saying what it is', () => {
    const html = render('sandbrige')
    expect(html).toMatch(/spick__name">Sandbridge/)
    /* SIMPLE-8b, 1.11: what it is, in the row's small kind word, then the town and the way it faces. */
    expect(html).toMatch(/spick__sub"><span class="spick__kind">Surf spot<\/span> Virginia Beach, VA · faces E/)
  })

  it('searches from two letters', () => {
    expect(render('Ru')).toContain('spick__group')
    expect(render('R')).not.toContain('spick__group')
  })
})
