import { describe, expect, it, vi } from 'vitest'
import { CHART_CACHE_VERSION } from '../../functions/src/chartVersion'
import type { ApiScrapeResult } from '../../src/lib/api'
import type { Session, SessionSongItem } from '../../src/lib/sessionStore'
import { SongCache, type StorageStore } from '../../src/lib/songCache'
import {
  isOutdatedSong,
  refreshSongs,
  type RefreshOutcome,
  type SongRefreshDeps,
} from '../../src/lib/songRefresh'
import type { Section, Song } from '../../src/types/song'

const URL_A = 'https://pnwchords.com/demo-song-a'

const oldIntro: Section[] = [
  { type: 'Intro', label: 'Intro', lines: [{ kind: 'lyric', text: '|Bm7|G|D|', chords: [] }] },
]
const newIntro: Section[] = [
  {
    type: 'Intro',
    label: 'Intro',
    lines: [{ kind: 'chords-only', chords: ['Bm7', 'G', 'D'], marks: ['|', '|', '|', '|'] }],
  },
]

function song(overrides: Partial<Song> = {}): Song {
  return {
    id: 'saved-id',
    title: 'Demo Song A',
    artist: 'Demo Band',
    sourceUrl: URL_A,
    sourceSite: 'pnwchords',
    originalKey: 'D',
    sections: oldIntro,
    ...overrides,
  }
}

const fresh = (overrides: Partial<Song> = {}) =>
  song({ id: 'new-id', sections: newIntro, parserVersion: CHART_CACHE_VERSION, ...overrides })

function set(...items: Partial<SessionSongItem>[]): Session {
  return {
    id: 'set-1',
    createdAt: 0,
    name: 'Sunday',
    songs: items.map((item, index) => ({ entryId: `entry-${index}`, url: URL_A, ...item })),
  }
}

async function setup(saved: Song, scraped: Song | Error, sessions: Session[] = [set({})]) {
  const memory = new Map<string, unknown>()
  const cache = new SongCache({
    get: async (key: string) => structuredClone(memory.get(key)),
    set: async (key: string, value: unknown) => void memory.set(key, structuredClone(value)),
    del: async (key: string) => void memory.delete(key),
    entries: async () => [...memory.entries()],
  } as unknown as StorageStore)
  await cache.saveSong(saved)
  const deps = {
    cache,
    getAllSessions: vi.fn(async () => sessions),
    scrape: vi.fn(async (urls: string[]) => {
      if (scraped instanceof Error) throw scraped
      const results: ApiScrapeResult[] = urls.map((url) => ({ url, status: 'ok', song: scraped }))
      return { results, invalid: [] }
    }),
    simplify: vi.fn(async () => ({ status: 'unavailable' as const })),
  } satisfies SongRefreshDeps
  const run = async (options: { force?: boolean; isBusy?: () => boolean } = {}) => {
    const outcomes: RefreshOutcome[] = []
    await refreshSongs([saved.sourceUrl], {
      ...options,
      deps,
      onOutcome: (_, outcome) => outcomes.push(outcome),
    })
    expect(outcomes).toHaveLength(1)
    return outcomes[0]
  }
  return { cache, deps, run }
}

describe('isOutdatedSong', () => {
  it('treats a missing or older version as outdated', () => {
    expect(isOutdatedSong(song())).toBe(true)
    expect(isOutdatedSong(song({ parserVersion: 'chart-v1' }))).toBe(true)
  })

  it('leaves current, newer and uploaded songs alone', () => {
    expect(isOutdatedSong(fresh())).toBe(false)
    expect(isOutdatedSong(song({ parserVersion: 'chart-v999' }))).toBe(false)
    expect(isOutdatedSong(song({ sourceUrl: 'upload://demo' }))).toBe(false)
  })
})

