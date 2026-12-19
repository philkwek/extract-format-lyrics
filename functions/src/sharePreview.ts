import crypto from 'node:crypto'
import { liveSetStore, type LiveSetLookup } from './liveSetStore.js'
import { setLinkStore, type SetLinkLookup } from './setLinkStore.js'
import { shareStore, type SharedSetLookup } from './shareStore.js'
import { sharedLyricsStore, type SharedLyricsLookup } from './sharedLyricsStore.js'

export type ShareKind = 'session' | 's' | 'live' | 'lyrics' | 'present'

export interface PreviewSong {
  title: string
  key?: string
}

export interface SharePreviewMeta {
  kind: ShareKind
  id: string
  status: 'found' | 'stopped' | 'expired' | 'missing'
  badge: string
  title: string
  setName?: string
  description: string
  songs: PreviewSong[]
  songCount: number
  canonicalUrl: string
  ogImageUrl: string
  ogImageAlt: string
  useDynamicImage: boolean
  cacheTag?: string
}

export interface SharePreviewDeps {
  getSetLink?: (id: string) => Promise<SetLinkLookup>
  getSharedSet?: (id: string) => Promise<SharedSetLookup>
  getLiveSet?: (id: string) => Promise<LiveSetLookup>
  getSharedLyrics?: (id: string) => Promise<SharedLyricsLookup>
}

export const MAX_VISIBLE_PREVIEW_SONGS = 5
const DEFAULT_ORIGIN = 'https://setsandsheets.com'
const CJK_RE = /[\u2E80-\u9FFF\uF900-\uFAFF\uAC00-\uD7AF\u3000-\u303F\uFF00-\uFFEF]/
const PRODUCTION_HOSTS = new Set([
  'setsandsheets.com',
  'www.setsandsheets.com',
  'extract-format-lyrics.web.app',
  'extract-format-lyrics.firebaseapp.com',
])
const PREVIEW_HOST_RE = /^extract-format-lyrics--[a-z0-9-]+\.web\.app$/i
const LOCAL_HOST_RE = /^(localhost|127\.0\.0\.1)(:\d{1,5})?$/i

const SESSION_ID_RE = /^[A-Za-z0-9_-]{22}$/
const LEGACY_ID_RE = /^[A-Za-z0-9_-]{1,64}$/
const LYRICS_ID_RE = /^[A-Za-z0-9_-]{1,128}$/

const VALID_ID_BY_KIND: Record<ShareKind, RegExp> = {
  session: SESSION_ID_RE,
  s: LEGACY_ID_RE,
  live: SESSION_ID_RE,
  lyrics: LYRICS_ID_RE,
  present: LYRICS_ID_RE,
}

function parseKindAndId(match: RegExpMatchArray | null): { kind: ShareKind; id: string } | null {
  if (!match) return null
  const kind = match[1] as ShareKind
  const id = match[2]
  if (!VALID_ID_BY_KIND[kind].test(id)) return null
  return { kind, id }
}

export function parseSharePagePath(pathname: string): { kind: ShareKind; id: string } | null {
  const clean = pathname.split('?')[0].replace(/\/+$/, '') || '/'
  return parseKindAndId(clean.match(/^\/(session|s|live|lyrics|present)\/([^/]+)$/))
}

export function parseOgImagePath(pathname: string): { kind: ShareKind; id: string } | null {
  const clean = pathname.split('?')[0]
  return parseKindAndId(clean.match(/^\/og\/(session|s|live|lyrics|present)\/([^/]+)\.png$/))
}

function firstHeaderValue(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value
  return (raw ?? '').split(',')[0].trim()
}

export function resolvePreviewOrigin(
  headers: Record<string, string | string[] | undefined>,
  isEmulator: boolean = process.env.FUNCTIONS_EMULATOR === 'true',
): string {
  const forwardedHost = firstHeaderValue(headers['x-forwarded-host'])
  const hostHeader = firstHeaderValue(headers.host)
  const candidate = (forwardedHost || hostHeader).toLowerCase()

  if (!candidate || PRODUCTION_HOSTS.has(candidate)) {
    return DEFAULT_ORIGIN
  }
  if (PREVIEW_HOST_RE.test(candidate)) {
    return `https://${candidate}`
  }
  if (isEmulator && LOCAL_HOST_RE.test(candidate)) {
    return `http://${candidate}`
  }
  return DEFAULT_ORIGIN
}

export function stripControlChars(value: string): string {
  let out = ''
  for (const ch of value) {
    const code = ch.charCodeAt(0)
    out += code <= 0x1f || code === 0x7f ? ' ' : ch
  }
  return out
}

function cleanText(value: string | undefined): string {
  return stripControlChars(value ?? '').replace(/\s+/g, ' ').trim()
}

export function pluralSongs(count: number): string {
  return count === 1 ? '1 song' : `${count} songs`
}

