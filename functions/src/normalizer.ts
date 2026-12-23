import type { Section, SectionType, Line, ChordPlacement } from './types.js'
import { chordLineText, chordText, isChord, isChordLine } from './chords.js'
import { detectSongKeyFromSections } from './keyDetector.js'

const SECTION_HEADER_PATTERNS: Array<{ regex: RegExp; type: SectionType }> = [
  { regex: /^\s*\[?(?:intro)(?:[\s:\]]|$)/i, type: 'Intro' },
  { regex: /^\s*\[?(?:verse\s*\d*|v\d+)(?:[\s:\]]|$)/i, type: 'Verse' },
  { regex: /^\s*\[?(?:pre[- ]?chorus\s*\d*)(?:[\s:\]]|$)/i, type: 'Pre-Chorus' },
  { regex: /^\s*\[?(?:chorus\s*\d*)(?:[\s:\]]|$)/i, type: 'Chorus' },
  { regex: /^\s*\[?(?:bridge\s*\d*)(?:[\s:\]]|$)/i, type: 'Bridge' },
  { regex: /^\s*\[?(?:outro)(?:[\s:\]]|$)/i, type: 'Outro' },
  { regex: /^\s*\[?(?:instrumental|interlude)(?:[\s:\]]|$)/i, type: 'Instrumental' },
]

/** Words that name a section when a whole line is in round brackets; anything else is an echo. */
const PAREN_HEADER = 
  /^\((?:intro|verse|pre[- ]?chorus|chorus|bridge|outro|instrumental|interlude|hook|refrain|solo|tag|ending|coda|turnaround|vamp|break)\s*\d*\)$/i

interface SectionHeader {
  type: SectionType
  label: string
  /** Chords written on the header line itself, as in "[Intro] G D Em C". */
  chords?: string
}

