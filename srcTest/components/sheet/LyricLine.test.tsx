// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import LyricLine from '../../../src/components/sheet/LyricLine'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function segments(container: HTMLElement) {
  return Array.from(container.querySelectorAll<HTMLElement>('.inline-flex.shrink-0.flex-col'))
}

describe('LyricLine', () => {
  it('puts each chord above the slice of lyric it covers', () => {
    const { container } = render(
      <LyricLine
        text="Amazing grace"
        chords={[
          { pos: 0, chord: 'G' },
          { pos: 8, chord: 'C' },
        ]}
      />,
    )

    const rows = segments(container)
    expect(rows).toHaveLength(2)
    expect(rows[0].textContent).toBe('GAmazing ')
    expect(rows[1].textContent).toBe('Cgrace')
  })

  it('keeps a rest column for a chord past the end of the lyric', () => {
    const { container } = render(<LyricLine text="Amazing" chords={[{ pos: 7, chord: 'G' }]} />)

    const rows = segments(container)
    expect(rows).toHaveLength(2)
    expect(rows[1].textContent).toBe('G ')
    expect(rows[1].querySelector('span')?.style.paddingRight).toBe('1ch')
  })

  it('shows chords that sit before the first character', () => {
    const { container } = render(<LyricLine text="grace" chords={[{ pos: -4, chord: 'G' }]} />)

    expect(segments(container)[0].textContent).toBe('Ggrace')
  })

  it('renders split markers and reports the character position', () => {
    const onSplitAt = vi.fn()
    const { getByLabelText } = render(
      <LyricLine text="Amazing grace" chords={[]} splitPositions={[7]} onSplitAt={onSplitAt} />,
    )

    fireEvent.click(getByLabelText('Start a new lyric line before position 7'))
    expect(onSplitAt).toHaveBeenCalledWith(7)
  })

  it('uses the screen colours by default', () => {
    const { container } = render(<LyricLine text="Amazing" chords={[{ pos: 0, chord: 'G' }]} />)

    expect(container.innerHTML).toContain('dark:text-amber-400')
    expect(container.innerHTML).not.toContain('print-chord')
  })

  it('uses the light print colours for paper', () => {
    const { container } = render(
      <LyricLine text="Amazing" chords={[{ pos: 0, chord: 'G' }]} tone="print" />,
    )

    expect(container.innerHTML).toContain('print-chord')
    expect(container.innerHTML).toContain('print-lyric')
    expect(container.innerHTML).not.toContain('dark:')
    expect(container.innerHTML).not.toContain('select-none')
  })
})