function truncateText(text: string, maxLength: number): string {
  const chars = Array.from(text)
  if (chars.length <= maxLength) return text
  const sliced = chars.slice(0, maxLength - 1).join('').trimEnd()
  const lastSpace = sliced.lastIndexOf(' ')
  const base = lastSpace > maxLength * 0.6 ? sliced.slice(0, lastSpace) : sliced
  return `${base.replace(/[,·\s]+$/, '')}…`
}

function hasUnsupportedCardScript(setName: string, songs: PreviewSong[]): boolean {
  if (CJK_RE.test(setName)) return true
  return songs
    .slice(0, MAX_VISIBLE_PREVIEW_SONGS)
    .some((song) => CJK_RE.test(song.title) || (song.key !== undefined && CJK_RE.test(song.key)))
}

function formatSongList(songs: PreviewSong[], includeKeys: boolean): string {
  return songs
    .map((song) => (includeKeys && song.key ? `${song.title} (${song.key})` : song.title))
    .join(', ')
}

function buildDescription(
  prefix: string | null,
  songCount: number,
  songs: PreviewSong[],
  options: { includeKeys: boolean },
): string {
  const parts: string[] = []
  if (prefix) parts.push(prefix)
  parts.push(pluralSongs(songCount))
  if (songs.length > 0) {
    parts.push(formatSongList(songs, options.includeKeys))
  }
  return truncateText(parts.join(' · '), 155)
}

function computeCacheTag(payload: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex').slice(0, 8)
}

function buildBaseMeta(
  kind: ShareKind,
  id: string,
  origin: string,
  status: SharePreviewMeta['status'],
  badge: string,
  title: string,
  description: string,
): SharePreviewMeta {
  return {
    kind,
    id,
    status,
    badge,
    title,
    description,
    songs: [],
    songCount: 0,
    canonicalUrl: `${origin}/${kind}/${id}`,
    ogImageUrl: `${origin}/og-image.png`,
    ogImageAlt: 'Sets & Sheets: chords, lyrics, your setlist. All in one place.',
    useDynamicImage: false,
  }
}

function buildFoundMeta(
  kind: ShareKind,
  id: string,
  origin: string,
  params: {
    badge: string
    setName: string
    title: string
    description: string
    songs: PreviewSong[]
    songCount: number
    ogImageAlt: string
    rev?: number
  },
): SharePreviewMeta {
  const useDynamicImage = !hasUnsupportedCardScript(params.setName, params.songs)
  if (!useDynamicImage) {
    return {
      kind,
      id,
      status: 'found',
      badge: params.badge,
      title: params.title,
      setName: params.setName,
      description: params.description,
      songs: params.songs,
      songCount: params.songCount,
      canonicalUrl: `${origin}/${kind}/${id}`,
      ogImageUrl: `${origin}/og-image.png`,
      ogImageAlt: params.ogImageAlt,
      useDynamicImage: false,
    }
  }
  const cacheTag = computeCacheTag({
    cardVersion: 2,
    kind,
    badge: params.badge,
    setName: params.setName,
    songCount: params.songCount,
    songs: params.songs,
    ...(params.rev !== undefined ? { rev: params.rev } : {}),
  })
  return {
    kind,
    id,
    status: 'found',
    badge: params.badge,
    title: params.title,
    setName: params.setName,
    description: params.description,
    songs: params.songs,
    songCount: params.songCount,
    canonicalUrl: `${origin}/${kind}/${id}`,
    ogImageUrl: `${origin}/og/${kind}/${id}.png?v=${cacheTag}`,
    ogImageAlt: params.ogImageAlt,
    useDynamicImage: true,
    cacheTag,
  }
}

function expiredMeta(kind: ShareKind, id: string, origin: string): SharePreviewMeta {
  return buildBaseMeta(
    kind,
    id,
    origin,
    'expired',
    'Link expired',
    'Link expired — Sets & Sheets',
    'This link has expired.',
  )
}

function missingMeta(kind: ShareKind, id: string, origin: string): SharePreviewMeta {
  return buildBaseMeta(
    kind,
    id,
    origin,
    'missing',
    '',
    'Sets & Sheets – Chord sheets, transposing and worship set lists',
    'Import chord sheets, transpose keys, simplify chords and share set lists. Free, no account needed.',
  )
}

