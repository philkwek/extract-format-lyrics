import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Check, ChevronDown, RotateCcw } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { classes } from '../lib/classes'
import { formatOffset, keyOffset, keyOptions, matchKeyOption } from '../lib/keys'
import { parseKey } from '../lib/transpose'
import { getPopoverMotion } from '../lib/uiMotion'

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
  const [isOpen, setIsOpen] = useState(false)
  const [focusedIndex, setFocusedIndex] = useState(0)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
  const listboxId = useId()
  const reduceMotion = useReducedMotion()
  const popoverMotion = getPopoverMotion(Boolean(reduceMotion))

  useEffect(() => {
    if (!isOpen) return
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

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
  const activeIndex = Math.max(0, options.indexOf(activeKey))
  const isModified = activeKey !== matchedOriginal

  function openList(initialIndex = activeIndex) {
    setFocusedIndex(initialIndex)
    setIsOpen(true)
    requestAnimationFrame(() => {
      optionRefs.current[initialIndex]?.focus()
    })
  }

  function selectOption(opt: string) {
    onSelectKey(opt)
    setIsOpen(false)
    triggerRef.current?.focus()
  }

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      openList(isOpen ? (activeIndex + 1) % options.length : activeIndex)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      openList(isOpen ? (activeIndex - 1 + options.length) % options.length : activeIndex)
    }
  }

  function handleListKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    let nextIndex: number
    switch (event.key) {
      case 'ArrowDown':
        nextIndex = (focusedIndex + 1) % options.length
        break
      case 'ArrowUp':
        nextIndex = (focusedIndex - 1 + options.length) % options.length
        break
      case 'Home':
        nextIndex = 0
        break
      case 'End':
        nextIndex = options.length - 1
        break
      case 'Escape':
        event.preventDefault()
        setIsOpen(false)
        triggerRef.current?.focus()
        return
      case 'Tab':
        setIsOpen(false)
        return
      default:
        return
    }
    event.preventDefault()
    setFocusedIndex(nextIndex)
    optionRefs.current[nextIndex]?.focus()
  }

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <div className="inline-flex h-8 items-center rounded-[0.7rem] border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2.5 text-xs shadow-2xs transition hover:border-[var(--ui-border-strong)] pointer-coarse:h-11">
        <button
          ref={triggerRef}
          type="button"
          aria-label="Transpose song"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={isOpen ? listboxId : undefined}
          onClick={() => {
            if (isOpen) setIsOpen(false)
            else openList(activeIndex)
          }}
          onKeyDown={handleTriggerKeyDown}
          className="inline-flex h-full cursor-pointer items-center gap-1.5 bg-transparent py-1 text-xs focus:outline-none"
        >
          <span className="text-[11px] font-semibold text-[var(--ui-text-muted)] select-none">
            Key
          </span>
          <span className="font-mono text-xs font-bold text-[var(--ui-text)]">{activeKey}</span>
          <ChevronDown
            size={13}
            className={classes(
              'text-[var(--ui-text-muted)] transition-transform duration-200 ease-out',
              isOpen && 'rotate-180',
            )}
          />
        </button>

        {isModified && (
          <button
            type="button"
            onClick={() => {
              setIsOpen(false)
              onReset()
            }}
            title={`Reset to original key (${matchedOriginal})`}
            aria-label={`Reset to original key (${matchedOriginal})`}
            className="-mr-1 ml-1 inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-md text-[var(--ui-text-muted)] transition-[color,background-color,transform] duration-100 ease-out hover:bg-[var(--ui-surface-muted)] hover:text-[var(--ui-text)] active:scale-[0.92]"
          >
            <RotateCcw size={12} />
          </button>
        )}
      </div>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            id={listboxId}
            role="listbox"
            aria-label="Transpose song"
            tabIndex={-1}
            initial={popoverMotion.initial}
            animate={popoverMotion.animate}
            exit={popoverMotion.exit}
            transition={popoverMotion.transition}
            onKeyDown={handleListKeyDown}
            className="ui-popover absolute top-full left-0 z-30 mt-1.5 max-h-60 w-44 max-w-[calc(100vw-2rem)] overflow-y-auto p-1"
          >
            {options.map((opt, index) => {
              const optOffset = keyOffset(matchedOriginal, opt)
              const optOffsetLabel = formatOffset(optOffset)
              const isOriginalOption = opt === matchedOriginal
              const isSelected = opt === activeKey
              return (
                <button
                  key={opt}
                  ref={(node) => {
                    optionRefs.current[index] = node
                  }}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => selectOption(opt)}
                  className={classes(
                    'flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors focus:outline-none pointer-coarse:min-h-11',
                    isSelected
                      ? 'bg-[color-mix(in_srgb,var(--ui-accent)_12%,transparent)] font-semibold text-[var(--ui-text)]'
                      : 'text-[var(--ui-text)] hover:bg-[var(--ui-surface-muted)] focus:bg-[var(--ui-surface-muted)]',
                  )}
                >
                  <span className="font-mono">
                    {opt}{' '}
                    <span className="font-sans text-[var(--ui-text-muted)]">
                      {isOriginalOption ? '(Orig)' : `(${optOffsetLabel})`}
                    </span>
                  </span>
                  {isSelected && (
                    <Check size={13} aria-hidden="true" className="text-[var(--ui-accent)]" />
                  )}
                </button>
              )
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
