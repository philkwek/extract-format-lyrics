import type { ChordPlacement } from '../../types/song'

type Tone = 'screen' | 'print'

interface LyricLineProps {
  text: string
  chords: Array<ChordPlacement & { originalIndex?: number }>
  /** `screen` keeps the app's light/dark colours; `print` is always light paper. */
  tone?: Tone
  onChordClick?: (chordIndex: number, chord: string) => void
  selectedIndex?: number
}

const chordTone: Record<Tone, string> = {
  screen:
    'min-h-[1em] pb-[0.1px] leading-none font-bold text-[#255283] select-none dark:text-amber-400',
  print: 'print-chord min-h-[1em] pb-[0.1px] leading-none font-bold',
}

const lyricTone: Record<Tone, string> = {
  screen: 'leading-relaxed text-neutral-800 select-none dark:text-[#d4d4d4]',
  print: 'print-lyric leading-relaxed',
}

/**
 * Renders a lyric line as segments. Each chord is stacked directly above the
 * slice of lyric text it sits over (text.slice(pos, nextPos)), so chord and
 * lyric share one column and can never drift apart. An empty/whitespace slice
 * is a rest: the column is at least as wide as the chord plus a gap.
 */
export default function LyricLine({
  text,
  chords,
  tone = 'screen',
  onChordClick,
  selectedIndex,
}: LyricLineProps) {
  const sorted = chords
    .map((c, originalIndex) => ({
      ...c,
      originalIndex: c.originalIndex ?? originalIndex,
    }))
    .sort((a, b) => a.pos - b.pos || a.originalIndex - b.originalIndex)

  const segments: { chord?: (typeof sorted)[number]; text: string; start: number }[] = []
  const firstPos =
    sorted.length > 0 ? Math.min(Math.max(sorted[0].pos, 0), text.length) : text.length
  if (firstPos > 0 || sorted.length === 0) {
    segments.push({ text: text.slice(0, firstPos), start: 0 })
  }
  sorted.forEach((c, i) => {
    const start = Math.min(Math.max(c.pos, 0), text.length)
    const next = sorted[i + 1]
    const end = next ? Math.min(Math.max(next.pos, start), text.length) : text.length
    segments.push({ chord: c, text: text.slice(start, end), start })
  })

  return (
    <div className="flex w-max max-w-full items-end font-mono leading-none whitespace-pre">
      {segments.map((seg, i) => {
        const c = seg.chord
        return (
          <span key={i} className="inline-flex shrink-0 flex-col">
            <span className={chordTone[tone]} style={c ? { paddingRight: '1ch' } : undefined}>
              {c ? (
                <span
                  onClick={
                    onChordClick
                      ? (e) => {
                          e.stopPropagation()
                          onChordClick(c.originalIndex, c.chord)
                        }
                      : undefined
                  }
                  title={onChordClick ? 'Click to edit or delete chord' : undefined}
                  className={
                    c.originalIndex === selectedIndex
                      ? '-mx-1 inline-block cursor-pointer rounded bg-[#3368A0] px-1 text-white ring-2 ring-[#3368A0]/40 dark:bg-amber-400 dark:text-black dark:ring-amber-400/40'
                      : onChordClick
                        ? '-mx-0.5 inline-block cursor-pointer rounded border-b border-dashed border-[#3368A0]/70 px-0.5 transition-colors hover:bg-[#3368A0]/15 hover:underline dark:border-amber-500/70 dark:hover:bg-amber-400/25'
                        : undefined
                  }
                >
                  {c.chord}
                </span>
              ) : (
                ' '
              )}
            </span>
            <span className={lyricTone[tone]}>{seg.text || ' '}</span>
          </span>
        )
      })}
    </div>
  )
}
