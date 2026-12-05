import { describe, expect, it } from 'vitest'
import { mapsLinkWords, parseMapsLink } from './mapsLink.ts'

/*
 * SIMPLE-5, S4/B4: when search finds nothing, a pasted maps link gives the
 * place. Read on the phone: no request is made for any of these, and a short
 * link is NOT fetched (it holds no position).
 */
const ok = (s: string) => {
  const r = parseMapsLink(s)
  if (r.status !== 'ok') throw new Error(`${s} -> ${r.status}`)
  return r
}

describe('Google Maps links', () => {
  it('?q=lat,lon', () => {
    expect(ok('https://maps.google.com/?q=36.8529,-75.9780').at).toEqual({ lat: 36.8529, lon: -75.978 })
    expect(ok('https://www.google.com/maps?q=36.8529%2C-75.9780').at).toEqual({ lat: 36.8529, lon: -75.978 })
  })
  it('/maps/@lat,lon,zoom', () => {
    expect(ok('https://www.google.com/maps/@36.8529,-75.978,17z').at).toEqual({ lat: 36.8529, lon: -75.978 })
  })
  it('/maps/place/Name/@lat,lon with !3d!4d: the place\'s own pin wins over where the map was looking', () => {
    const url = "https://www.google.com/maps/place/Zeke's+Beach+Bar+%26+Grill/@36.8600,-75.9700,17z/data=!3m1!4b1!4m6!3m5!1s0x89bae:0x1!8m2!3d36.8512!4d-75.9815!16s%2Fg%2F1"
    const r = ok(url)
    expect(r.at).toEqual({ lat: 36.8512, lon: -75.9815 })
    expect(r.label).toBe("Zeke's Beach Bar & Grill")
  })
  it('/place/ with only the viewport @ uses it, with the name', () => {
    const r = ok('https://www.google.com/maps/place/Sandbridge+Beach/@36.7236,-75.9367,15z')
    expect(r.at).toEqual({ lat: 36.7236, lon: -75.9367 })
    expect(r.label).toBe('Sandbridge Beach')
  })
  it('?query=, ?destination=, /search/lat,lon and a link pasted with no https', () => {
    expect(ok('https://www.google.com/maps/search/?api=1&query=36.85%2C-75.98').at).toEqual({ lat: 36.85, lon: -75.98 })
    expect(ok('https://www.google.com/maps/dir/?api=1&destination=36.85,-75.98').at).toEqual({ lat: 36.85, lon: -75.98 })
    expect(ok('https://www.google.com/maps/search/36.85,+-75.98').at).toEqual({ lat: 36.85, lon: -75.98 })
    expect(ok('google.com/maps/@36.85,-75.98,12z').at).toEqual({ lat: 36.85, lon: -75.98 })
  })
})

describe('Apple Maps links', () => {
  it('?ll=, ?q=, &sll= and ?coordinate=', () => {
    expect(ok('https://maps.apple.com/?ll=36.8529,-75.9780&q=Zeke%27s').at).toEqual({ lat: 36.8529, lon: -75.978 })
    expect(ok('https://maps.apple.com/?q=36.8529,-75.9780').at).toEqual({ lat: 36.8529, lon: -75.978 })
    expect(ok('https://maps.apple.com/?address=1+Main+St&sll=36.85,-75.98').at).toEqual({ lat: 36.85, lon: -75.98 })
    expect(ok('http://maps.apple.com/place?coordinate=36.85,-75.98&name=Spot').label).toBe('Spot')
  })
})

describe('what is not a position', () => {
  it('short links are said to be short, and are not opened', () => {
    for (const s of ['https://maps.app.goo.gl/AbCdEf123', 'https://goo.gl/maps/xyz', 'https://g.co/kgs/abc', 'https://maps.apple.com/p/7Kx9Qa-abc']) {
      expect(parseMapsLink(s).status, s).toBe('short')
    }
    expect(mapsLinkWords({ status: 'short' })).toMatch(/not opened/)
  })
  it('a link with a name but no numbers, another site, an empty box, nonsense', () => {
    expect(parseMapsLink('https://www.google.com/maps?q=Zekes+Virginia+Beach').status).toBe('none')
    expect(parseMapsLink('https://example.com/?q=36.85,-75.98').status).toBe('none')
    expect(parseMapsLink('').status).toBe('none')
    expect(parseMapsLink('hello there').status).toBe('none')
    expect(mapsLinkWords({ status: 'none' })).toMatch(/No position found/)
  })
  it('refuses a coordinate that cannot exist, and 0,0', () => {
    expect(parseMapsLink('https://maps.google.com/?q=95.1,-75.98').status).toBe('none')
    expect(parseMapsLink('https://maps.google.com/?q=36.85,-195.98').status).toBe('none')
    expect(parseMapsLink('0,0').status).toBe('none')
  })
  it('bare numbers, the way a long press copies them', () => {
    expect(ok('36.8529, -75.9780').at).toEqual({ lat: 36.8529, lon: -75.978 })
  })
})
