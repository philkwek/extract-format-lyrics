import { ArrowLeft, FileDown, Loader2, RefreshCw } from 'lucide-react'
import { Button } from '../ui'

interface PrintToolbarProps {
  setName: string
  missingCount: number
  canReload: boolean
  reloading: boolean
  exporting: boolean
  exportDisabled: boolean
  onReload: () => void
  onClose: () => void
  onExport: () => void
}

export default function PrintToolbar({
  setName,
  missingCount,
  canReload,
  reloading,
  exporting,
  exportDisabled,
  onReload,
  onClose,
  onExport,
}: PrintToolbarProps) {
  return (
    <div className="print-toolbar">
      <Button variant="ghost" size="sm" icon={<ArrowLeft size={15} />} onClick={onClose}>
        Close
      </Button>

      <div className="min-w-0 flex-1">
        <p className="text-ui-text truncate text-sm font-bold">{setName}</p>
        <p className="text-ui-text-muted text-xs">
          PDF preview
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
        icon={exporting ? <Loader2 size={15} className="animate-spin" /> : <FileDown size={15} />}
        onClick={onExport}
        disabled={exportDisabled || exporting}
      >
        {exporting ? 'Creating PDF…' : 'Download PDF'}
      </Button>
    </div>
  )
}
