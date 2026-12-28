import type { Line, Section } from '../types/song'

type LyricLine = Extract<Line, { kind: 'lyric' }>

/** Returns the start index of every word that can begin a new lyric line. */
export function getLyricSplitPositions(line: Line): number[] {
  if (line.kind !== 'lyric') return []

  const positions: number[] = []
  for (let index = 1; index < line.text.length; index++) {
    if (/\s/.test(line.text[index - 1]) && !/\s/.test(line.text[index])) {
      positions.push(index)
    }
  }
  return positions
}

/** Rejoins two adjacent lyric lines and restores the second line's chord offsets. */
export function mergeLyricLines(first: Line, second: Line): LyricLine | null {
  if (first.kind !== 'lyric' || second.kind !== 'lyric') return null

  return {
    kind: 'lyric',
    text: first.text + second.text,
    ...(first.splitFromPrevious ? { splitFromPrevious: true } : {}),
    chords: [
      ...first.chords.map((chord) => ({ ...chord })),
      ...second.chords.map((chord) => ({ ...chord, pos: chord.pos + first.text.length })),
    ],
  }
}

/** Merges a lyric line with the adjacent lyric line immediately before it. */
export function mergeSectionLyricLineWithPrevious(
  sections: Section[],
  sectionIndex: number,
  lineIndex: number,
): Section[] | null {
  if (lineIndex <= 0) return null
  const section = sections[sectionIndex]
  const mergedLine =
    section && mergeLyricLines(section.lines[lineIndex - 1], section.lines[lineIndex])
  if (!mergedLine) return null

  return sections.map((currentSection, currentSectionIndex) => {
    if (currentSectionIndex !== sectionIndex) return currentSection
    return {
      ...currentSection,
      lines: [
        ...currentSection.lines.slice(0, lineIndex - 1),
        mergedLine,
        ...currentSection.lines.slice(lineIndex + 1),
      ],
    }
  })
}
