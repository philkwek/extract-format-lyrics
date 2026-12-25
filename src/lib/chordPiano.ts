import { parseChord } from './chords'

export interface ChordPianoTone {
  /** Semitones above the root in root-position voicing (e.g. 9th = 14). */
  semitone: number
  pitchClass: number
  name: string
}

export interface ChordPianoVoicing {
  /** Pitch classes (C = 0) to highlight, in chord-tone order. */
  notes: number[]
  /** Spelled note names matching `notes`. */
  noteNames: string[]
  /** Spelled note name by pitch class, for labels on the keyboard. */
  namesByPitchClass: Record<number, string>
  /** Chord tones with their absolute root-position intervals. */
  tones: ChordPianoTone[]
  root: number
  bass: number | null
  bassName: string | null
}

export interface PianoKeyLayout {
  offset: number
  pitchClass: number
  name: string
  /** Centre position for black keys, as a percentage of keyboard width. */
  leftPercent?: number
}

export interface ChordKeyboardLayout {
  startPitchClass: number
  startName: string
  whiteKeys: PianoKeyLayout[]
  blackKeys: PianoKeyLayout[]
  activeOffsets: number[]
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
  const add9 = /add9/.test(quality)
  const add2 = /add2/.test(quality)
  const add11 = /add11/.test(quality)
  const add4 = /add4/.test(quality)
  const add13 = /add13/.test(quality)
  const add6 = /add6/.test(quality)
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
    tones.set('ninth', { semitone: 14, degree: 1 })
  }
  if (add2 || quality === '2') tones.set('ninth', { semitone: 2, degree: 1 })
  if (has11) tones.set('eleventh', { semitone: 17, degree: 3 })
  else if (add11) tones.set('eleventh', { semitone: 17, degree: 3 })
  else if (add4) tones.set('eleventh', { semitone: 5, degree: 3 })
  if (has13) tones.set('thirteenth', { semitone: 21, degree: 5 })
  else if (add13) tones.set('thirteenth', { semitone: 21, degree: 5 })
  else if (add6) tones.set('sixth', { semitone: 9, degree: 5 })
  if (/alt/.test(quality)) {
    if (!tones.has('seventh')) tones.set('seventh', { semitone: 10, degree: 6 })
    if (!tones.has('ninth')) tones.set('ninth', { semitone: 13, degree: 1 })
  }

  for (const match of quality.matchAll(/([#b])(5|9|11|13|6)/g)) {
    const alter = match[1] === '#' ? 1 : -1
    const target = match[2]
    if (target === '5') tones.set('fifth', { semitone: 7 + alter, degree: 4 })
    else if (target === '9') tones.set('ninth', { semitone: 14 + alter, degree: 1 })
    else if (target === '11') tones.set('eleventh', { semitone: 17 + alter, degree: 3 })
    else tones.set('thirteenth', { semitone: 21 + alter, degree: 5 })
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
  const voicingTones: ChordPianoTone[] = []

  const addTone = (pitchClass: number, name: string) => {
    if (Object.hasOwn(namesByPitchClass, pitchClass)) return
    namesByPitchClass[pitchClass] = name
    notes.push(pitchClass)
    noteNames.push(name)
  }

  for (const tone of chordTones(parsed.quality)) {
    const pitchClass = (parsed.root + tone.semitone + 120) % 12
    const name = spellTone(rootLetter, parsed.root, tone)
    addTone(pitchClass, name)
    voicingTones.push({ semitone: tone.semitone, pitchClass, name })
  }
  if (parsed.bass !== null && !Object.hasOwn(namesByPitchClass, parsed.bass)) {
    addTone(parsed.bass, parsed.bassName ?? SHARP_NAMES[parsed.bass])
  }

  return {
    notes,
    noteNames,
    namesByPitchClass,
    tones: voicingTones,
    root: parsed.root,
    bass: parsed.bass,
    bassName: parsed.bassName,
  }
}

const WHITE_PITCH_CLASSES = new Set([0, 2, 4, 5, 7, 9, 11])
const BLACK_PITCH_CLASSES = new Set([1, 3, 6, 8, 10])
const KEYBOARD_STARTS = [0, 5] // C or F, two octaves inclusive.

function keyboardKeysForStart(start: number, namesByPitchClass: Record<number, string>) {
  const whiteKeys: PianoKeyLayout[] = []
  const blackKeys: PianoKeyLayout[] = []
  for (let offset = 0; offset <= 24; offset++) {
    const pitchClass = (start + offset) % 12
    const name = namesByPitchClass[pitchClass] ?? SHARP_NAMES[pitchClass]
    if (WHITE_PITCH_CLASSES.has(pitchClass)) {
      whiteKeys.push({ offset, pitchClass, name })
    }
  }
  const whiteCount = whiteKeys.length
  for (let offset = 0; offset <= 24; offset++) {
    const pitchClass = (start + offset) % 12
    if (!BLACK_PITCH_CLASSES.has(pitchClass)) continue
    const boundary = whiteKeys.filter((key) => key.offset < offset).length
    const name = namesByPitchClass[pitchClass] ?? SHARP_NAMES[pitchClass]
    blackKeys.push({
      offset,
      pitchClass,
      name,
      leftPercent: (boundary / whiteCount) * 100,
    })
  }
  return { whiteKeys, blackKeys }
}

/**
 * Places the chord in root position across a two-octave keyboard starting on C or F.
 * Chooses whichever start keeps the lowest chord/bass note closer to the left edge.
 */
export function pianoKeyboardLayout(voicing: ChordPianoVoicing): ChordKeyboardLayout | null {
  const intervals = voicing.tones.map((tone) => tone.semitone)
  if (intervals.length === 0) return null
  const maxInterval = Math.max(...intervals)

  const attempts: Array<{
    start: number
    rootOffset: number
    bassOffset: number | null
    toneOffsets: number[]
    penalty: number
    lowest: number
  }> = []

  for (const start of KEYBOARD_STARTS) {
    for (const lift of [0, 12]) {
      const rootOffset = ((voicing.root - start + 12) % 12) + lift
      if (rootOffset > 24) continue
      let bassOffset: number | null = null
      if (voicing.bass !== null && voicing.bass !== voicing.root) {
        const drop = (voicing.root - voicing.bass + 12) % 12
        const candidateBass = rootOffset - drop
        if (candidateBass < 0) continue
        bassOffset = candidateBass
      }
      const toneOffsets = intervals.map((interval) => rootOffset + interval)
      const penalty = Math.max(0, rootOffset + maxInterval - 24)
      attempts.push({
        start,
        rootOffset,
        bassOffset,
        toneOffsets,
        penalty,
        lowest: bassOffset ?? rootOffset,
      })
    }
  }

  if (attempts.length === 0) return null
  const fitting = attempts
    .filter((attempt) => attempt.penalty === 0)
    .sort((a, b) => a.lowest - b.lowest || a.start - b.start)
  const chosen =
    fitting[0] ??
    attempts.sort((a, b) => a.penalty - b.penalty || a.lowest - b.lowest || a.start - b.start)[0]

  const activeOffsets = new Set<number>()
  if (chosen.bassOffset !== null) activeOffsets.add(chosen.bassOffset)
  for (const offset of chosen.toneOffsets) {
    let folded = offset
    while (folded > 24) folded -= 12
    activeOffsets.add(folded)
  }
  const startName = chosen.start === 5 ? 'F' : 'C'
  const { whiteKeys, blackKeys } = keyboardKeysForStart(
    chosen.start,
    voicing.namesByPitchClass,
  )
  return {
    startPitchClass: chosen.start,
    startName,
    whiteKeys,
    blackKeys,
    activeOffsets: [...activeOffsets].sort((a, b) => a - b),
  }
}
