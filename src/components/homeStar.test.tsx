import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SAVED_HERE_M, savedHere } from '../core/savedHere.ts'
import { TileHome } from './TileHome.tsx'

/* Batch SIMPLE-5, Section 5.2: saved spots. The home's ☆ keeps this spot in Your spots; ★ when it is one. */
const spot = (id: string, lat: number, lon: number) => ({ id, venue: { latitude: lat.toFixed(6), longitude: lon.toFixed(6) } })

describe('is this spot one of yours', () => {
  it('the nearest saved spot within 150 m; none further', () => {
    expect(SAVED_HERE_M).toBe(150)
    const here = { lat: 36.9216, lon: -76.0994 }
    expect(savedHere([spot('far', 36.93, -76.09), spot('near', 36.9220, -76.0990), spot('nearer', 36.9217, -76.0994)], here)).toBe('nearer')
    expect(savedHere([spot('far', 36.93, -76.09)], here)).toBeNull()
    expect(savedHere([], here)).toBeNull()
    expect(savedHere([spot('x', 36.9216, -76.0994)], null)).toBeNull()
  })
})

describe('the ☆ on the home', () => {
  const home = (starred: boolean | undefined) =>
    renderToStaticMarkup(
      <TileHome venue={{ lat: 36.92, lon: -76.1 }} placeName="Chic's Beach" timeZone="America/New_York" units={{ wind: 'kt', distance: 'ft', clock: 12, temperature: 'F' }} drone={null} now={new Date('2026-11-19T19:30:00Z')} persona="drone" {...(starred === undefined ? {} : { starred, onStar: () => {} })} onClose={() => {}} onOpenMap={() => {}} onMenu={() => {}} onSwitchSpot={() => {}} onPersona={() => {}} onOpen={() => {}} />,
    )
  it('☆ to keep it, ★ when it is kept, each a button that says what it does', () => {
    expect(home(false)).toMatch(/<button type="button" class="homep__star" data-star="off" aria-pressed="false" aria-label="Keep Chic&#x27;s Beach in Your spots">☆<\/button>/)
    expect(home(true)).toMatch(/data-star="on" aria-pressed="true" aria-label="Chic&#x27;s Beach is in Your spots: take it out">★<\/button>/)
  })
  it('no ☆ where nothing can keep it', () => {
    expect(home(undefined)).not.toContain('homep__star')
  })
})
