import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { classes } from '../../lib/classes'
import { getPopoverMotion } from '../../lib/uiMotion'

interface ListboxSelectOption<T extends string> {
  value: T
  label: ReactNode
}

interface ListboxSelectProps<T extends string> {
  value: T
  options: Array<ListboxSelectOption<T>>
  onChange: (value: T) => void
  /** Names both the trigger and the list. */
  ariaLabel: string
  /** The small muted label before the value, such as "Key". */
  prefix: ReactNode
  display: ReactNode
  /** Extra pill content after the trigger; call close() before your own action. */
  after?: (close: () => void) => ReactNode
  align?: 'left' | 'right'
  menuClassName?: string
}

export default function ListboxSelect<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  prefix,
  display,
  after,
  align = 'left',
  menuClassName = 'w-44',
}: ListboxSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false)
  const [focusedIndex, setFocusedIndex] = useState(0)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([])
  const listboxId = useId()
  const reduceMotion = useReducedMotion()
  const popoverMotion = getPopoverMotion(Boolean(reduceMotion))
  const activeIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  )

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

  function openList(initialIndex = activeIndex) {
    setFocusedIndex(initialIndex)
    setIsOpen(true)
    requestAnimationFrame(() => {
      optionRefs.current[initialIndex]?.focus()
    })
  }

  function closeList() {
    setIsOpen(false)
    triggerRef.current?.focus()
  }

  function selectOption(optionValue: T) {
    onChange(optionValue)
    closeList()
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
        closeList()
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
          aria-label={ariaLabel}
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
            {prefix}
          </span>
          <span className="text-xs font-bold text-[var(--ui-text)]">{display}</span>
          <ChevronDown
            size={13}
            className={classes(
              'text-[var(--ui-text-muted)] transition-transform duration-200 ease-out',
              isOpen && 'rotate-180',
            )}
          />
        </button>

        {after?.(() => setIsOpen(false))}
      </div>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            tabIndex={-1}
            initial={popoverMotion.initial}
            animate={popoverMotion.animate}
            exit={popoverMotion.exit}
            transition={popoverMotion.transition}
            onKeyDown={handleListKeyDown}
            className={classes(
              'ui-popover absolute top-full z-30 mt-1.5 max-h-60 max-w-[calc(100vw-2rem)] overflow-y-auto p-1',
              align === 'right' ? 'right-0' : 'left-0',
              menuClassName,
            )}
          >
            {options.map((option, index) => {
              const isSelected = option.value === value
              return (
                <button
                  key={option.value}
                  ref={(node) => {
                    optionRefs.current[index] = node
                  }}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => selectOption(option.value)}
                  className={classes(
                    'flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors focus:outline-none pointer-coarse:min-h-11',
                    isSelected
                      ? 'bg-[color-mix(in_srgb,var(--ui-accent)_12%,transparent)] font-semibold text-[var(--ui-text)]'
                      : 'text-[var(--ui-text)] hover:bg-[var(--ui-surface-muted)] focus:bg-[var(--ui-surface-muted)]',
                  )}
                >
                  <span>{option.label}</span>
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
