import { describe, expect, it } from 'vitest'
import { applyItemSections } from '../../src/lib/sessionSongs'
import type { Song, Section } from '../../src/types/song'
import type { SessionSongItem } from '../../src/lib/sessionStore'

const section = (label: string): Section => ({
  type: 'Verse',
  label,
  lines: [{ kind: 'lyric', text: `${label} line`, chords: [] }],
})

const song: Song = {
  id: 'song-1',
  title: 'Demo song',
  artist: 'Demo artist',
  sourceUrl: 'https://example.com/demo',
  sourceSite: 'example.com',
  originalKey: 'G',
  sections: [section('Verse 1')],
  flow: [0],
  simplifiedSections: [section('Simple verse')],
  simplifiedFlow: [0],
}

const item = (overrides: Partial<SessionSongItem> = {}): SessionSongItem => ({
  url: song.sourceUrl,
  ...overrides,
})

describe('applyItemSections', () => {
  it('returns the cached song untouched when the set has no section edits', () => {
    expect(applyItemSections(song, item())).toBe(song)
  })

  it('replaces sections and defaults the flow to their order', () => {
    const custom = [section('Verse 1'), section('Chorus'), section('Verse 1')]
    const result = applyItemSections(song, item({ customSections: custom }))

    expect(result.sections).toEqual(custom)
    expect(result.flow).toEqual([0, 1, 2])
  })

  it('keeps an explicit custom flow', () => {
    const custom = [section('Verse 1'), section('Chorus')]
    const result = applyItemSections(song, item({ customSections: custom, customFlow: [1, 0, 1] }))

    expect(result.flow).toEqual([1, 0, 1])
  })

  it('ignores simplified edits when the song has no simplified chart', () => {
    const plain: Song = { ...song, simplifiedSections: undefined, simplifiedFlow: undefined }
    const result = applyItemSections(
      plain,
      item({ customSimplifiedSections: [section('Simple verse')] }),
    )

    expect(result.simplifiedSections).toBeUndefined()
  })

  it('replaces simplified sections and defaults their flow', () => {
    const custom = [section('Simple verse'), section('Simple chorus')]
    const result = applyItemSections(song, item({ customSimplifiedSections: custom }))

    expect(result.simplifiedSections).toEqual(custom)
    expect(result.simplifiedFlow).toEqual([0, 1])
  })

  it('keeps an explicit custom simplified flow', () => {
    const custom = [section('Simple verse'), section('Simple chorus')]
    const result = applyItemSections(
      song,
      item({ customSimplifiedSections: custom, customSimplifiedFlow: [1, 0, 1] }),
    )

    expect(result.simplifiedFlow).toEqual([1, 0, 1])
  })
})
