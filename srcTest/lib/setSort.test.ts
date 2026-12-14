// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { getSetSort, saveSetSort, setSortTime, sortSets } from '../../src/lib/setSort'
import type { Session } from '../../src/lib/sessionStore'

function makeSession(
  id: string,
  times: Partial<Pick<Session, 'createdAt' | 'updatedAt' | 'openedAt'>> = {},
): Session {
  return { id, name: id, songs: [], createdAt: 0, ...times }
}

afterEach(() => localStorage.clear())

describe('setSortTime', () => {
  const allTimes = { createdAt: 1, updatedAt: 2, openedAt: 3 }

  it('uses openedAt for opened, then updatedAt, then createdAt', () => {
    expect(setSortTime(makeSession('a', allTimes), 'opened')).toBe(3)
    expect(setSortTime(makeSession('a', { createdAt: 1, updatedAt: 2 }), 'opened')).toBe(2)
    expect(setSortTime(makeSession('a', { createdAt: 1 }), 'opened')).toBe(1)
  })

  it('uses updatedAt for edited, then createdAt', () => {
    expect(setSortTime(makeSession('a', allTimes), 'edited')).toBe(2)
    expect(setSortTime(makeSession('a', { createdAt: 1 }), 'edited')).toBe(1)
  })

  it('uses createdAt for created', () => {
    expect(setSortTime(makeSession('a', allTimes), 'created')).toBe(1)
  })
})

describe('sortSets', () => {
  const sets = [
    makeSession('quiet', { createdAt: 300, updatedAt: 100, openedAt: 100 }),
    makeSession('morning', { createdAt: 100, updatedAt: 300, openedAt: 200 }),
    makeSession('evening', { createdAt: 200, updatedAt: 200, openedAt: 300 }),
  ]

  it('sorts newest first by opened time with fallbacks', () => {
    expect(sortSets(sets, 'opened').map((s) => s.id)).toEqual(['evening', 'morning', 'quiet'])
    const noOpens = [
      makeSession('first', { createdAt: 100, updatedAt: 500 }),
      makeSession('second', { createdAt: 200 }),
    ]
    expect(sortSets(noOpens, 'opened').map((s) => s.id)).toEqual(['first', 'second'])
  })

  it('sorts newest first by edited time', () => {
    expect(sortSets(sets, 'edited').map((s) => s.id)).toEqual(['morning', 'evening', 'quiet'])
  })

  it('sorts newest first by created time', () => {
    expect(sortSets(sets, 'created').map((s) => s.id)).toEqual(['quiet', 'evening', 'morning'])
  })

  it('keeps input order for ties and returns a new array', () => {
    const tied = [
      makeSession('a', { createdAt: 100 }),
      makeSession('b', { createdAt: 100 }),
      makeSession('c', { createdAt: 200 }),
    ]
    const sorted = sortSets(tied, 'created')
    expect(sorted.map((s) => s.id)).toEqual(['c', 'a', 'b'])
    expect(sorted).not.toBe(tied)
  })
})

describe('getSetSort', () => {
  it('defaults to opened when nothing is saved', () => {
    expect(getSetSort()).toBe('opened')
  })

  it('ignores an invalid saved value', () => {
    localStorage.setItem('setSort', 'newest')
    expect(getSetSort()).toBe('opened')
  })

  it('reads back a saved choice', () => {
    saveSetSort('created')
    expect(getSetSort()).toBe('created')
    expect(localStorage.getItem('setSort')).toBe('created')
  })
})
