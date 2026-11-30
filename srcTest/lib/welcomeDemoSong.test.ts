import { describe, expect, it } from 'vitest'
import type { Line } from '../../src/types/song'
import { welcomeDemoSong } from '../../src/lib/welcomeDemoSong'

function lyricLines(lines: Line[]) {
  return lines.filter((line): line is Extract<Line, { kind: 'lyric' }> => line.kind === 'lyric')
}

describe('welcomeDemoSong', () => {
  it('places every chord inside its lyric line', () => {
    const lines = welcomeDemoSong.sections.flatMap((section) => lyricLines(section.lines))

    expect(lines.length).toBeGreaterThan(0)
    for (const line of lines) {
      for (const chord of line.chords) {
        expect(chord.chord.length).toBeGreaterThan(0)
        expect(chord.pos).toBeGreaterThanOrEqual(0)
        expect(chord.pos).toBeLessThanOrEqual(line.text.length)
      }
    }
  })

  it('puts the first chord on the first character and the second at the offset', () => {
    const firstLine = welcomeDemoSong.sections[0]?.lines[0]
    expect(firstLine).toEqual({
      kind: 'lyric',
      text: 'Lorem ipsum dolor sit amet,',
      chords: [
        { pos: 0, chord: 'G' },
        { pos: 22, chord: 'C2' },
      ],
    })
  })

  it('has the same section and line shape in its simplified version', () => {
    const simplified = welcomeDemoSong.simplifiedSections
    expect(welcomeDemoSong.simplifiedSource).toBe('official')
    expect(simplified).toBeDefined()
    expect(simplified).toHaveLength(welcomeDemoSong.sections.length)

    simplified?.forEach((section, sectionIndex) => {
      const original = welcomeDemoSong.sections[sectionIndex]
      expect(section.type).toBe(original?.type)
      expect(section.label).toBe(original?.label)
      expect(section.lines).toHaveLength(original?.lines.length ?? -1)

      section.lines.forEach((line, lineIndex) => {
        const originalLine = original?.lines[lineIndex]
        if (line.kind !== 'lyric' || originalLine?.kind !== 'lyric') return
        expect(line.text).toBe(originalLine.text)
        expect(line.chords).toHaveLength(originalLine.chords.length)
      })
    })
  })

  it('reduces each chord to its root and optional minor', () => {
    const originalChords = welcomeDemoSong.sections.flatMap((section) =>
      section.lines.flatMap((line) =>
        line.kind === 'lyric' ? line.chords.map((chord) => chord.chord) : [],
      ),
    )
    const simplifiedChords = welcomeDemoSong.simplifiedSections?.flatMap((section) =>
      section.lines.flatMap((line) =>
        line.kind === 'lyric' ? line.chords.map((chord) => chord.chord) : [],
      ),
    )

    expect(originalChords).toContain('C2')
    expect(originalChords).toContain('Em7')
    expect(originalChords).toContain('Dsus')
    expect(originalChords).toContain('G/B')
    expect(simplifiedChords).toEqual(
      originalChords.map((chord) => chord.match(/^[A-G][#b]?m?/)?.[0] ?? chord),
    )
  })
})
