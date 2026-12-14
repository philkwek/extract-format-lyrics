import { RotateCcw } from 'lucide-react'
import { formatOffset, keyOffset, keyOptions, matchKeyOption } from '../lib/keys'
import { parseKey } from '../lib/transpose'
import ListboxSelect from './ui/ListboxSelect'

interface TransposeSelectorProps {
  originalKey: string | null
  currentKey: string | null
  onSelectKey: (newKey: string) => void
  onReset: () => void
  compact?: boolean
}

export default function TransposeSelector({
  originalKey,
  currentKey,
  onSelectKey,
  onReset,
  compact = false,
}: TransposeSelectorProps) {
  if (!originalKey) {
    if (compact) return null
    return (
      <div className="inline-flex h-8 items-center rounded-[0.7rem] border border-[var(--ui-border)] bg-[var(--ui-surface-muted)] px-2.5 text-xs text-[var(--ui-text-muted)] pointer-coarse:h-11">
        <span>Key unknown</span>
      </div>
    )
  }

  const parsedOrig = parseKey(originalKey)
  const isMinor = parsedOrig?.minor ?? false
  const options = keyOptions(isMinor)
  const matchedOriginal = matchKeyOption(originalKey) || originalKey
  const activeKey = currentKey || matchedOriginal
  const isModified = activeKey !== matchedOriginal

  return (
    <ListboxSelect
      ariaLabel="Transpose song"
      prefix="Key"
      display={<span className="font-mono">{activeKey}</span>}
      value={activeKey}
      options={options.map((opt) => {
        const optOffset = keyOffset(matchedOriginal, opt)
        const optOffsetLabel = formatOffset(optOffset)
        const isOriginalOption = opt === matchedOriginal
        return {
          value: opt,
          label: (
            <span className="font-mono">
              {opt}{' '}
              <span className="font-sans text-[var(--ui-text-muted)]">
                {isOriginalOption ? '(Orig)' : `(${optOffsetLabel})`}
              </span>
            </span>
          ),
        }
      })}
      onChange={onSelectKey}
      after={
        isModified
          ? (close) => (
              <button
                type="button"
                onClick={() => {
                  close()
                  onReset()
                }}
                title={`Reset to original key (${matchedOriginal})`}
                aria-label={`Reset to original key (${matchedOriginal})`}
                className="-mr-1 ml-1 inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-md text-[var(--ui-text-muted)] transition-[color,background-color,transform] duration-100 ease-out hover:bg-[var(--ui-surface-muted)] hover:text-[var(--ui-text)] active:scale-[0.92]"
              >
                <RotateCcw size={12} />
              </button>
            )
          : undefined
      }
    />
  )
}
