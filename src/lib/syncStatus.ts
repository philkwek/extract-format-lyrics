export type SyncStatus = 'synced' | 'syncing' | 'offline' | 'needs-choice'

/** The one download of the account's sets that runs when a user signs in. */
export type DownloadStatus = 'idle' | 'running' | 'settled' | 'failed'

export interface SyncStatusState {
  /** Uploads and conflicts. */
  status: SyncStatus
  /** Whether the account's sets are still arriving on this device. */
  download: DownloadStatus
  /** When the current download started; null unless it is running. */
  downloadStartedAt: number | null
}

let state: SyncStatusState = { status: 'synced', download: 'idle', downloadStartedAt: null }
const listeners = new Set<(state: SyncStatusState) => void>()

export function getSyncStatus(): SyncStatusState {
  return state
}

export function subscribeSyncStatus(listener: (state: SyncStatusState) => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function publish(next: SyncStatusState): void {
  if (
    next.status === state.status &&
    next.download === state.download &&
    next.downloadStartedAt === state.downloadStartedAt
  ) {
    return
  }
  state = next
  for (const listener of [...listeners]) listener(state)
}

export function setSyncStatus(status: SyncStatus): void {
  publish({ ...state, status })
}

export function setDownloadStatus(download: DownloadStatus, startedAt: number | null = null): void {
  publish({ ...state, download, downloadStartedAt: download === 'running' ? startedAt : null })
}
