import { ArrowLeft, Loader2, Printer, RefreshCw } from 'lucide-react'
import { Button } from '../ui'

interface PrintToolbarProps {
  setName: string
  missingCount: number
  canReload: boolean
  reloading: boolean
  printDisabled: boolean
  onReload: () => void
  onClose: () => void
  onPrint: () => void
}

export default function PrintToolbar({
  setName,
  missingCount,
  canReload,
  reloading,
  printDisabled,
  onReload,
  onClose,
  onPrint,
}: PrintToolbarProps) {
  return (
    <div className="print-toolbar no-print">
      <Button variant="ghost" size="sm" icon={<ArrowLeft size={15} />} onClick={onClose}>
        Close
      </Button>

      <div className="min-w-0 flex-1">
        <p className="text-ui-text truncate text-sm font-bold">{setName}</p>
        <p className="text-ui-text-muted text-xs">
          Print preview
          {missingCount > 0
            ? ` · ${missingCount} ${missingCount === 1 ? 'song' : 'songs'} missing`
            : ''}
        </p>
      </div>

      {canReload && (
        <Button
          variant="secondary"
          size="sm"
          icon={
            reloading ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />
          }
          onClick={onReload}
          disabled={reloading}
        >
          Reload missing
        </Button>
      )}

      <Button
        variant="primary"
        size="sm"
        icon={<Printer size={15} />}
        onClick={onPrint}
        disabled={printDisabled}
      >
        Print
      </Button>
    </div>
  )
}
