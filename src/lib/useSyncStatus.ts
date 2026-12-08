import { useSyncExternalStore } from 'react'
import { getSyncStatus, subscribeSyncStatus, type SyncStatusState } from './syncStatus'

/** Watches uploads, conflicts and the download of the account's sets. */
export function useSyncStatus(): SyncStatusState {
  return useSyncExternalStore(subscribeSyncStatus, getSyncStatus, getSyncStatus)
}