export function detectSectionHeader(line: string): SectionHeader | null {
  const trimmed = line.trim()
  if (!trimmed) return null

  // Check if it's formatted like a header: e.g. [Verse 1], Verse 1:, VERSE 1, (Bridge), Verse1, Chorus
  const isBracketed = /^\[.+\]$/.test(trimmed) || PAREN_HEADER.test(trimmed)
  const hasColon = /:$/.test(trimmed)

  for (const { regex, type } of SECTION_HEADER_PATTERNS) {
    const start = regex.exec(trimmed)?.[0]
    if (start !== undefined) {
      const rest = trimmed.slice(start.length)
      const marked = /^\[|[\]:]$/.test(start)
      // "Verse A" is a label, so one unmarked letter is not a chord.
      if (isChordLine(rest) && (marked || extractChordsWithPositions(rest).length > 1)) {
        return { type, label: cleanLabel(start) || type, chords: blankStart(line, rest) }
      }
      // "Bridge over the quiet water" is a lyric.
      if (!marked && (rest.match(/[a-z]{2,}/gi) ?? []).length > 1 && !/^[([-]/.test(rest)) break
      return { type, label: cleanLabel(trimmed) || type }
    }
  }

  // Catch other bracketed headers: e.g. [Hook], [Refrain], [Solo]
  if (isBracketed || (hasColon && trimmed.split(/\s+/).length <= 4)) {
    const clean = cleanLabel(trimmed)
    if (clean && !isChord(clean) && !isChordLine(clean)) {
      return { type: 'Other', label: clean }
    }
  }

  return null
}

function cleanLabel(header: string): string {
  return header
    .replace(/[[\]]|:$/g, '')
    .replace(/^\((.*)\)$/, '$1')
    .trim()
}

/** Keeps `rest` in its own column, so the chords stay above the right words of the next line. */
function blankStart(line: string, rest: string): string {
  return rest.padStart(line.trimEnd().length)
}

export function isTabLine(line: string): boolean {
  // Tab lines typically start with e|-, B|-, G|-, D|-, A|-, E|-, or contain multiple string fret dashes
  return /^[eEbBgGdDaA]\|[-0-9hpbr/\\~s\s|]+$/.test(line.trim()) || /\|[-0-9\s|]{8,}\|/.test(line.trim())
}

/**
 * Extracts chord placements from a chord line using token regex with character positions.
 */
export function extractChordsWithPositions(chordLine: string): ChordPlacement[] {
  return [...chordText(chordLine).matchAll(/\S+/g)]
    .filter((match) => isChord(match[0]))
    .map((match) => ({ pos: match.index, chord: match[0] }))
}

interface ChartLine {
  text: string
  /** `text` with "C" in place of each tagged chord the parser can't read by itself. */
  readable: string
  /** The chords behind those stand-ins. */
  tagged: ChordPlacement[]
}

/** Reads the [ch] tags some sites put around chords. They only add chords the parser misses. */
function readChordTags(raw: string): ChartLine {
  let text = ''
  const tags: ChordPlacement[] = []
  for (const [i, piece] of raw.split(/\[ch\](.*?)\[\/ch\]/).entries()) {
    const part = piece.replace(/\[\/?ch\]/g, '')
    if (i % 2 && part.trim()) tags.push({ pos: text.length, chord: part })
    text += part
  }

  const found = extractChordsWithPositions(text)
  const tagged = tags.filter(
    ({ pos, chord }) =>
      !found.some((f) => f.pos < pos + chord.length && pos < f.pos + f.chord.length),
  )
  let readable = text
  for (const { pos, chord } of tagged) {
    // Punctuation stuck to the chord goes too.
    const before = /[^\s\w()[\]{}<>|]*$/.exec(readable.slice(0, pos))![0].length
    const after = /^[^\s\w()[\]{}<>|]*/.exec(readable.slice(pos + chord.length))![0].length
    readable =
      readable.slice(0, pos - before) +
      ' '.repeat(before) +
      'C'.padEnd(chord.length + after) +
      readable.slice(pos + chord.length + after)
  }
  return { text, readable, tagged }
}

function readHeader({ text, readable }: ChartLine): SectionHeader | null {
  const header = detectSectionHeader(readable)
  return header?.chords ? header : header && detectSectionHeader(text)
}

function readChords({ readable, tagged }: ChartLine): ChordPlacement[] {
  return extractChordsWithPositions(readable).map(
    (placement) => tagged.find(({ pos }) => pos === placement.pos) ?? placement,
  )
}

/** Words and repeats written among chords that sit above a lyric, such as "x2" or "N.C.". */
function extractCues(line: string, placements: ChordPlacement[]): ChordPlacement[] {
  let rest = line.replace(/[|:¦∣│]/g, ' ')
  for (const { pos, chord } of placements) {
    rest = rest.slice(0, pos) + ' '.repeat(chord.length) + rest.slice(pos + chord.length)
  }
  return [...rest.matchAll(/\S+(?: \S+)*/g)]
    .filter((match) => /[a-z\d]/i.test(match[0]))
    .map((match) => ({ pos: match.index, chord: match[0] }))
}

/** The text around the chords, kept when there is more than space between them. */
function chordMarks(line: string, placements: ChordPlacement[]): string[] | undefined {
  const marks: string[] = []
  let end = 0
  for (const { pos, chord } of placements) {
    marks.push(line.slice(end, pos))
    end = pos + chord.length
  }
  marks.push(line.slice(end).trimEnd())
  marks[0] = marks[0].trimStart()
  return marks.some((mark) => mark.trim()) ? marks : undefined
}

/**
 * Normalizes plain or formatted song text into structured sections and lines.
 */
export function normalizeSongText(rawText: string): Section[] {
  const rawLines = rawText.replace(/\r\n/g, '\n').split('\n').slice(0, 500) // cap at 500 lines
  const chartLines = rawLines.map(readChordTags)

  const sections: Section[] = []
  let currentSection: Section = {
    type: 'Other',
    label: '',
    lines: [],
  }

  let i = 0
  while (i < chartLines.length) {
    const chartLine = chartLines[i]
    const line = chartLine.text
    const header = readHeader(chartLine)

    if (header) {
      if (currentSection.lines.length > 0 || currentSection.label) {
        sections.push(currentSection)
      }
      currentSection = {
        type: header.type,
        label: header.label,
        lines: [],
      }
      // Read the chords next, as a line of their own.
      if (header.chords) {
        const start = header.chords.search(/\S/)
        chartLines[i] = {
          ...chartLine,
          text: ' '.repeat(start) + line.slice(start),
          readable: header.chords,
        }
      } else i++
      continue
    }

    // Check for tab line
    if (isTabLine(line)) {
      currentSection.lines.push({ kind: 'tab', raw: line })
      i++
      continue
    }

    // Check for chord line
    if (isChordLine(chartLine.readable)) {
      const next = chartLines[i + 1] ?? readChordTags('')
      const nextLine = next.text
      const nextHeader = readHeader(next)
      const placements = readChords(chartLine)

      // If next line is lyrics (not empty, not chord line, not header, not tab)
      if (
        nextLine.trim() &&
        !isChordLine(next.readable) &&
        !nextHeader &&
        !isTabLine(nextLine)
      ) {
        const chords = [...placements, ...extractCues(line, placements)].sort(
          (a, b) => a.pos - b.pos,
        )
        currentSection.lines.push({
          kind: 'lyric',
          text: nextLine,
          chords,
        })
        i += 2
        continue
      } else {
        // Chords only
        const chordTokens = placements.map(({ chord }) => chord)

        if (chordTokens.length > 0) {
          const marks = chordMarks(line, placements)
          currentSection.lines.push({
            kind: 'chords-only',
            chords: chordTokens,
            ...(marks && { marks }),
          })
        }
        i++
        continue
      }
    }

    // Plain text line or empty line
    if (line.trim()) {
      currentSection.lines.push({
        kind: 'lyric',
        text: line,
        chords: [],
      })
    } else if (currentSection.lines.length > 0) {
      // Preserve a single blank line between lyric groups within a section
      const lastLine = currentSection.lines[currentSection.lines.length - 1]
      if (lastLine.kind === 'lyric' && lastLine.text !== '') {
        currentSection.lines.push({
          kind: 'lyric',
          text: '',
          chords: [],
        })
      }
    }

    i++
  }

  if (currentSection.lines.length > 0 || currentSection.label) {
    sections.push(currentSection)
  }

  // Deduplicate contiguous identical lines and blocks, and strip trailing empty lines
  for (const sec of sections) {
    sec.lines = deduplicateRepeatedBlocks(sec.lines)
    while (
      sec.lines.length > 0 &&
      sec.lines[sec.lines.length - 1].kind === 'lyric' &&
      (sec.lines[sec.lines.length - 1] as { text: string }).text === ''
    ) {
      sec.lines.pop()
    }
  }

  return sections.filter((s) => s.lines.length > 0)
}

export function areLinesIdentical(a: Line, b: Line): boolean {
  if (a.kind !== b.kind) return false
  if (a.kind === 'tab') {
    return a.raw.trim() === (b as { raw: string }).raw.trim()
  }
  if (a.kind === 'chords-only') {
    const other = b as Extract<Line, { kind: 'chords-only' }>
    if (a.chords.length !== other.chords.length) return false
    return chordLineText(a) === chordLineText(other)
  }
  if (a.kind === 'lyric') {
    const bLyric = b as { text: string; chords: ChordPlacement[] }
    // Text must match exactly
    if (a.text.trim() !== bLyric.text.trim()) return false

    // Allow blank lines without chords to not duplicate
    if (!a.text.trim() && a.chords.length === 0 && bLyric.chords.length === 0) {
      return true
    }

    // Chords and their positions must match identically
    if (a.chords.length !== bLyric.chords.length) return false
    return a.chords.every(
      (c, idx) => c.pos === bLyric.chords[idx].pos && c.chord === bLyric.chords[idx].chord
    )
  }
  return false
}

/** A repeated bar is played twice, so it is never a duplicate. */
const isTimed = (line: Line) => line.kind === 'chords-only' && Boolean(line.marks)

export function deduplicateSectionLines(lines: Line[]): Line[] {
  const result: Line[] = []
  for (const line of lines) {
    if (result.length === 0) {
      result.push(line)
      continue
    }
    const prev = result[result.length - 1]
    if (!isTimed(line) && areLinesIdentical(prev, line)) {
      continue
    }
    // Also check if prev is an empty spacer line and the line before it is identical
    if (
      result.length >= 2 &&
      !isTimed(line) &&
      prev.kind === 'lyric' &&
      prev.text.trim() === '' &&
      prev.chords.length === 0 &&
      areLinesIdentical(result[result.length - 2], line)
    ) {
      result.pop() // remove blank spacer
      continue
    }
    result.push(line)
  }
  return result
}

export function deduplicateRepeatedBlocks(lines: Line[]): Line[] {
  let current = deduplicateSectionLines(lines)

  let changed = true
  while (changed) {
    changed = false
    const n = current.length
    for (let blockSize = Math.floor(n / 2); blockSize >= 2; blockSize--) {
      for (let start = 0; start <= n - 2 * blockSize; start++) {
        let isIdentical = true
        for (let k = 0; k < blockSize; k++) {
          if (
            isTimed(current[start + k]) ||
            !areLinesIdentical(current[start + k], current[start + blockSize + k])
          ) {
            isIdentical = false
            break
          }
        }
        if (isIdentical) {
          current = [
            ...current.slice(0, start + blockSize),
            ...current.slice(start + 2 * blockSize),
          ]
          changed = true
          break
        }
      }
      if (changed) break
    }
  }

  return current
}

export function areSectionsIdentical(a: Section, b: Section): boolean {
  if (a.type !== b.type) return false

  const aLines = a.lines.filter(
    (l) => l.kind !== 'lyric' || l.text.trim() !== '' || l.chords.length > 0
  )
  const bLines = b.lines.filter(
    (l) => l.kind !== 'lyric' || l.text.trim() !== '' || l.chords.length > 0
  )

  if (aLines.length === 0 || bLines.length === 0) return false
  if (aLines.length !== bLines.length) return false

  return aLines.every((lineA, idx) => areLinesIdentical(lineA, bLines[idx]))
}

/** Groups identical sections across the whole song while preserving every occurrence in `flow`. */
export function deduplicateSongSections(sections: Section[]): { sections: Section[]; flow: number[] } {
  const unique: Section[] = []
  const flow: number[] = []
  for (const section of sections) {
    const existing = unique.findIndex((candidate) => areSectionsIdentical(candidate, section))
    if (existing === -1) {
      flow.push(unique.length)
      unique.push(section)
    } else {
      flow.push(existing)
    }
  }
  return { sections: unique, flow }
}

/**
 * Deterministic key detector ranking major/minor centers jointly from
 * harmonic compatibility, section anchors, and observed resolutions.
 */
export function inferKeyFromChords(sections: Section[]): string | null {
  const res = detectSongKeyFromSections(sections)
  return res ? res.key : null
}
