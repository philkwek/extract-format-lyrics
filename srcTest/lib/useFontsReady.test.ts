// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { useFontsReady } from '../../src/lib/useFontsReady'

function installFonts(ready: Promise<unknown>) {
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { ready },
  })
}

afterEach(() => {
  cleanup()
  delete (document as { fonts?: unknown }).fonts
})

describe('useFontsReady', () => {
  it('is false until the font set is ready', async () => {
    let resolveReady: () => void = () => {}
    const ready = new Promise<void>((resolve) => {
      resolveReady = resolve
    })
    installFonts(ready)

    const { result } = renderHook(() => useFontsReady())
    expect(result.current).toBe(false)

    await act(async () => {
      resolveReady()
      await ready
    })

    expect(result.current).toBe(true)
  })

  it('is true when the browser has no font set', () => {
    const { result } = renderHook(() => useFontsReady())
    expect(result.current).toBe(true)
  })
})
