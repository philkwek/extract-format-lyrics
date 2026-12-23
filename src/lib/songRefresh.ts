import type { Song } from '../types/song'
import { CHART_CACHE_VERSION } from '../../functions/src/chartVersion'
import { scrapeApi, simplifyApi } from './api'
import { sessionStore, type Session, type SessionSongItem } from './sessionStore'
import { normalizeSongUrl, songCache } from './songCache'
import { mergeOfficialSimplification } from './simplification'

const CHUNK_SIZE = 5

export type RefreshOutcome =
  | { status: 'updated'; song: Song }
  /** Refreshing could disturb someone's edits or key, so it waits for **Update chart**. */
  | { status: 'needs-ok' }
  /** The chart is being edited right now; try again later. */
  | { status: 'busy' }
  | { status: 'failed'; reason: string }

export interface SongRefreshDeps {
  cache: {
    getSong: (url: string) => Promise<Song | null>
    saveSong: (song: Song, requestedUrl?: string) => Promise<void>
  }
  getAllSessions: () => Promise<Session[]>
  scrape: typeof scrapeApi
  simplify: typeof simplifyApi
}

const defaultDeps: SongRefreshDeps = {
  cache: songCache,
  getAllSessions: () => sessionStore.getAllSessions(),
  scrape: scrapeApi,
  simplify: simplifyApi,
}

function versionNumber(version: string | undefined): number {
  return Number(/^chart-v(\d+)$/.exec(version ?? '')?.[1] ?? 0)
}

/** True for a website song read by an older parser than this build expects. */
export function isOutdatedSong(song: Song): boolean {
  return (
    song.sourceUrl.startsWith('https://') &&
    versionNumber(song.parserVersion) < versionNumber(CHART_CACHE_VERSION)
  )
}

export function hasSectionEdits(item: SessionSongItem): boolean {
  return Boolean(
    item.customSections ||
    item.customFlow ||
    item.customSimplifiedSections ||
    item.customSimplifiedFlow,
  )
}

/** The new chart under the old song's id and address, so preferences and set items still match. */
async function readFresh(old: Song, scraped: Song, simplify: typeof simplifyApi): Promise<Song> {
  let fresh: Song = { ...scraped, id: old.id, sourceUrl: old.sourceUrl }
  if (isOutdatedSong(fresh)) throw new Error('The server has not been updated yet.')
  if (old.simplifiedSource === 'official' && fresh.simplifiedSource !== 'official') {
    const response = await simplify(old.sourceUrl)
    // The site may no longer have a separate simplified chart; anything else is worth another try.
    if (response.status !== 'ok' && response.code !== 'NO_DISTINCT_SIMPLIFICATION') {
      throw new Error('Couldn’t load the simplified chart.')
    }
    fresh = mergeOfficialSimplification(fresh, response)
  }
  // Two devices refreshing the same chart must save identical songs, or account sync sees a clash.
  if (!fresh.simplificationPending) delete fresh.simplificationPending
  return fresh
}

/**
 * Re-reads outdated saved songs from their websites. A song that can't be read keeps its old copy.
 * `force` skips the check for edits, for when the person asked for the update.
 */
export async function refreshSongs(
  urls: string[],
  options: {
    onOutcome: (url: string, outcome: RefreshOutcome) => void
    force?: boolean
    isBusy?: () => boolean
    deps?: SongRefreshDeps
  },
): Promise<void> {
  const { onOutcome, force = false, isBusy = () => false, deps = defaultDeps } = options

  /** Edits and chosen keys sit on set items, so every saved set that uses the chart counts. */
  async function needsOk(url: string, old: Song, fresh?: Song): Promise<boolean> {
    if (force) return false
    const keyChanged = fresh !== undefined && fresh.originalKey !== old.originalKey
    const targets = new Set([normalizeSongUrl(url), normalizeSongUrl(old.sourceUrl)])
    return (await deps.getAllSessions()).some((session) =>
      session.songs.some(
        (item) =>
          targets.has(normalizeSongUrl(item.url)) &&
          (hasSectionEdits(item) || (keyChanged && Boolean(item.targetKey))),
      ),
    )
  }

  for (let offset = 0; offset < urls.length; offset += CHUNK_SIZE) {
    const chunk = urls.slice(offset, offset + CHUNK_SIZE)
    const pending = new Map<string, Song>()
    try {
      for (const url of chunk) {
        const old = await deps.cache.getSong(url)
        if (!old) onOutcome(url, { status: 'failed', reason: 'This song isn’t saved here.' })
        // Another tab or device may have refreshed it already.
        else if (!isOutdatedSong(old)) onOutcome(url, { status: 'updated', song: old })
        else if (await needsOk(url, old)) onOutcome(url, { status: 'needs-ok' })
        else pending.set(url, old)
      }
      if (pending.size === 0) continue

      const { results } = await deps.scrape([...pending.keys()])
      const byUrl = new Map(results.map((result) => [result.url, result]))
      for (const [url, old] of [...pending]) {
        const outcome = await saveFresh(url, old, byUrl.get(url))
        pending.delete(url)
        onOutcome(url, outcome)
      }
    } catch (error) {
      for (const url of pending.keys())
        onOutcome(url, { status: 'failed', reason: reasonOf(error) })
    }
  }

  async function saveFresh(
    url: string,
    old: Song,
    result: { status: string; song?: Song; message?: string } | undefined,
  ): Promise<RefreshOutcome> {
    try {
      if (result?.status !== 'ok' || !result.song) throw new Error(result?.message)
      const fresh = await readFresh(old, result.song, deps.simplify)
      // The read takes a while: the song may have been edited since.
      if (await needsOk(url, old, fresh)) return { status: 'needs-ok' }
      if (isBusy()) return { status: 'busy' }
      await deps.cache.saveSong(fresh, url)
      return { status: 'updated', song: fresh }
    } catch (error) {
      return { status: 'failed', reason: reasonOf(error) }
    }
  }
}

function reasonOf(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : 'Couldn’t read this song from its website.'
}
