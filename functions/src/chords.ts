/** Chord parsing. Pure and dependency-free so it can be shared by backend and frontend. */

export interface ParsedChord {
  /** Root pitch class 0-11 (C=0). */
  root: number
  /** Original root spelling, e.g. "F#". */
  rootName: string
  /** Everything between the root and an optional bass note, e.g. "m7b5". */
  quality: string
  /** Bass note pitch class for slash chords, or null. */
  bass: number | null
  bassName: string | null
}

const LETTER_INDEX: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

/** Returns the pitch class for a note name like "F#" or "Bb", or null if invalid. */
export function noteToIndex(note: string): number | null {
  const m = /^([A-G])([#b♯♭]?)$/.exec(note)
  if (!m) return null
  const base = LETTER_INDEX[m[1]]
  const acc = m[2] === '#' || m[2] === '♯' ? 1 : m[2] === 'b' || m[2] === '♭' ? -1 : 0
  return (base + acc + 12) % 12
}

// Quality: sequence of known chord-modifier tokens (e.g. m, maj7, sus4, add9, b5, #9, 13, 6/9, (b9), dim, aug, alt, Δ, +, °, ø, -).
const QUALITY = /^(?:maj|ma|min|mi|dim|aug|sus|add|alt|no|m|M|[+\-°øΔ]|6\/9|\d+|[#b]\d+|\([^)]*\))*$/

const CHORD = /^([A-G][#b♯♭]?)((?:6\/9|[^/\s])*)(?:\/([A-G][#b♯♭]?))?$/

/** Parses a chord symbol such as "F#m7b5/C". Returns null if the token is not a chord. */
export function parseChord(token: string): ParsedChord | null {
  const m = CHORD.exec(token)
  if (!m) return null
  const [, rootName, quality, bassName] = m
  if (!QUALITY.test(quality)) return null
  const root = noteToIndex(rootName)
  if (root === null) return null
  let bass: number | null = null
  if (bassName) {
    bass = noteToIndex(bassName)
    if (bass === null) return null
  }
  return { root, rootName, quality, bass, bassName: bassName ?? null }
}

export function isChord(token: string): boolean {
  return parseChord(token) !== null
}

const blank = (text: string) => ' '.repeat(text.length)

/**
 * Blanks out what charts write around chords: bar lines, stars, brackets around optional chords
 * and cues such as "(To Chorus)". Same length, so every chord keeps its position.
 */
export function chordText(line: string): string {
  return line
    .replace(/[|:]/g, ' ')
    .replace(/(^|\s)\(([^()]*)\)(?=\s|$)/g, (group, before: string, inner: string) =>
      inner.trim() && inner.trim().split(/\s+/).every(isChord)
        ? `${before} ${inner} `
        : blank(group),
    )
    .replace(/\*+(?=\s|$)/g, blank)
}

/** True if the line consists solely of chord tokens (ignoring bars / separators). */
export function isChordLine(line: string): boolean {
  const tokens = chordText(line)
    .split(/\s+/)
    .filter((t) => t && !/^[-.x\d/]+$/i.test(t))
  if (tokens.length === 0) return false
  const chordCount = tokens.filter(isChord).length
  return chordCount / tokens.length >= 0.6
}

/** The text before, between and after the chords of a chords-only line. */
export function chordLineGaps({ chords, marks }: { chords: string[]; marks?: string[] }): string[] {
  if (marks?.length === chords.length + 1) return marks
  return ['', ...chords.map((_, i) => (i < chords.length - 1 ? '   ' : ''))]
}

/** Drops a chord but keeps the beats around it. */
export function removeChordFromLine<T extends { chords: string[]; marks?: string[] }>(
  line: T,
  index: number,
): T {
  const chords = line.chords.filter((_, i) => i !== index)
  if (!line.marks) return { ...line, chords }
  const marks = [...line.marks]
  marks.splice(index, 2, marks[index] + marks[index + 1])
  return { ...line, chords, marks }
}

export function chordLineText(line: { chords: string[]; marks?: string[] }): string {
  const gaps = chordLineGaps(line)
  return gaps[0] + line.chords.map((chord, i) => chord + gaps[i + 1]).join('')
}
