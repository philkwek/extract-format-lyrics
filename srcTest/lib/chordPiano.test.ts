import { describe, expect, it } from 'vitest'
import { chordPianoVoicing, pianoKeyboardLayout } from '../../src/lib/chordPiano'

function notes(chord: string) {
  return chordPianoVoicing(chord)?.noteNames
}

function pitchClasses(chord: string) {
  return chordPianoVoicing(chord)?.notes
}

function keyboardNotes(chord: string) {
  const layout = pianoKeyboardLayout(chordPianoVoicing(chord)!)
  const keys = [...(layout?.whiteKeys ?? []), ...(layout?.blackKeys ?? [])]
  return (layout?.activeOffsets ?? []).map(
    (offset) => keys.find((key) => key.offset === offset)?.name,
  )
}

describe('chordPianoVoicing', () => {
  it('spells common major and minor triads from the root', () => {
    expect(notes('C')).toEqual(['C', 'E', 'G'])
    expect(notes('Am')).toEqual(['A', 'C', 'E'])
    expect(notes('Bb')).toEqual(['Bb', 'D', 'F'])
    expect(notes('Cm')).toEqual(['C', 'Eb', 'G'])
    expect(notes('Bm')).toEqual(['B', 'D', 'F#'])
  })

  it('handles sevenths and chord extensions', () => {
    expect(notes('F#m7')).toEqual(['F#', 'A', 'C#', 'E'])
    expect(notes('Gadd9')).toEqual(['G', 'B', 'D', 'A'])
    expect(notes('C7b5')).toEqual(['C', 'E', 'Gb', 'Bb'])
    expect(notes('C6/9')).toEqual(['C', 'E', 'G', 'A', 'D'])
    expect(notes('Cmaj7#11')).toEqual(['C', 'E', 'G', 'B', 'F#'])
  })

  it('keeps slash-bass notes visible without duplicating chord tones', () => {
    const slashInChord = chordPianoVoicing('D/F#')
    expect(slashInChord?.noteNames).toEqual(['D', 'F#', 'A'])
    expect(slashInChord?.bass).toBe(6)
    expect(slashInChord?.bassName).toBe('F#')

    const extraBass = chordPianoVoicing('C/Bb')
    expect(extraBass?.noteNames).toEqual(['C', 'E', 'G', 'Bb'])
    expect(extraBass?.notes).toEqual([0, 4, 7, 10])
  })

  it('uses playable spellings for diminished sevenths', () => {
    expect(pitchClasses('Bdim7')).toEqual([11, 2, 5, 8])
    expect(notes('Bdim7')).toEqual(['B', 'D', 'F', 'Ab'])
  })

  it('returns null for non-chord tokens', () => {
    expect(chordPianoVoicing('N.C.')).toBeNull()
    expect(chordPianoVoicing('')).toBeNull()
    expect(chordPianoVoicing('hello')).toBeNull()
  })
})

describe('pianoKeyboardLayout', () => {
  it('draws two octaves starting on C or F in root position', () => {
    const aLayout = pianoKeyboardLayout(chordPianoVoicing('A')!)!
    expect(aLayout.startName).toBe('F')
    expect(aLayout.whiteKeys).toHaveLength(15)
    expect(aLayout.blackKeys).toHaveLength(10)
    expect(aLayout.activeOffsets).toEqual([4, 8, 11])
    expect(keyboardNotes('A')).toEqual(['A', 'C#', 'E'])

    const cLayout = pianoKeyboardLayout(chordPianoVoicing('C')!)!
    expect(cLayout.startName).toBe('C')
    expect(keyboardNotes('C')).toEqual(['C', 'E', 'G'])
    expect(keyboardNotes('G')).toEqual(['G', 'B', 'D'])
    expect(keyboardNotes('Bm7')).toEqual(['B', 'D', 'F#', 'A'])
    expect(keyboardNotes('Gadd9')).toEqual(['G', 'B', 'D', 'A'])
  })

  it('places slash basses below the root', () => {
    expect(keyboardNotes('A/C#')).toEqual(['C#', 'A', 'C#', 'E'])
    expect(keyboardNotes('C/G')).toEqual(['G', 'C', 'E', 'G'])
    expect(pianoKeyboardLayout(chordPianoVoicing('A/C#')!)!.startName).toBe('C')
    expect(pianoKeyboardLayout(chordPianoVoicing('C/G')!)!.startName).toBe('F')
  })
})
