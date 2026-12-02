// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  WELCOME_SEEN_STORAGE_KEY,
  hasSeenWelcome,
  markWelcomeSeen,
} from '../../src/lib/welcomeSeen'

afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('welcomeSeen', () => {
  it('returns false before welcome has been seen', () => {
    expect(hasSeenWelcome()).toBe(false)
  })

  it('persists the seen flag in localStorage', () => {
    markWelcomeSeen()
    expect(localStorage.getItem(WELCOME_SEEN_STORAGE_KEY)).toBe('1')
    expect(hasSeenWelcome()).toBe(true)
  })

  it('falls back to in-memory state when localStorage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })

    expect(hasSeenWelcome()).toBe(false)
    markWelcomeSeen()
    expect(hasSeenWelcome()).toBe(true)
  })
})
