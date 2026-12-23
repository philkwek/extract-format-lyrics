import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Volume2 } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { PAD_KEYS, resolvePadKey, type PadKey } from '../lib/ambientPadPlayer'
import type { PadKeyMode } from '../lib/sessionStore'
import { getPopoverMotion } from '../lib/uiMotion'
import { SegmentedControl } from './ui'

interface PadControlsProps {
  currentKey?: string | null
  padKeyMode?: PadKeyMode
  customPadKey?: PadKey | null
  isPadPlaying?: boolean
  isPadLoading?: boolean
  onChangePadKeyMode?: (mode: PadKeyMode) => void
  onSelectCustomPadKey?: (key: PadKey) => void
  onTogglePad?: () => void
  variant?: 'default' | 'fullscreen'
}

export default function PadControls({
  currentKey,
  padKeyMode = 'match',
  customPadKey,
  isPadPlaying,
  isPadLoading,
  onChangePadKeyMode,
  onSelectCustomPadKey,
  onTogglePad,
  variant = 'default',
}: PadControlsProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const openedByHover = useRef(false)
  const reduceMotion = useReducedMotion()
  const popoverMotion = getPopoverMotion(Boolean(reduceMotion))

  const resolvedCustomKey: PadKey = customPadKey ?? resolvePadKey(currentKey) ?? 'C'
  const effectivePadKey = padKeyMode === 'custom' ? resolvedCustomKey : currentKey
  const canPlayPad = Boolean(resolvePadKey(effectivePadKey))

  useEffect(() => {
    if (!isMenuOpen) return
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isMenuOpen])

  if (!onTogglePad || (!onChangePadKeyMode && !canPlayPad && !isPadPlaying)) return null

  const keyDisplay = effectivePadKey ?? '—'
  // The last song's pad plays on when this song has no pad key, so don't name this song's key.
  const playingKey = canPlayPad ? keyDisplay : null
  const buttonLabel = !isPadPlaying
    ? `Play pads in ${keyDisplay}`
    : playingKey
      ? `Pads playing in ${playingKey}`
      : 'Pads playing'
  const ariaLabel = !isPadPlaying
    ? 'Play ambient pad'
    : playingKey
      ? `Pads playing (${playingKey})`
      : 'Pads playing'

  return (
    <div
      ref={containerRef}
      className="relative inline-flex items-center"
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse' && onChangePadKeyMode && !isMenuOpen) {
          openedByHover.current = true
          setIsMenuOpen(true)
        }
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse' && openedByHover.current) {
          openedByHover.current = false
          setIsMenuOpen(false)
        }
      }}
    >
      <div
        className={`inline-flex h-8 items-center overflow-hidden rounded-[0.7rem] border transition pointer-coarse:h-11 ${
          isPadPlaying
            ? 'text-ui-on-accent border-transparent bg-[var(--ui-accent)] shadow-xs'
            : 'border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-[var(--ui-text)] shadow-2xs hover:border-[var(--ui-border-strong)]'
        }`}
      >
        {(canPlayPad || isPadPlaying) && (
          <button
            type="button"
            onClick={onTogglePad}
            disabled={isPadLoading}
            aria-pressed={Boolean(isPadPlaying)}
            aria-label={ariaLabel}
            title={
              isPadPlaying
                ? playingKey
                  ? `Stop ambient pad (${playingKey})`
                  : 'Stop ambient pad'
                : `Play ambient pad in ${effectivePadKey}`
            }
            className={`inline-flex h-full cursor-pointer items-center gap-1.5 px-2.5 text-[0.78rem] leading-none font-[650] transition-[background-color,transform] duration-100 ease-out select-none active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 ${
              isPadPlaying
                ? 'hover:bg-[var(--ui-accent-strong)]'
                : 'hover:bg-[color-mix(in_srgb,var(--ui-accent)_8%,var(--ui-surface-raised))]'
            }`}
          >
            {isPadLoading ? (
              <span className="ui-spinner" aria-hidden="true" />
            ) : (
              <Volume2 size={14} />
            )}
            {variant === 'fullscreen' ? (
              <>
                <span className="lg:hidden">{isPadPlaying ? 'Stop pad' : 'Pad'}</span>
                <span className="hidden lg:inline">{buttonLabel}</span>
              </>
            ) : (
              <span>{buttonLabel}</span>
            )}
          </button>
        )}

        {onChangePadKeyMode && (
          <button
            type="button"
            onClick={() => {
              // A click on a hover-opened menu keeps it open instead of closing it.
              if (openedByHover.current) openedByHover.current = false
              else setIsMenuOpen((prev) => !prev)
            }}
            aria-label="Change pad key"
            aria-expanded={isMenuOpen}
            title="Change pad key"
            className={`inline-flex h-full cursor-pointer items-center justify-center border-l px-1.5 transition-[background-color,color,transform] duration-100 ease-out select-none active:scale-[0.95] ${
              isPadPlaying
                ? 'border-white/20 hover:bg-[var(--ui-accent-strong)] dark:border-black/20'
                : 'border-[var(--ui-border)] text-[var(--ui-text-muted)] hover:bg-[color-mix(in_srgb,var(--ui-accent)_8%,var(--ui-surface-raised))] hover:text-[var(--ui-text)]'
            }`}
          >
            <ChevronDown
              size={13}
              className={`transition-transform duration-200 ease-out ${isMenuOpen ? 'rotate-180' : ''}`}
            />
          </button>
        )}
      </div>

      {isMenuOpen && onChangePadKeyMode && (
        <div aria-hidden="true" className="absolute inset-x-0 top-full h-3" />
      )}

      <AnimatePresence>
        {isMenuOpen && onChangePadKeyMode && (
          <motion.div
            role="dialog"
            aria-label="Pad key settings"
            initial={popoverMotion.initial}
            animate={popoverMotion.animate}
            exit={popoverMotion.exit}
            transition={popoverMotion.transition}
            className="ui-popover absolute top-full left-1/2 z-30 mt-1.5 flex w-[11.25rem] -translate-x-1/2 flex-col gap-1.5 p-2"
          >
            <SegmentedControl
              label="Pads Key"
              value={padKeyMode}
              onChange={onChangePadKeyMode}
              className="ui-segmented--compact ui-segmented--full"
              options={[
                { value: 'match', label: 'Match Key' },
                { value: 'custom', label: 'Custom' },
              ]}
            />
            {padKeyMode === 'custom' && onSelectCustomPadKey && (
              <div role="group" aria-label="Custom pad key" className="grid grid-cols-4 gap-1 pt-0.5">
                {PAD_KEYS.map((k) => {
                  const isActive = k === resolvedCustomKey
                  return (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => onSelectCustomPadKey(k)}
                      className={`inline-flex h-7 cursor-pointer items-center justify-center rounded-md font-mono text-xs font-bold transition-[background-color,color,transform] duration-100 ease-out active:scale-[0.95] pointer-coarse:min-h-11 ${
                        isActive
                          ? 'text-ui-on-accent bg-[var(--ui-accent)] shadow-2xs'
                          : 'bg-[var(--ui-surface-muted)] text-[var(--ui-text)] hover:bg-[color-mix(in_srgb,var(--ui-accent)_12%,var(--ui-surface-muted))]'
                      }`}
                    >
                      {k}
                    </button>
                  )
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