describe('refreshSongs', () => {
  it('replaces an old song under its own id and address', async () => {
    const { cache, run } = await setup(song(), fresh({ sourceUrl: 'https://pnwchords.com/moved' }))
    expect((await run()).status).toBe('updated')
    expect(await cache.getSong(URL_A)).toMatchObject({
      id: 'saved-id',
      sourceUrl: URL_A,
      sections: newIntro,
      parserVersion: CHART_CACHE_VERSION,
    })
  })

  it('does not read a current song again', async () => {
    const { deps, run } = await setup(fresh(), fresh())
    await run()
    expect(deps.scrape).not.toHaveBeenCalled()
  })

  it('never sends an uploaded song', async () => {
    const { deps, run } = await setup(song({ sourceUrl: 'upload://demo' }), fresh())
    await run()
    expect(deps.scrape).not.toHaveBeenCalled()
  })

  it.each([
    ['chords and sections', { customSections: oldIntro, customFlow: [0] }],
    ['the simplified chart', { customSimplifiedSections: oldIntro, customSimplifiedFlow: [0] }],
  ])('leaves a song alone when any set has edits to %s', async (_, edits) => {
    const { cache, deps, run } = await setup(song(), fresh(), [set({}), set(edits)])
    expect((await run()).status).toBe('needs-ok')
    expect(deps.scrape).not.toHaveBeenCalled()
    expect((await cache.getSong(URL_A))?.sections).toEqual(oldIntro)
  })

  it('leaves a song alone when it is edited while the new chart loads', async () => {
    const { cache, deps, run } = await setup(song(), fresh())
    deps.getAllSessions
      .mockResolvedValueOnce([set({})])
      .mockResolvedValue([set({ customSections: oldIntro })])
    expect((await run()).status).toBe('needs-ok')
    expect((await cache.getSong(URL_A))?.sections).toEqual(oldIntro)
  })

  it('does not save over a song that is being edited', async () => {
    const { cache, run } = await setup(song(), fresh())
    expect((await run({ isBusy: () => true })).status).toBe('busy')
    expect((await cache.getSong(URL_A))?.sections).toEqual(oldIntro)
  })

  it('waits when the original key changed and a set plays the song in a chosen key', async () => {
    const keyed = await setup(song(), fresh({ originalKey: 'Bm' }), [set({ targetKey: 'E' })])
    expect((await keyed.run()).status).toBe('needs-ok')
    const unkeyed = await setup(song(), fresh({ originalKey: 'Bm' }), [set({})])
    expect((await unkeyed.run()).status).toBe('updated')
  })

  it('updates an edited song when asked to', async () => {
    const { cache, run } = await setup(song(), fresh(), [set({ customSections: oldIntro })])
    expect((await run({ force: true })).status).toBe('updated')
    expect((await cache.getSong(URL_A))?.sections).toEqual(newIntro)
  })

  it.each([
    ['the request fails', new Error('offline')],
    ['the server still has the old parser', fresh({ parserVersion: undefined })],
  ])('keeps the old song when %s', async (_, scraped) => {
    const { cache, run } = await setup(song(), scraped)
    expect((await run()).status).toBe('failed')
    expect((await cache.getSong(URL_A))?.sections).toEqual(oldIntro)
  })

  it('keeps the old song when its website version cannot be read', async () => {
    const { cache, deps, run } = await setup(song(), fresh())
    deps.scrape.mockResolvedValue({
      results: [{ url: URL_A, status: 'error', message: 'Page not found' }],
      invalid: [],
    })
    expect(await run()).toEqual({ status: 'failed', reason: 'Page not found' })
    expect((await cache.getSong(URL_A))?.sections).toEqual(oldIntro)
  })

  it('reads the official simplified chart again, and keeps the old song if it cannot', async () => {
    const official = song({ simplifiedSections: oldIntro, simplifiedSource: 'official' })
    const { cache, deps, run } = await setup(official, fresh({ simplificationPending: true }))
    expect((await run()).status).toBe('failed')
    expect((await cache.getSong(URL_A))?.sections).toEqual(oldIntro)

    deps.simplify.mockResolvedValue({
      status: 'ok',
      simplifiedSections: newIntro,
      simplifiedSource: 'official',
    } as never)
    expect((await run()).status).toBe('updated')
    const saved = await cache.getSong(URL_A)
    expect(saved).toMatchObject({ simplifiedSource: 'official', simplifiedSections: newIntro })
    expect(saved).not.toHaveProperty('simplificationPending')
  })
})
