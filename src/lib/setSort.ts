import type { Session } from './sessionStore'

export type SetSort = 'opened' | 'edited' | 'created'

const SET_SORT_STORAGE_KEY = 'setSort'

export function setSortTime(session: Session, sort: SetSort): number {
  if (sort === 'opened') return session.openedAt ?? session.updatedAt ?? session.createdAt
  if (sort === 'edited') return session.updatedAt ?? session.createdAt
  return session.createdAt
}

/** Newest first; ties keep the order they came in. */
export function sortSets(sessions: Session[], sort: SetSort): Session[] {
  return [...sessions].sort((a, b) => setSortTime(b, sort) - setSortTime(a, sort))
}

export function getSetSort(): SetSort {
  try {
    const stored = localStorage.getItem(SET_SORT_STORAGE_KEY)
    if (stored === 'opened' || stored === 'edited' || stored === 'created') return stored
  } catch {
    // fallback
  }
  return 'opened'
}

export function saveSetSort(sort: SetSort): void {
  try {
    localStorage.setItem(SET_SORT_STORAGE_KEY, sort)
  } catch {
    // ignore
  }
}
