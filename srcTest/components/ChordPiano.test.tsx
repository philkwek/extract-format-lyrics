// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import SongSheet from '../../src/components/SongSheet'
import type { Section } from '../../src/types/song'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const sections: Section[] = [
  {
    type: 'Verse',
    label: 'Verse',
    lines: [
      {
        kind: 'lyric',
        text: 'Amazing grace',
        chords: [
          { pos: 0, chord: 'G' },
          { pos: 8, chord: 'C' },
        ],
      },
      { kind: 'chords-only', chords: ['Am', 'F'] },
    ],
  },
]

function chord(container: HTMLElement, name: string) {
  const element = container.querySelector<HTMLElement>(`[data-chord="${name}"]`)
  expect(element).not.toBeNull()
  return element as HTMLElement
}

describe('SongSheet chord piano tooltip', () => {
  it('shows the piano and notes when hovering a chord, then hides on leave', () => {
    const { container } = render(<SongSheet sections={sections} />)

    fireEvent.pointerOver(chord(container, 'G'), { pointerType: 'mouse' })

    const tooltip = screen.getByRole('tooltip')
    expect(tooltip.textContent).toContain('G')
    expect(tooltip.textContent).toContain('B')
    expect(tooltip.textContent).toContain('D')
    expect(screen.getByRole('img', { name: 'Piano keys for G: G, B, D' })).toBeTruthy()

    fireEvent.pointerOut(chord(container, 'G'), {
      pointerType: 'mouse',
      relatedTarget: document.body,
    })
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('works for chords on chords-only lines too', () => {
    const { container } = render(<SongSheet sections={sections} />)

    fireEvent.pointerOver(chord(container, 'Am'), { pointerType: 'mouse' })

    expect(screen.getByRole('tooltip').textContent).toContain('A')
    expect(screen.getByRole('img', { name: 'Piano keys for Am: A, C, E' })).toBeTruthy()
  })

  it('toggles on tap for touch devices and closes on an outside tap or Escape', () => {
    const { container } = render(<SongSheet sections={sections} />)
    const chordC = chord(container, 'C')

    fireEvent.pointerDown(chordC, { pointerType: 'touch' })
    fireEvent.click(chordC)
    expect(screen.getByRole('tooltip').textContent).toContain('C')

    fireEvent.pointerDown(chordC, { pointerType: 'touch' })
    fireEvent.click(chordC)
    expect(screen.queryByRole('tooltip')).toBeNull()

    fireEvent.pointerDown(chordC, { pointerType: 'touch' })
    fireEvent.click(chordC)
    fireEvent.pointerDown(document.body, { pointerType: 'touch' })
    expect(screen.queryByRole('tooltip')).toBeNull()

    fireEvent.pointerDown(chordC, { pointerType: 'touch' })
    fireEvent.click(chordC)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('does not attach piano hints while editing chords', () => {
    const { container } = render(
      <SongSheet sections={sections} isEditingChords onEditChord={vi.fn()} />,
    )

    expect(container.querySelector('[data-chord]')).toBeNull()
  })
})
