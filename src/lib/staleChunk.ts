const RELOADED_AT_KEY = 'stale-chunk-reloaded-at'
const MIN_GAP_MS = 60_000

/**
 * A deploy replaces the files an open page still points at. Reload once to pick up the new
 * ones; if that doesn't help, the error page shows.
 */
export function reloadOnStaleChunk(reload = () => window.location.reload()): void {
  window.addEventListener('vite:preloadError', () => {
    if (!navigator.onLine) return
    try {
      if (Date.now() - Number(sessionStorage.getItem(RELOADED_AT_KEY)) < MIN_GAP_MS) return
      sessionStorage.setItem(RELOADED_AT_KEY, String(Date.now()))
    } catch {
      return // Without storage, nothing would stop a reload loop.
    }
    reload()
  })
}
