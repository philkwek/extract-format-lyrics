import { parseChord } from './chords'

export interface ChordPianoVoicing {
  /** Pitch classes (C = 0) to highlight, in chord-tone order. */
  notes: number[]
  /** Spelled note names matching `notes`. */
  noteNames: string[]
  /** Spelled note name by pitch class, for labels on the keyboard. */
  namesByPitchClass: Record<number, string>
  root: number
  bass: number | null
  bassName: string | null
}

interface ChordTone {
  semitone: number
  /** Letter offset from the chord root (0 = root letter, 2 = third, 4 = fifth, ...). */
  degree: number
}

const LETTER_NAMES = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
const LETTER_PITCH_CLASSES = [0, 2, 4, 5, 7, 9, 11]
const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

function normalizeQuality(quality: string): string {
  return quality
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .replace(/Δ/g, 'maj')
    .replace(/°/g, 'dim')
    .replace(/ø/g, 'm7b5')
    .replace(/\+/g, 'aug')
    .replace(/Maj|MAJ/g, 'maj')
    .replace(/M/g, 'maj')
    .toLowerCase()
    .replace(/^ma(?=\d)/, 'maj')
    .replace(/^min/, 'm')
    .replace(/^mi(?=\d|$)/, 'm')
    .replace(/^-/, 'm')
}

function chordTones(rawQuality: string): ChordTone[] {
  const quality = normalizeQuality(rawQuality)
  const diminished = /dim/.test(quality)
  const augmented = /aug/.test(quality)
  const minor = /^m(?!aj)/.test(quality)
  const sus2 = /sus2/.test(quality)
  const sus4 = /sus4|sus(?!2)/.test(quality)
  const noThird = /no3/.test(quality) || /^5($|[^0-9])/.test(quality)

  const tones = new Map<string, ChordTone>()
  tones.set('root', { semitone: 0, degree: 0 })
  if (sus2) tones.set('third', { semitone: 2, degree: 1 })
  else if (sus4) tones.set('third', { semitone: 5, degree: 3 })
  else if (!noThird) {
    tones.set('third', {
      semitone: minor || diminished ? 3 : 4,
      degree: 2,
    })
  }
  tones.set('fifth', {
    semitone: diminished ? 6 : augmented ? 8 : 7,
    degree: 4,
  })

  const sixNine = /6\/9/.test(quality)
  const add9 = /add9|add2/.test(quality)
  const add11 = /add4|add11/.test(quality)
  const add13 = /add13|add6/.test(quality)
  const extensions = quality.replace(/6\/9/g, '').replace(/add(?:2|4|6|9|11|13)/g, '')
  const majorSeventh = /maj7|maj9|maj11|maj13/.test(quality)
  const dimSeventh = /dim7/.test(quality)
  const has13 = /(^|[^#b])13/.test(extensions)
  const has11 = /(^|[^#b])11/.test(extensions)
  const has9 = /(^|[^#b])9/.test(extensions)
  const has7 = majorSeventh || dimSeventh || /(^|[^#b])7/.test(extensions) || has9 || has11 || has13
  const has6 = sixNine || /(^|[^#b])6/.test(extensions)

  if (has7) {
    tones.set('seventh', {
      semitone: dimSeventh ? 9 : majorSeventh ? 11 : 10,
      degree: 6,
    })
  }
  if (has6) tones.set('sixth', { semitone: 9, degree: 5 })
  if (has9 || has11 || has13 || add9 || sixNine) {
    tones.set('ninth', { semitone: 2, degree: 1 })
  }
  if (has11 || add11) tones.set('eleventh', { semitone: 5, degree: 3 })
  if (has13 || add13) tones.set('thirteenth', { semitone: 9, degree: 5 })
  if (quality === '2') tones.set('ninth', { semitone: 2, degree: 1 })
  if (/alt/.test(quality)) {
    if (!tones.has('seventh')) tones.set('seventh', { semitone: 10, degree: 6 })
    if (!tones.has('ninth')) tones.set('ninth', { semitone: 1, degree: 1 })
  }

  for (const match of quality.matchAll(/([#b])(5|9|11|13|6)/g)) {
    const alter = match[1] === '#' ? 1 : -1
    const target = match[2]
    if (target === '5') tones.set('fifth', { semitone: 7 + alter, degree: 4 })
    else if (target === '9') tones.set('ninth', { semitone: 2 + alter, degree: 1 })
    else if (target === '11') tones.set('eleventh', { semitone: 5 + alter, degree: 3 })
    else tones.set('thirteenth', { semitone: 9 + alter, degree: 5 })
  }

  return [...tones.values()]
}

function spellTone(rootLetter: string, rootPitchClass: number, tone: ChordTone): string {
  const rootIndex = LETTER_NAMES.indexOf(rootLetter)
  const letterIndex = (rootIndex + tone.degree) % 7
  const naturalPitchClass = LETTER_PITCH_CLASSES[letterIndex]
  const targetPitchClass = (rootPitchClass + tone.semitone + 120) % 12
  let difference = (targetPitchClass - naturalPitchClass + 12) % 12
  if (difference > 6) difference -= 12
  if (Math.abs(difference) > 1) return SHARP_NAMES[targetPitchClass]
  const accidental = difference > 0 ? '#'.repeat(difference) : 'b'.repeat(-difference)
  return LETTER_NAMES[letterIndex] + accidental
}

/** Returns the piano pitch classes and spelled note names for a chord symbol. */
export function chordPianoVoicing(chord: string): ChordPianoVoicing | null {
  const parsed = parseChord(chord.trim())
  if (!parsed) return null

  const rootLetter = parsed.rootName[0].toUpperCase()
  const notes: number[] = []
  const noteNames: string[] = []
  const namesByPitchClass: Record<number, string> = {}

  const addTone = (pitchClass: number, name: string) => {
    if (Object.hasOwn(namesByPitchClass, pitchClass)) return
    namesByPitchClass[pitchClass] = name
    notes.push(pitchClass)
    noteNames.push(name)
  }

  for (const tone of chordTones(parsed.quality)) {
    const pitchClass = (parsed.root + tone.semitone + 120) % 12
    addTone(pitchClass, spellTone(rootLetter, parsed.root, tone))
  }
  if (parsed.bass !== null && !Object.hasOwn(namesByPitchClass, parsed.bass)) {
    addTone(parsed.bass, parsed.bassName ?? SHARP_NAMES[parsed.bass])
  }

  return {
    notes,
    noteNames,
    namesByPitchClass,
    root: parsed.root,
    bass: parsed.bass,
    bassName: parsed.bassName,
  }
}
