import type { ReactNode } from 'react'
import { MoreVertical, Share } from 'lucide-react'
import { Button } from './ui'
import OverlayDialog from './ui/OverlayDialog'
import type { InstallPlatform } from '../lib/installPrompt'

interface InstallStepsDialogProps {
  isOpen: boolean
  onClose: () => void
  /** Which browser's steps to show. iOS and iPadOS have no install API, so they only get steps. */
  platform?: InstallPlatform
}

function stepsFor(platform: InstallPlatform): ReactNode[] {
  if (platform === 'chromium') {
    return [
      <>
        Open the browser menu (<MoreVertical size={14} className="inline align-[-2px]" />) or the
        install icon in the address bar.
      </>,
      <>
        Choose <strong>Install Sets &amp; Sheets</strong> or <strong>Add to Home screen</strong>.
      </>,
      <>Confirm. Sets &amp; Sheets opens from your apps, home screen or desktop.</>,
    ]
  }
  if (platform === 'other') {
    return [
      <>
        Safari on a Mac: choose <strong>File</strong>, then <strong>Add to Dock</strong>.
      </>,
      <>
        Chrome or Edge: open the menu and choose <strong>Install Sets &amp; Sheets</strong>.
      </>,
      <>Firefox on a computer can&rsquo;t install web apps. Open this site in one of the above.</>,
    ]
  }
  return [
    <>
      Tap <Share size={14} className="inline align-[-2px]" /> <strong>Share</strong> in the Safari
      toolbar.
    </>,
    <>
      Scroll down and tap <strong>Add to Home Screen</strong>.
    </>,
    <>
      Tap <strong>Add</strong>. Sets &amp; Sheets opens from your home screen.
    </>,
  ]
}

export default function InstallStepsDialog({
  isOpen,
  onClose,
  platform = 'ios',
}: InstallStepsDialogProps) {
  return (
    <OverlayDialog
      isOpen={isOpen}
      onClose={onClose}
      title="Install Sets & Sheets"
      size="sm"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <ol className="space-y-4 text-sm leading-6 text-[var(--ui-text)]">
        {stepsFor(platform).map((step, index) => (
          <li key={index} className="flex gap-3">
            <span className="bg-ui-accent/10 text-ui-accent-strong flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold">
              {index + 1}
            </span>
            <span className="flex-1">{step}</span>
          </li>
        ))}
      </ol>
    </OverlayDialog>
  )
}
