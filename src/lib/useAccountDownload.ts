import { useEffect, useRef, useState } from 'react'
import type { DownloadStatus } from './syncStatus'
import { useSyncStatus } from './useSyncStatus'

/** Wait this long before saying anything, so a fast download shows nothing. */
export const DOWNLOAD_NOTICE_DELAY_MS = 300
/** Once shown, keep the line up at least this long so it does not blink. */
export const DOWNLOAD_NOTICE_MIN_MS = 500
/** After this long, say the download is slow instead of spinning silently. */
export const DOWNLOAD_SLOW_AFTER_MS = 10_000

export type AccountDownloadView = 'hidden' | 'syncing' | 'slow' | 'failed' | 'offline'

/** What the Sets page should say about the download, with the delay and floor applied. */
export function useAccountDownload(online: boolean): {
  view: AccountDownloadView
  download: DownloadStatus
} {
  const { download, downloadStartedAt } = useSyncStatus()
  const running = download === 'running'
  const [shown, setShown] = useState(false)
  const shownAt = useRef(0)

  useEffect(() => {
    if (!running) return
    const handle = window.setTimeout(() => {
      shownAt.current = Date.now()
      setShown(true)
    }, DOWNLOAD_NOTICE_DELAY_MS)
    return () => window.clearTimeout(handle)
  }, [running])

  useEffect(() => {
    if (running || !shown) return
    const remaining = Math.max(0, DOWNLOAD_NOTICE_MIN_MS - (Date.now() - shownAt.current))
    const handle = window.setTimeout(() => setShown(false), remaining)
    return () => window.clearTimeout(handle)
  }, [running, shown])

  const [slowAfter, setSlowAfter] = useState<number | null>(null)
  useEffect(() => {
    if (!running) return
    const startedAt = downloadStartedAt ?? Date.now()
    const waited = Date.now() - startedAt
    const handle = window.setTimeout(
      () => setSlowAfter(startedAt),
      Math.max(0, DOWNLOAD_SLOW_AFTER_MS - waited),
    )
    return () => window.clearTimeout(handle)
  }, [running, downloadStartedAt])
  // A new download has a new start time, so the old "slow" flag stops matching.
  const slow = running && slowAfter !== null && slowAfter === downloadStartedAt

  let view: AccountDownloadView = 'hidden'
  if (download === 'failed') view = 'failed'
  else if (running && !online) view = 'offline'
  else if (running) view = shown ? (slow ? 'slow' : 'syncing') : 'hidden'
  else if (shown && download === 'settled') view = 'syncing'

  return { view, download }
}
