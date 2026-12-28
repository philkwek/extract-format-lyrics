import { describe, expect, it } from 'vitest'
import {
  getLyricSplitPositions,
  mergeLyricLines,
  mergeSectionLyricLineWithPrevious,
} from '../../src/lib/lineSplit'
import type { Line, Section } from '../../src/types/song'

const lyricLine: Line = {
  kind: 'lyric',
  text: 'Amazing grace how sweet',
  chords: [
    { chord: 'G', pos: 0 },
    { chord: 'C', pos: 8 },
    { chord: 'D', pos: 14 },
  ],
}

const firstHalf: Line = {
  kind: 'lyric',
  text: 'Amazing grace ',
  chords: [
    { chord: 'G', pos: 0 },
    { chord: 'C', pos: 8 },
  ],
}

const secondHalf: Line = {
  kind: 'lyric',
  text: 'how sweet',
  splitFromPrevious: true,
  chords: [{ chord: 'D', pos: 0 }],
}

describe('lineSplit', () => {
  it('offers only boundaries between words', () => {
    expect(getLyricSplitPositions(lyricLine)).toEqual([8, 14, 18])
    expect(getLyricSplitPositions({ kind: 'tab', raw: 'e|---0---|' })).toEqual([])
  })

  it('rejoins a split line without losing text or chord offsets', () => {
    expect(mergeLyricLines(firstHalf, secondHalf)).toEqual(lyricLine)
  })

  it('keeps the merge marker when the first line was itself split off', () => {
    const merged = mergeLyricLines({ ...firstHalf, splitFromPrevious: true }, secondHalf)
    expect(merged?.splitFromPrevious).toBe(true)
  })

  it('merges only the requested section line', () => {
    const sections: Section[] = [{ type: 'Verse', label: 'Verse', lines: [firstHalf, secondHalf] }]
    expect(mergeSectionLyricLineWithPrevious(sections, 0, 1)?.[0].lines).toEqual([lyricLine])
    expect(mergeSectionLyricLineWithPrevious(sections, 0, 0)).toBeNull()
  })
})
