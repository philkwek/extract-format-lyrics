import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  getSyncStatus,
  setDownloadStatus,
  setSyncStatus,
  subscribeSyncStatus,
} from '../../src/lib/syncStatus'

const EMPTY = { status: 'synced', download: 'idle', downloadStartedAt: null } as const

afterEach(() => {
  setDownloadStatus('idle')
  setSyncStatus('synced')
})

describe('sync status', () => {
  it('starts as synced', () => {
    expect(getSyncStatus()).toEqual(EMPTY)
  })

  it('tells subscribers about a new status until they unsubscribe', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeSyncStatus(listener)

    setSyncStatus('offline')
    expect(getSyncStatus()).toEqual({ ...EMPTY, status: 'offline' })
    expect(listener).toHaveBeenCalledWith({ ...EMPTY, status: 'offline' })

    unsubscribe()
    setSyncStatus('synced')
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('remembers when the download started and clears it once it is over', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeSyncStatus(listener)

    setDownloadStatus('running', 1_000)
    expect(getSyncStatus()).toEqual({ ...EMPTY, download: 'running', downloadStartedAt: 1_000 })

    setDownloadStatus('settled')
    expect(getSyncStatus()).toEqual({ ...EMPTY, download: 'settled' })

    unsubscribe()
    expect(listener).toHaveBeenCalledTimes(2)
  })
})
