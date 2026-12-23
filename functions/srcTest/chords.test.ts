import { describe, expect, it } from 'vitest'
import {
  chordLineText,
  chordText,
  isChord,
  isChordLine,
  noteToIndex,
  parseChord,
  removeChordFromLine,
} from '../src/chords'

describe('noteToIndex', () => {
  it('maps natural, sharp and flat notes', () => {
    expect(noteToIndex('C')).toBe(0)
    expect(noteToIndex('F#')).toBe(6)
    expect(noteToIndex('Bb')).toBe(10)
    expect(noteToIndex('Cb')).toBe(11)
    expect(noteToIndex('H')).toBeNull()
  })
})

describe('parseChord', () => {
  it('parses simple chords', () => {
    expect(parseChord('G')).toMatchObject({ root: 7, quality: '', bass: null })
    expect(parseChord('Am')).toMatchObject({ root: 9, quality: 'm' })
  })

  it('parses extended chords and slash chords', () => {
    expect(parseChord('F#m7b5/C')).toMatchObject({ root: 6, quality: 'm7b5', bass: 0 })
    expect(parseChord('Bbmaj7')).toMatchObject({ root: 10, quality: 'maj7' })
    expect(parseChord('Dsus4')).toMatchObject({ root: 2, quality: 'sus4' })
    expect(parseChord('C(add9)')).toMatchObject({ root: 0, quality: '(add9)' })
    expect(parseChord('G/B')).toMatchObject({ root: 7, bass: 11 })
  })

  it('parses 6/9, ma7, mi7, alt and triangle chords', () => {
    expect(parseChord('C6/9/E')).toMatchObject({ quality: '6/9', bassName: 'E' })
    for (const chord of ['C6/9', 'Fma7', 'Dmi7', 'G7alt', 'BbΔ7']) {
      expect(parseChord(chord), chord).not.toBeNull()
    }
    expect(parseChord('C/9')).toBeNull()
  })

  it('rejects words and other non-chords', () => {
    for (const t of ['Hello', 'Amazing', 'Chorus', 'Gone', 'a', '', 'Em7x', 'Bad']) {
      expect(isChord(t)).toBe(false)
    }
  })
})

describe('isChordLine', () => {
  it('detects chord-only lines', () => {
    expect(isChordLine('G   D   Em  C')).toBe(true)
    expect(isChordLine('| Am | F | C | G |')).toBe(true)
  })

  it('reads chords between any common separators', () => {
    for (const line of [
      'Bm7-G-D-A',
      'Bm7 – G → D',
      'Bm7, G, C7(b9,#11)',
      '|Bm7///|G///|',
      '[Bm7][G] {D} <A>',
      '¦Bm7¦G¦',
      'G~ D. A*',
      'GMaj7 DMAJ7 D/f#',
    ]) {
      expect(isChordLine(line), line).toBe(true)
    }
  })

  it('keeps minor dashes with their chord', () => {
    expect(chordText('A- D-7 A-G').trim().split(/\s+/)).toEqual(['A-', 'D-7', 'A', 'G'])
  })

  it('leaves chords inside lyrics alone', () => {
    expect(isChordLine('[G]Oh [C]my')).toBe(false)
  })

  it('rejects lyric lines', () => {
    expect(isChordLine('Amazing grace how sweet the sound')).toBe(false)
    expect(isChordLine('')).toBe(false)
  })
})

describe('chord lines with timing marks', () => {
  const line = { chords: ['G', 'A', 'D'], marks: ['', ' /// | ', ' // ', ' // |'] }

  it('rebuilds the line as written', () => {
    expect(chordLineText(line)).toBe('G /// | A // D // |')
    expect(chordLineText({ chords: ['G', 'A'] })).toBe('G   A')
  })

  it('keeps the beats when a chord is deleted', () => {
    expect(chordLineText(removeChordFromLine(line, 1))).toBe('G /// |  // D // |')
  })
})
