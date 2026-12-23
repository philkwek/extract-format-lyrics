// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { reloadOnStaleChunk } from '../../src/lib/staleChunk'

const reload = vi.fn()
reloadOnStaleChunk(reload)
const fail = () => window.dispatchEvent(new Event('vite:preloadError'))

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  sessionStorage.clear()
  reload.mockClear()
})

describe('reloadOnStaleChunk', () => {
  it('reloads once, then leaves a page that still fails alone', () => {
    vi.useFakeTimers()
    fail()
    fail()
    expect(reload).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(61_000)
    fail()
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it('does not reload while offline', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    fail()
    expect(reload).not.toHaveBeenCalled()
  })
})
