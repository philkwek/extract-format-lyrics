import { describe, it, expect } from 'vitest'
import {
  detectSectionHeader,
  extractChordsWithPositions,
  normalizeSongText,
  deduplicateSongSections,
  inferKeyFromChords,
  isTabLine,
} from '../src/normalizer.js'

describe('detectSectionHeader', () => {
  it('detects bracketed section headers', () => {
    expect(detectSectionHeader('[Verse 1]')).toEqual({ type: 'Verse', label: 'Verse 1' })
    expect(detectSectionHeader('[Chorus]')).toEqual({ type: 'Chorus', label: 'Chorus' })
    expect(detectSectionHeader('[Pre-Chorus 2]')).toEqual({
      type: 'Pre-Chorus',
      label: 'Pre-Chorus 2',
    })
    expect(detectSectionHeader('[Bridge]')).toEqual({ type: 'Bridge', label: 'Bridge' })
    expect(detectSectionHeader('[Intro]')).toEqual({ type: 'Intro', label: 'Intro' })
    expect(detectSectionHeader('[Outro]')).toEqual({ type: 'Outro', label: 'Outro' })
  })

  it('detects unbracketed section headers with colons', () => {
    expect(detectSectionHeader('Verse 1:')).toEqual({ type: 'Verse', label: 'Verse 1' })
    expect(detectSectionHeader('Chorus:')).toEqual({ type: 'Chorus', label: 'Chorus' })
    expect(detectSectionHeader('Intro:')).toEqual({ type: 'Intro', label: 'Intro' })
  })

  it('returns null for lyric lines or chords', () => {
    expect(detectSectionHeader('Amazing grace how sweet the sound')).toBeNull()
    expect(detectSectionHeader('G   C   D   G')).toBeNull()
  })

  it('keeps a lyric that starts with a section word', () => {
    expect(detectSectionHeader('Bridge over the quiet water')).toBeNull()
    expect(detectSectionHeader('Verse A')).toEqual({ type: 'Verse', label: 'Verse A' })
    expect(detectSectionHeader('Chorus (x2)')).toEqual({ type: 'Chorus', label: 'Chorus (x2)' })
  })

  it('treats a line in round brackets as an echo unless it names a section', () => {
    expect(detectSectionHeader('(walk the river road)')).toBeNull()
    expect(detectSectionHeader('(x2)')).toBeNull()
    expect(detectSectionHeader('(Bridge)')).toEqual({ type: 'Other', label: 'Bridge' })
  })
})

describe('isTabLine', () => {
  it('detects standard guitar tab lines', () => {
    expect(isTabLine('e|---0--1--3---|')).toBe(true)
    expect(isTabLine('B|---1---------|')).toBe(true)
    expect(isTabLine('|--3--2--0--|')).toBe(true)
  })

  it('rejects regular lyrics or chords', () => {
    expect(isTabLine('G   D/F#   Em7')).toBe(false)
    expect(isTabLine('Hello darkness my old friend')).toBe(false)
  })
})

describe('extractChordsWithPositions', () => {
  it('extracts chord symbols with character offsets', () => {
    const chordLine = 'G       C        D'
    const chords = extractChordsWithPositions(chordLine)
    expect(chords).toEqual([
      { pos: 0, chord: 'G' },
      { pos: 8, chord: 'C' },
      { pos: 17, chord: 'D' },
    ])
  })

  it('keeps chords in brackets, with stars or against bar lines, in their own column', () => {
    expect(extractChordsWithPositions('|G   (C)  D*  (To Chorus)')).toEqual([
      { pos: 1, chord: 'G' },
      { pos: 6, chord: 'C' },
      { pos: 10, chord: 'D' },
    ])
  })
})

