import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { chordPianoVoicing, pianoKeyboardLayout } from '../lib/chordPiano'

interface ChordPianoTooltipProps {
  chord: string
  anchor: DOMRect
}

export default function ChordPianoTooltip({ chord, anchor }: ChordPianoTooltipProps) {
  const voicing = useMemo(() => chordPianoVoicing(chord), [chord])
  const keyboard = useMemo(
    () => (voicing ? pianoKeyboardLayout(voicing) : null),
    [voicing],
  )
  const tooltipRef = useRef<HTMLDivElement | null>(null)
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null)

  useLayoutEffect(() => {
    if (!voicing || !keyboard) return
    const element = tooltipRef.current
    if (!element) return
    const { width, height } = element.getBoundingClientRect()
    const margin = 8
    const gap = 10
    const maxLeft = Math.max(margin, window.innerWidth - width - margin)
    let left = anchor.left + anchor.width / 2 - width / 2
    left = Math.min(Math.max(left, margin), maxLeft)
    let top = anchor.top - height - gap
    if (top < margin) top = anchor.bottom + gap
    top = Math.min(Math.max(top, margin), Math.max(margin, window.innerHeight - height - margin))
    setPosition((current) =>
      current && Math.abs(current.left - left) < 0.5 && Math.abs(current.top - top) < 0.5
        ? current
        : { left, top },
    )
  }, [anchor, keyboard, voicing])

  if (!voicing || !keyboard) return null
  const activeOffsets = new Set(keyboard.activeOffsets)

  return createPortal(
    <div
      ref={tooltipRef}
      role="tooltip"
      style={{
        left: position?.left ?? 0,
        top: position?.top ?? 0,
        visibility: position ? 'visible' : 'hidden',
      }}
      className="border-ui-border bg-ui-surface-raised pointer-events-none fixed z-50 w-[300px] max-w-[calc(100vw-16px)] rounded-xl border p-3 shadow-xl select-none"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-ui-text font-mono text-[13px] leading-none font-bold">{chord}</span>
        <span className="text-ui-text-muted text-[10px] leading-none font-semibold tracking-[0.08em] uppercase">
          Piano
        </span>
      </div>
      <div
        role="img"
        aria-label={`Piano keys for ${chord}: ${voicing.noteNames.join(', ')}`}
        className="relative h-[78px] w-full"
      >
        <div className="flex h-full">
          {keyboard.whiteKeys.map((key) => {
            const active = activeOffsets.has(key.offset)
            return (
              <div
                key={key.offset}
                aria-hidden="true"
                className={`flex min-w-0 flex-1 items-end justify-center rounded-b-[4px] border pb-1 font-mono text-[8px] leading-none font-semibold ${
                  active
                    ? 'border-ui-accent-strong bg-ui-accent text-ui-on-accent'
                    : 'border-neutral-300 bg-white dark:border-neutral-500 dark:bg-neutral-600'
                }`}
              >
                {active ? key.name : ''}
              </div>
            )
          })}
        </div>
        {keyboard.blackKeys.map((key) => {
          const active = activeOffsets.has(key.offset)
          return (
            <div
              key={key.offset}
              aria-hidden="true"
              style={{ left: `${key.leftPercent}%` }}
              className={`absolute top-0 flex h-[58%] w-[4.3%] -translate-x-1/2 items-end justify-center rounded-b-[3px] border pb-[3px] font-mono text-[7px] leading-none font-semibold ${
                active
                  ? 'border-ui-accent-strong bg-ui-accent text-ui-on-accent'
                  : 'border-neutral-700 bg-neutral-900 dark:border-neutral-500 dark:bg-black'
              }`}
            >
              {active ? key.name : ''}
            </div>
          )
        })}
      </div>
      <div className="text-ui-text mt-2 flex min-h-[14px] flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-[11px] leading-none">
        {voicing.noteNames.map((name, index) => (
          <span key={`${name}-${index}`} className="inline-flex items-center gap-1.5">
            {index > 0 && (
              <span aria-hidden="true" className="text-ui-text-muted">
                ·
              </span>
            )}
            {name}
          </span>
        ))}
      </div>
    </div>,
    document.body,
  )
}
