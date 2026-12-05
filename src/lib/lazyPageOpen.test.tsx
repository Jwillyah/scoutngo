import { Suspense } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { lazyPage, preloadPages, settled } from './lazyPage.ts'

/*
 * Batch SIMPLE-5, C1 (taps feel frozen): a page whose code was fetched ahead
 * opens in the first render, without the Suspense fallback. A suspend there
 * cost the Weather page 350 ms in WebKit (React holds the content back 300 ms
 * after a fallback).
 */
describe('a preloaded page opens without suspending', () => {
  it('renders the page, not the fallback, once its code is here', async () => {
    const Page = lazyPage(() => Promise.resolve({ default: () => <p>the page</p> }))
    await preloadPages()
    const html = renderToStaticMarkup(
      <Suspense fallback={<i>waiting</i>}>
        <Page />
      </Suspense>,
    )
    expect(html).toContain('the page')
    expect(html).not.toContain('waiting')
  })

  it('a page not yet fetched still suspends (and is fetched)', () => {
    let asked = 0
    const Page = lazyPage(
      () => {
        asked += 1
        return new Promise<{ default: () => null }>(() => {})
      },
      { preload: false },
    )
    const html = renderToStaticMarkup(
      <Suspense fallback={<i>waiting</i>}>
        <Page />
      </Suspense>,
    )
    expect(html).toContain('waiting')
    expect(asked).toBe(1)
  })

  it('the settled thenable answers at once and chains', () => {
    const seen: number[] = []
    void settled(2).then((v) => v * 3).then((v) => seen.push(v))
    expect(seen).toEqual([6])
  })
})
