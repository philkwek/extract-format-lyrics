/** Shared song data model (used by Cloud Functions and re-exported to the frontend). */

export type SectionType =
  | 'Intro'
  | 'Verse'
  | 'Pre-Chorus'
  | 'Chorus'
  | 'Bridge'
  | 'Outro'
  | 'Instrumental'
  | 'Other'

export interface ChordPlacement {
  /** Character offset in the lyric text where the chord sits above. */
  pos: number
  chord: string
}

export type Line =
  | {
      kind: 'lyric'
      text: string
      chords: ChordPlacement[]
      /** True only when this line was created by splitting the preceding lyric line. */
      splitFromPrevious?: boolean
    }
  /** `marks` is the text around the chords (bar lines, strums, repeats, cues), one longer than `chords`. */
  | { kind: 'chords-only'; chords: string[]; marks?: string[] }
  /** Tab / other preformatted text: rendered monospace, never transposed. */
  | { kind: 'tab'; raw: string }

export interface Section {
  type: SectionType
  /** Label as scraped, e.g. "Verse 2". */
  label: string
  lines: Line[]
}

export interface Song {
  id: string
  title: string
  artist: string
  sourceUrl: string
  sourceSite: string
  /** Key as scraped, e.g. "G" or "Am". Null if it could not be determined. */
  originalKey: string | null
  capo?: number
  /** Unique section definitions, in first-occurrence order. */
  sections: Section[]
  /** Ordered section indices into `sections`; absent on legacy full-flow songs. */
  flow?: number[]
  /** Optional simplified version if supported by source (e.g. Ultimate Guitar) or auto fallback. */
  simplifiedSections?: Section[]
  /** Ordered section indices into `simplifiedSections`. */
  simplifiedFlow?: number[]
  /** Source of simplifiedSections: 'official' (source-provided) or 'algorithmic' (auto fallback). */
  simplifiedSource?: 'official' | 'algorithmic'
  /** True when the site advertises an official simplified chart that is not loaded yet. */
  simplificationPending?: boolean
  /** `CHART_CACHE_VERSION` of the parser that read this chart; absent on older songs and uploads. */
  parserVersion?: string
}

/** A song plus all per-set state needed to reproduce a shared set exactly. */
export interface SharedSetSong {
  /** Stable ID for this occurrence; the same source song may appear twice in one set. */
  entryId: string
  song: Song
  customSections?: Section[]
  customFlow?: number[]
  customSimplifiedSections?: Section[]
  customSimplifiedFlow?: number[]
  targetKey?: string
  padKeyMode?: 'match' | 'custom'
  customPadKey?: string
  simplified?: boolean
}

/** Immutable, server-stored share format. */
export interface SharedSetSnapshot {
  v: 2
  name: string
  songs: SharedSetSong[]
}

export interface SharedLyricsSection {
  label: string
  lines: string[]
}

export interface SharedLyricsSong {
  entryId: string
  title: string
  artist?: string
  sections: SharedLyricsSection[]
}

export interface SharedLyricsPayload {
  v: 1
  name: string
  songs: SharedLyricsSong[]
}


export interface SetLinkSong {
  entryId: string
  url: string
  title?: string
  artist?: string
  targetKey?: string
  simplified?: boolean
  padKeyMode?: 'match' | 'custom'
  customPadKey?: string
}

export interface SetLinkPayload {
  v: 1
  name: string
  songs: SetLinkSong[]
}

export interface LiveSetEntry {
  entryId: string
  contentHash: string
  targetKey?: string
  simplified?: boolean
  padKeyMode?: 'match' | 'custom'
  customPadKey?: string
}

export interface LiveSetManifest {
  v: 1
  name: string
  entries: LiveSetEntry[]
  status: 'live' | 'stopped'
  rev: number
}

/** Immutable song content addressed by its hash. */
export interface LiveSongContent {
  song: Song
  customSections?: Section[]
  customFlow?: number[]
  customSimplifiedSections?: Section[]
  customSimplifiedFlow?: number[]
}