export async function loadSharePreview(
  kind: ShareKind,
  id: string,
  origin: string,
  deps: SharePreviewDeps = {},
): Promise<SharePreviewMeta> {
  const getSetLink = deps.getSetLink ?? ((key: string) => setLinkStore.get(key))
  const getSharedSet = deps.getSharedSet ?? ((key: string) => shareStore.get(key))
  const getLiveSet = deps.getLiveSet ?? ((key: string) => liveSetStore.get(key))
  const getSharedLyrics = deps.getSharedLyrics ?? ((key: string) => sharedLyricsStore.get(key))

  if (kind === 'session') {
    const result = await getSetLink(id)
    if (result.kind === 'expired') return expiredMeta(kind, id, origin)
    if (result.kind === 'missing') return missingMeta(kind, id, origin)

    const setName = cleanText(result.payload.name) || 'Shared set'
    const songCount = result.payload.songs.length
    const songs: PreviewSong[] = result.payload.songs
      .map((song) => {
        const title = cleanText(song.title)
        if (!title) return null
        const key = cleanText(song.targetKey)
        return key ? { title, key } : { title }
      })
      .filter((song): song is PreviewSong => song !== null)

    return buildFoundMeta(kind, id, origin, {
      badge: 'Set with chords',
      setName,
      title: `${setName} — Sets & Sheets`,
      description: buildDescription(null, songCount, songs, { includeKeys: true }),
      songs,
      songCount,
      ogImageAlt: `${setName} — Set with chords (${pluralSongs(songCount)})`,
    })
  }

  if (kind === 's') {
    const result = await getSharedSet(id)
    if (result.kind === 'expired') return expiredMeta(kind, id, origin)
    if (result.kind === 'missing') return missingMeta(kind, id, origin)

    const setName = cleanText(result.snapshot.name) || 'Shared set'
    const songCount = result.snapshot.songs.length
    const songs: PreviewSong[] = result.snapshot.songs
      .map((entry) => {
        const title = cleanText(entry.song.title)
        if (!title) return null
        const key = cleanText(entry.targetKey ?? entry.song.originalKey ?? undefined)
        return key ? { title, key } : { title }
      })
      .filter((song): song is PreviewSong => song !== null)

    return buildFoundMeta(kind, id, origin, {
      badge: 'Set with chords',
      setName,
      title: `${setName} — Sets & Sheets`,
      description: buildDescription(null, songCount, songs, { includeKeys: true }),
      songs,
      songCount,
      ogImageAlt: `${setName} — Set with chords (${pluralSongs(songCount)})`,
    })
  }

  if (kind === 'live') {
    const result = await getLiveSet(id)
    if (result.kind === 'expired') return expiredMeta(kind, id, origin)
    if (result.kind === 'missing') return missingMeta(kind, id, origin)

    const rawName = cleanText(result.manifest.name)
    if (result.manifest.status === 'stopped') {
      const displayName = rawName || 'Live set'
      return {
        ...buildBaseMeta(
          kind,
          id,
          origin,
          'stopped',
          'Live set ended',
          `${displayName} — Sets & Sheets`,
          'This live set has ended.',
        ),
        setName: rawName || undefined,
      }
    }

    const setName = rawName || 'Live set'
    const songCount = result.manifest.entries.length
    const songs: PreviewSong[] = result.manifest.entries
      .map((entry) => {
        const content = result.contents[entry.contentHash]
        const title = cleanText(content?.song?.title)
        if (!title) return null
        const key = cleanText(entry.targetKey ?? content?.song?.originalKey ?? undefined)
        return key ? { title, key } : { title }
      })
      .filter((song): song is PreviewSong => song !== null)

    return buildFoundMeta(kind, id, origin, {
      badge: 'Live set',
      setName,
      title: `${setName} (Live) — Sets & Sheets`,
      description: buildDescription('Live set', songCount, songs, { includeKeys: true }),
      songs,
      songCount,
      rev: result.manifest.rev,
      ogImageAlt: `${setName} — Live set with chords (${pluralSongs(songCount)})`,
    })
  }

  const result = await getSharedLyrics(id)
  if (result.kind === 'expired') return expiredMeta(kind, id, origin)
  if (result.kind === 'missing') return missingMeta(kind, id, origin)

  const setName = cleanText(result.lyrics.name) || (kind === 'present' ? 'Presentation' : 'Shared lyrics')
  const songCount = result.lyrics.songs.length
  const songs: PreviewSong[] = result.lyrics.songs
    .map((song) => {
      const title = cleanText(song.title)
      return title ? { title } : null
    })
    .filter((song): song is PreviewSong => song !== null)

  if (kind === 'present') {
    return buildFoundMeta(kind, id, origin, {
      badge: 'Presentation',
      setName,
      title: `${setName} — Presentation · Sets & Sheets`,
      description: buildDescription('Presentation', songCount, songs, { includeKeys: false }),
      songs,
      songCount,
      ogImageAlt: `${setName} — Presentation (${pluralSongs(songCount)})`,
    })
  }

  return buildFoundMeta(kind, id, origin, {
    badge: 'Shared lyrics',
    setName,
    title: `${setName} — Lyrics · Sets & Sheets`,
    description: buildDescription('Lyrics', songCount, songs, { includeKeys: false }),
    songs,
    songCount,
    ogImageAlt: `${setName} — Lyrics (${pluralSongs(songCount)})`,
  })
}
