import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as streetview from '../api/streetview.ts'

const original = process.env.GOOGLE_MAPS_API_KEY

beforeEach(() => {
  delete process.env.GOOGLE_MAPS_API_KEY
})

afterEach(() => {
  if (original === undefined) delete process.env.GOOGLE_MAPS_API_KEY
  else process.env.GOOGLE_MAPS_API_KEY = original
})

/* A JSON BODY, never a query string: Vercel keeps request paths in its logs. */
const get = (body: Record<string, number>) =>
  streetview.POST(
    new Request('https://example.test/api/streetview', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  )

describe('streetview function', () => {
  /* Same reasoning as generate: the export surface is the part that is ours. */
  it('exposes POST and nothing else, so no coordinate can arrive in a logged URL', () => {
    expect(typeof streetview.POST).toBe('function')
    for (const method of ['GET', 'PUT', 'PATCH', 'DELETE']) {
      expect(streetview).not.toHaveProperty(method)
    }
    expect(streetview).not.toHaveProperty('default')
  })

  it('reports a missing key as a state, not a failure', async () => {
    const response = await get({ lat: 38.36, lon: -75.6, heading: 180, fov: 30 })
    expect(response.status).toBe(200)
    const body = (await response.json()) as { status: string; message: string }
    expect(body.status).toBe('no-key')
    expect(body.message).toContain('Google Maps key')
  })

  /* SIMPLE-8d-1e, Section 5: the phone sends 4 decimals; finer is refused before Google is asked. */
  it('rejects a coordinate finer than 4 decimals', async () => {
    process.env.GOOGLE_MAPS_API_KEY = 'unused'
    expect((await get({ lat: 38.364236, lon: -75.605912 })).status).toBe(400)
    expect((await get({ lat: 38.3642, lon: -75.605912 })).status).toBe(400)
  })

  it('rejects a request with no coordinate', async () => {
    process.env.GOOGLE_MAPS_API_KEY = 'unused'
    expect((await get({ heading: 180 })).status).toBe(400)
  })

  it('never leaks the key', async () => {
    process.env.GOOGLE_MAPS_API_KEY = 'AIza-secret-value'
    /*
     * A saved answer, not Google (this test reached the live API until the
     * network guard in tests/setup.ts caught it, 1 Nov). The fixture echoes
     * the URL it was asked, key and all, the worst case for a leak.
     */
    vi.stubGlobal('fetch', async (url: string) => new Response(JSON.stringify({ status: 'REQUEST_DENIED', error_message: `bad request ${url}` }), { status: 403 }))
    const response = await get({ lat: 38.36, lon: -75.6 })
    vi.unstubAllGlobals()
    expect(await response.text()).not.toContain('AIza-secret-value')
  })

  it('never returns a generated image, only a real one or a stated reason', async () => {
    // No key, so no imagery. The contract is that the response carries a status
    // the UI explains, never a synthesised picture standing in for real coverage.
    const body = (await (await get({ lat: 38.36, lon: -75.6 })).json()) as {
      status: string
      image?: string
    }
    expect(body.image).toBeUndefined()
    expect(['no-key', 'no-coverage', 'error']).toContain(body.status)
  })
})