describe('normalizeSongText', () => {
  it('converts chord-over-lyric text into structured sections', () => {
    const raw = `
[Verse 1]
G        C
Amazing grace how sweet
D         G
That saved a wretch

[Chorus]
C   G
My chains are gone
D
I've been set free
`
    const sections = normalizeSongText(raw)
    expect(sections.length).toBe(2)
    expect(sections[0].type).toBe('Verse')
    expect(sections[0].label).toBe('Verse 1')
    expect(sections[0].lines.length).toBe(2)

    const line1 = sections[0].lines[0]
    expect(line1.kind).toBe('lyric')
    if (line1.kind === 'lyric') {
      expect(line1.text).toBe('Amazing grace how sweet')
      expect(line1.chords).toEqual([
        { pos: 0, chord: 'G' },
        { pos: 9, chord: 'C' },
      ])
    }
  })

  it('keeps chords written on the header line', () => {
    expect(normalizeSongText('[Intro] G D Em C\n\nVerse 1\nG\nsmall lamp glowing')).toMatchObject([
      { label: 'Intro', lines: [{ kind: 'chords-only', chords: ['G', 'D', 'Em', 'C'] }] },
      { label: 'Verse 1', lines: [{ text: 'small lamp glowing' }] },
    ])
  })

  it('reads bar lines and strums as chords and keeps the timing', () => {
    expect(normalizeSongText('[Verse]\n| G / / / | C / / / |\n[Chorus]\nG\nhello')[0].lines).toEqual([
      { kind: 'chords-only', chords: ['G', 'C'], marks: ['| ', ' / / / | ', ' / / / |'] },
    ])
  })

  it('keeps repeated bars, which are timing and not duplicates', () => {
    const bar = 'G ///// |'
    expect(normalizeSongText(`[Intro]\n${bar}\n${bar}`)[0].lines).toHaveLength(2)
  })

  it('adds no marks to a plain chord line', () => {
    expect(normalizeSongText('[Intro]\nG  C')[0].lines).toEqual([
      { kind: 'chords-only', chords: ['G', 'C'] },
    ])
  })

  it('keeps cues and repeats on a chord line', () => {
    expect(normalizeSongText('[Intro]\nNC G  C (To Chorus) x4')[0].lines).toEqual([
      { kind: 'chords-only', chords: ['G', 'C'], marks: ['NC ', '  ', ' (To Chorus) x4'] },
    ])
  })

  it('keeps cues and repeats above a lyric', () => {
    expect(normalizeSongText('[Verse]\nN.C.  | G   D  x2\nsmall lamp glowing')[0].lines).toEqual([
      {
        kind: 'lyric',
        text: 'small lamp glowing',
        chords: [
          { pos: 0, chord: 'N.C.' },
          { pos: 8, chord: 'G' },
          { pos: 12, chord: 'D' },
          { pos: 15, chord: 'x2' },
        ],
      },
    ])
  })

  it('reads a line of bracketed chords as chords, not as a header', () => {
    expect(normalizeSongText('[Intro]\n[Bm7] [G] [D]')).toEqual([
      {
        type: 'Intro',
        label: 'Intro',
        lines: [{ kind: 'chords-only', chords: ['Bm7', 'G', 'D'], marks: ['[', '] [', '] [', ']'] }],
      },
    ])
  })

  it('uses chord tags for chords it cannot read by itself', () => {
    expect(
      normalizeSongText('[Intro] |[ch]bm7[/ch]!|[ch]G[/ch]|\n[ch]g[/ch]   [ch]d[/ch]\nsmall lamp'),
    ).toMatchObject([
      {
        label: 'Intro',
        lines: [
          { chords: ['bm7', 'G'], marks: ['|', '!|', '|'] },
          {
            text: 'small lamp',
            chords: [
              { pos: 0, chord: 'g' },
              { pos: 4, chord: 'd' },
            ],
          },
        ],
      },
    ])
  })

  it('removes chord tags without splitting chords or labels', () => {
    expect(
      normalizeSongText('[Chorus [ch]A[/ch]]\n[ch]G[/ch]/[ch]B[/ch]  [ch]D[/ch]  [ch]C'),
    ).toEqual([
      {
        type: 'Chorus',
        label: 'Chorus A',
        lines: [{ kind: 'chords-only', chords: ['G/B', 'D', 'C'] }],
      },
    ])
  })

  it('handles chords-only lines and tabs', () => {
    const raw = `
[Intro]
G  C  D  G

e|---0-1-3---|
`
    const sections = normalizeSongText(raw)
    expect(sections.length).toBe(1)
    expect(sections[0].lines[0]).toEqual({
      kind: 'chords-only',
      chords: ['G', 'C', 'D', 'G'],
    })
    expect(sections[0].lines[1]).toEqual({
      kind: 'tab',
      raw: 'e|---0-1-3---|',
    })
  })
})

describe('inferKeyFromChords', () => {
  it('infers key from chord occurrences and first/last chord', () => {
    const raw = `
[Verse 1]
G        C
Amazing grace how sweet
D         G
That saved a wretch
`
    const sections = normalizeSongText(raw)
    const key = inferKeyFromChords(sections)
    expect(key).toBe('G')
  })
})

