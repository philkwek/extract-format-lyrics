import { Button, StatusBanner } from './ui'
import type { AccountDownloadView } from '../lib/useAccountDownload'

/** Says that the account's sets are still arriving, so the Sets page is not just blank. */
export default function AccountDownloadNotice({
  view,
  onRetry,
}: {
  view: AccountDownloadView
  onRetry: () => void
}) {
  if (view === 'hidden') return null

  if (view === 'failed') {
    return (
      <StatusBanner
        tone="error"
        className="mb-4"
        actions={
          <Button size="sm" variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        }
      >
        Couldn't load your sets from your account.
      </StatusBanner>
    )
  }

  return (
    <p role="status" className="text-ui-text-muted mb-4 flex items-center gap-2 text-sm">
      {view !== 'offline' && <span className="ui-spinner" aria-hidden="true" />}
      {view === 'offline'
        ? "You're offline. Your sets will load when you reconnect."
        : view === 'slow'
          ? 'Still syncing your sets — this is slow on this connection.'
          : 'Syncing your sets…'}
    </p>
  )
}