describe('deduplication of lines', () => {
  it('removes duplicate contiguous lines with identical chords', () => {
    const raw = `
[Chorus]
C        G
Hallelujah
C        G
Hallelujah
`
    const sections = normalizeSongText(raw)
    expect(sections[0].lines.length).toBe(1)
    expect(sections[0].lines[0]).toEqual({
      kind: 'lyric',
      text: 'Hallelujah',
      chords: [
        { pos: 0, chord: 'C' },
        { pos: 9, chord: 'G' },
      ],
    })
  })

  it('preserves duplicate lyrics that have DIFFERENT chords', () => {
    const raw = `
[Chorus]
C        G
Hallelujah
Am       F
Hallelujah
`
    const sections = normalizeSongText(raw)
    expect(sections[0].lines.length).toBe(2)
    expect(sections[0].lines[0]).toEqual({
      kind: 'lyric',
      text: 'Hallelujah',
      chords: [
        { pos: 0, chord: 'C' },
        { pos: 9, chord: 'G' },
      ],
    })
    expect(sections[0].lines[1]).toEqual({
      kind: 'lyric',
      text: 'Hallelujah',
      chords: [
        { pos: 0, chord: 'Am' },
        { pos: 9, chord: 'F' },
      ],
    })
  })

  it('groups duplicate sections with identical lyrics and chords while preserving flow', () => {
    const raw = `
[Instrumental]
G   A   D

[Bridge]
G A        D
I, I'm lifting both of my hands
           Bm        A
You gave me chance after chance
G A        D
I, I'm giving all that I am
           Bm        A
You gave me chance after chance

[Bridge]
G A        D
I, I'm lifting both of my hands
           Bm        A
You gave me chance after chance
G A        D
I, I'm giving all that I am
           Bm        A
You gave me chance after chance

[Chorus 1]
D
All my life
`
    const normalized = normalizeSongText(raw)
    expect(normalized).toHaveLength(4)

    const { sections, flow } = deduplicateSongSections(normalized)
    expect(sections).toHaveLength(3)
    expect(sections[0].label).toBe('Instrumental')
    expect(sections[1].label).toBe('Bridge')
    expect(sections[2].label).toBe('Chorus 1')
    expect(flow).toEqual([0, 1, 1, 2])
  })

  it('removes duplicate lines separated by blank lines', () => {
    const raw = `
[Chorus]
C        G
Hallelujah

C        G
Hallelujah
`
    const sections = normalizeSongText(raw)
    expect(sections[0].lines.length).toBe(1)
    expect(sections[0].lines[0].text).toBe('Hallelujah')
  })

  it('removes repeated multi-line stanzas within a section', () => {
    const raw = `
[Bridge]
G A        D
I, I'm lifting both of my hands
           Bm        A
You gave me chance after chance
G A        D
I, I'm lifting both of my hands
           Bm        A
You gave me chance after chance
`
    const sections = normalizeSongText(raw)
    expect(sections[0].lines.length).toBe(2)
    expect(sections[0].lines[0].text).toBe("I, I'm lifting both of my hands")
    expect(sections[0].lines[1].text).toBe('You gave me chance after chance')
  })
})

describe('deduplicateSongSections', () => {
  it('groups identical sections across the song and preserves every occurrence', () => {
    const sections = normalizeSongText(`
[Verse 1]
G
First verse

[Chorus]
C
Same chorus

[Verse 2]
D
Second verse

[Chorus]
C
Same chorus
`)
    const { sections: unique, flow } = deduplicateSongSections(sections)
    expect(unique.map((section) => section.label)).toEqual(['Verse 1', 'Chorus', 'Verse 2'])
    expect(flow).toEqual([0, 1, 2, 1])
  })

  it('does not merge identical lyrics with different section types', () => {
    const { sections, flow } = deduplicateSongSections([
      { type: 'Verse', label: 'Verse', lines: [{ kind: 'lyric', text: 'Same words', chords: [] }] },
      {
        type: 'Chorus',
        label: 'Chorus',
        lines: [{ kind: 'lyric', text: 'Same words', chords: [] }],
      },
    ])
    expect(sections).toHaveLength(2)
    expect(flow).toEqual([0, 1])
  })

  it('keeps adjacent duplicate occurrences in flow', () => {
    const section = {
      type: 'Chorus' as const,
      label: 'Chorus',
      lines: [{ kind: 'lyric' as const, text: 'Twice', chords: [] }],
    }
    const { sections, flow } = deduplicateSongSections([section, { ...section }])
    expect(sections).toHaveLength(1)
    expect(flow).toEqual([0, 0])
  })
})
