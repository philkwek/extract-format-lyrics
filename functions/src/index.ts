import type { Request, Response } from 'express'
import { getAuth } from 'firebase-admin/auth'
import { setGlobalOptions } from 'firebase-functions/v2'
import { onRequest } from 'firebase-functions/v2/https'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { accountStore } from './accountStore.js'
import { handleCors, sendJsonError } from './limits.js'
import { checkUrl, validateUrls, MAX_URLS_PER_REQUEST } from './urls.js'
import { scrapeUrls, type ScrapeResult } from './scrapePool.js'
import { loadOfficialSimplification } from './chartSimplification.js'
import { rateLimiter } from './rateLimit.js'
import { BoundedMap } from './boundedMap.js'
import { clientIpFromRequest } from './clientIp.js'
import { ultimateGuitarSearchAdapter } from './search/ultimateGuitarSearch.js'
import { pnwChordsSearchAdapter } from './search/pnwChordsSearch.js'
import { worshipChordsSearchAdapter } from './search/worshipChordsSearch.js'
import { worshipChordsNetSearchAdapter } from './search/worshipChordsNetSearch.js'
import { worshipTogetherSearchAdapter } from './search/worshipTogetherSearch.js'
import { essentialWorshipSearchAdapter } from './search/essentialWorshipSearch.js'
import { searchSites } from './search/searchSites.js'
import { searchCache } from './search/searchCache.js'
import { DEFAULT_SEARCH_RESULT_LIMIT, selectCombinedSearchResults } from './search/selectResults.js'
import { toSourceStatus, type SearchAdapter } from './search/types.js'
import { isSharedSetSnapshot, MAX_SHARED_SET_SONGS, shareStore } from './shareStore.js'
import {
  sharedLyricsStore,
  verifyPublicationSecret,
  isSharedLyricsPayload,
  isCurrentEntryId,
  MAX_SHARED_LYRICS_SONGS,
} from './sharedLyricsStore.js'
import {
  setLinkStore,
  verifySetLinkSecret,
  isSetLinkPayload,
  SetLinkThrottledError,
  MAX_SET_LINK_SONGS,
} from './setLinkStore.js'
import {
  liveSetStore,
  verifyLiveSetSecret,
  isLiveSetManifestInput,
  LiveSetError,
  LiveSetThrottledError,
  LIVE_SET_MAX_CONTENT_BYTES,
  LIVE_SET_MAX_MANIFEST_BYTES,
  MAX_LIVE_SET_SONGS,
} from './liveSetStore.js'
import { extractSongsWithGemini, isExpectedSongCount, type SheetFilePart } from './extractSheet.js'
import { resolveExtractionModel } from './extractionModel.js'
import {
  loadSharePreview,
  parseOgImagePath,
  parseSharePagePath,
  resolvePreviewOrigin,
} from './sharePreview.js'
import { buildFallbackHtml, injectPreviewMeta, loadIndexTemplate } from './htmlPreview.js'
import { renderOgCardPng } from './ogImage.js'
import type { SetLinkPayload, SharedLyricsPayload } from './types.js'
import { elapsedMs, recordTiming } from './metrics.js'


// Cost safeguard: cap concurrent instances (see plan §4.2).
setGlobalOptions({
  region: 'us-central1',
  maxInstances: 3,
  minInstances: 0,
  memory: '512MiB',
  // Requests made through Firebase Hosting are limited to 60 seconds, but
  // production extraction calls this HTTPS function directly. Allow enough
  // time for sequential Gemini batches in a multi-page packet.
  timeoutSeconds: 300,
  concurrency: 5,
})

export interface ScrapeResponse {
  results: ScrapeResult[]
  invalid: Array<{ input: string; reason: string }>
}

function secretFromRequest(req: Request): string {
  const header = (req.headers['authorization'] as string) || ''
  return (header.startsWith('Bearer ') ? header.slice(7) : header).trim()
}

/** Sends 429 and returns true when the caller is over the limit. */
function rejectIfLimited(req: Request, res: Response): boolean {
  const limitCheck = rateLimiter.checkIp(clientIpFromRequest(req))
  if (limitCheck.allowed) return false
  res.setHeader('Retry-After', String(limitCheck.retryAfterSeconds ?? 60))
  sendJsonError(
    res,
    429,
    'RATE_LIMITED',
    `Rate limit exceeded. Try again in ${limitCheck.retryAfterSeconds}s`
  )
  return true
}

const CURRENT_WRITE_LIMIT_PER_MINUTE = 120
const CURRENT_WRITE_LIMIT_IDS = 5000
const currentWriteLimits = new BoundedMap<{ count: number; resetAt: number }>(
  CURRENT_WRITE_LIMIT_IDS,
)

/** Caps current-song writes per publication; the scrape IP limiter is not involved. */
function rejectIfCurrentLimited(id: string, res: Response): boolean {
  const now = Date.now()
  const record = currentWriteLimits.get(id)
  if (!record || now >= record.resetAt) {
    currentWriteLimits.set(id, { count: 1, resetAt: now + 60_000 })
    return false
  }
  if (record.count >= CURRENT_WRITE_LIMIT_PER_MINUTE) {
    const retryAfter = Math.max(1, Math.ceil((record.resetAt - now) / 1000))
    res.setHeader('Retry-After', String(retryAfter))
    sendJsonError(
      res,
      429,
      'RATE_LIMITED',
      `Too many current song changes. Try again in ${retryAfter}s`,
    )
    return true
  }
  record.count++
  return false
}

const SEARCH_ADAPTERS = [
  ultimateGuitarSearchAdapter,
  pnwChordsSearchAdapter,
  essentialWorshipSearchAdapter,
  worshipTogetherSearchAdapter,
  worshipChordsNetSearchAdapter,
  worshipChordsSearchAdapter,
]

async function runSearch(upstreamQuery: string, adapter?: SearchAdapter) {
  const { candidates, outcomes } = await searchSites(
    adapter ? [adapter] : SEARCH_ADAPTERS,
    upstreamQuery
  )
  return {
    // One source returns all it found; the browser balances across sources.
    results: adapter
      ? candidates
      : selectCombinedSearchResults(candidates, upstreamQuery, DEFAULT_SEARCH_RESULT_LIMIT),
    sources: outcomes.map(toSourceStatus),
    partial: outcomes.some((outcome) => outcome.status === 'failed'),
  }
}

async function handleExtractSheet(req: Request, res: Response): Promise<void> {
  if (rejectIfLimited(req, res)) return

  const { files, apiKey, model, expectedSongCount } = req.body || {}
  if (!files || !Array.isArray(files) || files.length === 0) {
    sendJsonError(res, 400, 'BAD_REQUEST', 'Missing "files" array in request body')
    return
  }

  if (files.length > 10) {
    sendJsonError(res, 400, 'MAX_FILES_EXCEEDED', 'A maximum of 10 pages/images can be extracted at once')
    return
  }

  const allowed = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
  for (const f of files) {
    if (!f || typeof f !== 'object' || typeof f.mimeType !== 'string' || typeof f.base64Data !== 'string' || !f.mimeType || !f.base64Data) {
      sendJsonError(res, 400, 'INVALID_FILE_PAYLOAD', 'Each file must contain "mimeType" and "base64Data"')
      return
    }
    if (!allowed.includes(f.mimeType)) {
      sendJsonError(res, 400, 'UNSUPPORTED_MIME_TYPE', `Unsupported mime type: ${f.mimeType}. Allowed: ${allowed.join(', ')}`)
      return
    }
  }

  if (
    expectedSongCount !== undefined &&
    !isExpectedSongCount(expectedSongCount)
  ) {
    sendJsonError(res, 400, 'INVALID_EXPECTED_SONG_COUNT', 'Expected song count must be a positive whole number')
    return
  }

  try {
    res.status(200)
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8')
    res.setHeader('Cache-Control', 'no-cache, no-transform')
    res.flushHeaders()
    res.write(
      `${JSON.stringify({
        type: 'progress',
        message: 'Analyzing SongSelect sheet(s)...',
        completed: 0,
        total: files.length,
      })}\n`
    )
    const songs = await extractSongsWithGemini(files as SheetFilePart[], apiKey, resolveExtractionModel(model, apiKey), {
      expectedSongCount,
      onProgress: ({ type, expectedSongCount: expected, extractedSongCount: found, batchStartPage, batchEndPage, pageIndex, classification, route, diagnostic }) => {
        const message = type === 'analyzing'
          ? 'Checking PDF text layers...'
          : type === 'page-route'
            ? route === 'deterministic'
              ? `Page ${pageIndex}: selectable text detected — extracting directly.`
              : `Page ${pageIndex}: ${classification === 'image' ? 'image upload' : `${classification} PDF`} — using Gemini${diagnostic ? ` (${diagnostic})` : ''}.`
          : type === 'deterministic'
            ? `Extracting ${batchEndPage} selectable-text PDF page${batchEndPage === 1 ? '' : 's'} directly...`
            : type === 'batch'
              ? `Using Gemini for pages ${batchStartPage}-${batchEndPage}...`
              : type === 'merging'
                ? 'Merging extracted pages...'
                : `Found ${found} of ${expected} songs - checking for missing songs...`
        res.write(
          `${JSON.stringify({
            type: 'progress',
            message,
            completed: type === 'batch' ? Math.max(0, (batchStartPage ?? 1) - 1) : 0,
            total: files.length,
          })}\n`
        )
      },
    })
    res.end(`${JSON.stringify({ type: 'result', songs })}\n`)
    return
  } catch (err) {
    const msg = (err as Error).message || 'Extraction failed'
    if (res.headersSent) {
      res.end(`${JSON.stringify({ type: 'error', message: msg })}\n`)
    } else {
      const status = msg.includes('GEMINI_API_KEY is not configured') ? 400 : 500
      sendJsonError(res, status, 'EXTRACTION_FAILED', msg)
    }
    return
  }
}

export const api = onRequest(async (req, res) => {
  // Handle CORS and preflight
  if (handleCors(req, res)) {
    return
  }

  // Health check endpoint
  if (req.method === 'GET' && (req.path === '/api/health' || req.path === '/health')) {
    if (process.env.LOG_CLIENT_IP_HEADERS === '1') {
      console.info('[client-ip]', {
        xff: req.headers['x-forwarded-for'],
        fastly: req.headers['fastly-client-ip'],
        ip: req.ip,
      })
    }
    res.status(200).json({ ok: true })
    return
  }

  // Scrape endpoint
  if (req.path === '/api/scrape' || req.path === '/scrape') {
    if (req.method !== 'POST') {
      sendJsonError(res, 405, 'METHOD_NOT_ALLOWED', 'Only POST is allowed for /api/scrape')
      return
    }

    if (rejectIfLimited(req, res)) return

    const { urls } = req.body || {}
    if (!urls || !Array.isArray(urls)) {
      sendJsonError(res, 400, 'BAD_REQUEST', 'Body must contain a "urls" array')
      return
    }

    if (urls.length > MAX_URLS_PER_REQUEST) {
      sendJsonError(
        res,
        400,
        'MAX_URLS_EXCEEDED',
        `Maximum ${MAX_URLS_PER_REQUEST} URLs per request allowed (received ${urls.length})`
      )
      return
    }

    const { valid, invalid } = validateUrls(urls)
    // A continuously filled queue keeps both workers busy instead of waiting
    // for the slowest song in each fixed pair.
    const results: ScrapeResult[] = await scrapeUrls(valid.map((item) => item.url))

    // Set short cache header for scrape responses
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=120')
    res.status(200).json({
      results,
      invalid,
    } satisfies ScrapeResponse)
    return
  }

  // Search endpoint: GET /api/search?q=
  if (req.path === '/api/search' || req.path === '/search') {
    if (req.method !== 'GET') {
      sendJsonError(res, 405, 'METHOD_NOT_ALLOWED', 'Only GET is allowed for /api/search')
      return
    }

    const query = String(req.query.q || '').trim()
    if (!query) {
      sendJsonError(res, 400, 'BAD_REQUEST', 'Missing "q" search query parameter')
      return
    }

    // `site` asks for one source, so the browser can show each as it arrives.
    const site = String(req.query.site || '')
    const adapter = SEARCH_ADAPTERS.find((candidate) => candidate.site === site)
    if (site && !adapter) {
      sendJsonError(res, 400, 'BAD_REQUEST', 'Unknown "site" search source')
      return
    }

    if (rejectIfLimited(req, res)) return

    const searchStartedAt = Date.now()
    try {
      const lookup = await searchCache.search(query, (q) => runSearch(q, adapter), adapter?.site)
      const { results, sources, partial } = lookup.data
      recordTiming({
        operation: 'search.total',
        durationMs: elapsedMs(searchStartedAt),
        outcome: partial ? 'partial' : results.length > 0 ? 'ok' : 'empty',
        cacheStatus: lookup.cacheStatus === 'hit' ? 'hit' : 'miss',
      })

      // A partial response may change when a failed site recovers; do not let a
      // shared HTTP cache keep it for the full complete-response TTL. Complete
      // hits advertise only the freshness that actually remains.
      if (partial) {
        res.setHeader('Cache-Control', 'private, no-store')
      } else {
        const ttlSeconds = Math.max(1, Math.floor((lookup.expiresAt - Date.now()) / 1000))
        res.setHeader('Cache-Control', `public, max-age=${ttlSeconds}, s-maxage=${ttlSeconds}`)
      }
      res.setHeader('X-Search-Cache', lookup.cacheStatus)
      res.status(200).json({
        query,
        results,
        sources,
        partial,
      })
      return
    } catch (err) {
      recordTiming({
        operation: 'search.total',
        durationMs: elapsedMs(searchStartedAt),
        outcome: 'error',
      })
      sendJsonError(res, 500, 'SEARCH_FAILED', (err as Error).message || 'Failed to search songs')
      return
    }
  }

  // Optional official simplification: POST /api/simplify
  // Kept separate so the original chart is never delayed by this request.
  if (req.path === '/api/simplify' || req.path === '/simplify') {
    if (req.method !== 'POST') {
      sendJsonError(res, 405, 'METHOD_NOT_ALLOWED', 'Only POST is allowed for /api/simplify')
      return
    }

    if (rejectIfLimited(req, res)) return

    const url = typeof req.body?.url === 'string' ? req.body.url.trim() : ''
    const checked = checkUrl(url)
    if (!url || !checked.ok) {
      sendJsonError(res, 400, 'INVALID_URL', checked.ok ? 'Missing "url" body field' : checked.reason)
      return
    }

    try {
      const result = await loadOfficialSimplification(checked.url)
      res.setHeader('Cache-Control', 'no-store')
      res.status(200).json(result)
      return
    } catch (err) {
      const code = (err as { code?: string })?.code
      if (code === 'INVALID_URL') {
        sendJsonError(res, 400, 'INVALID_URL', (err as Error).message)
        return
      }
      // Enrichment is optional: the original chart remains usable.
      res.setHeader('Cache-Control', 'no-store')
      res.status(200).json({
        status: 'unavailable',
        code: code ?? 'SIMPLIFICATION_FAILED',
        message: (err as Error).message || 'Could not load the official simplified chart',
      })
      return
    }
  }

  // Immutable Firestore-backed shared set creation: POST /api/share
  if (req.path === '/api/share' || req.path === '/share') {
    if (req.method !== 'POST') {
      sendJsonError(res, 405, 'METHOD_NOT_ALLOWED', 'Only POST is allowed for /api/share')
      return
    }

    if (rejectIfLimited(req, res)) return
    const { snapshot } = req.body || {}
    const contentLength = Number(req.headers['content-length'] || 0)
    if (Number.isFinite(contentLength) && contentLength > 9 * 1024 * 1024) {
      sendJsonError(res, 413, 'PAYLOAD_TOO_LARGE', 'Shared set data is too large')
      return
    }
    if (Array.isArray(snapshot?.songs) && snapshot.songs.length > MAX_SHARED_SET_SONGS) {
      sendJsonError(res, 400, 'SONG_LIMIT_EXCEEDED', `Shared sets are limited to ${MAX_SHARED_SET_SONGS} songs`)
      return
    }
    if (!isSharedSetSnapshot(snapshot)) {
      sendJsonError(res, 400, 'BAD_REQUEST', 'Missing or invalid shared set snapshot')
      return
    }
    try {
      const created = await shareStore.create(snapshot)
      res.status(201).json({ id: created.id, expiresAt: created.expiresAt.toISOString() })
    } catch (err) {
      sendJsonError(res, 500, 'SHARE_CREATE_FAILED', (err as Error).message || 'Failed to create sharing link')
    }
    return
  }

  // Shared set lookup: GET /api/share/:id
  const shareMatch = req.path.match(/^\/(?:api\/)?share\/([a-zA-Z0-9_-]+)$/)
  if (shareMatch) {
    if (req.method !== 'GET') {
      sendJsonError(res, 405, 'METHOD_NOT_ALLOWED', 'Only GET is allowed for /api/share/:id')
      return
    }

    const id = shareMatch[1]
    let result
    try {
      result = await shareStore.get(id)
    } catch (err) {
      sendJsonError(res, 500, 'SHARE_LOOKUP_FAILED', (err as Error).message || 'Failed to retrieve sharing link')
      return
    }
    if (result.kind === 'expired') {
      sendJsonError(res, 410, 'EXPIRED', 'This sharing link has expired')
      return
    }
    if (result.kind === 'missing') {
      sendJsonError(res, 404, 'NOT_FOUND', 'Share link not found')
      return
    }

    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600')
    res.status(200).json({ id, snapshot: result.snapshot, expiresAt: result.expiresAt.toISOString() })
    return
  }

  // Lyrics share current song: PUT /api/lyrics-share/:id/current
  const lyricsCurrentMatch = req.path.match(
    /^\/(?:api\/)?lyrics-share\/([a-zA-Z0-9_-]+)\/current$/,
  )
  if (lyricsCurrentMatch) {
    if (req.method !== 'PUT') {
      sendJsonError(
        res,
        405,
        'METHOD_NOT_ALLOWED',
        'Only PUT is allowed for /api/lyrics-share/:id/current',
      )
      return
    }

    const id = lyricsCurrentMatch[1]

    const secret = secretFromRequest(req)
    if (!secret) {
      sendJsonError(res, 401, 'UNAUTHORIZED', 'Missing authorization secret')
      return
    }

    if (!verifyPublicationSecret(secret, id)) {
      sendJsonError(res, 403, 'FORBIDDEN', 'Invalid authorization secret for this publication')
      return
    }

    const entryId = req.body?.entryId
    if (!isCurrentEntryId(entryId)) {
      sendJsonError(res, 400, 'BAD_REQUEST', 'Missing or invalid entryId')
      return
    }

    if (rejectIfCurrentLimited(id, res)) return

    let result
    try {
      result = await sharedLyricsStore.setCurrent(id, entryId)
    } catch (err) {
      sendJsonError(
        res,
        500,
        'LYRICS_SHARE_FAILED',
        (err as Error).message || 'Failed to save current song',
      )
      return
    }

    if (result === 'missing') {
      sendJsonError(res, 404, 'NOT_FOUND', 'Lyrics share not found')
      return
    }

    if (result === 'expired') {
      sendJsonError(res, 410, 'EXPIRED', 'This lyrics share link has expired')
      return
    }

    res.status(200).json({ ok: true })
    return
  }

  // Lyrics share endpoints: PUT /api/lyrics-share/:id and GET /api/lyrics-share/:id
  const lyricsShareMatch = req.path.match(/^\/(?:api\/)?lyrics-share\/([a-zA-Z0-9_-]+)$/)
  if (lyricsShareMatch) {
    const id = lyricsShareMatch[1]

    if (req.method === 'PUT') {
      if (rejectIfLimited(req, res)) return

      const contentLength = Number(req.headers['content-length'] || 0)
      if (Number.isFinite(contentLength) && contentLength > 9 * 1024 * 1024) {
        sendJsonError(res, 413, 'PAYLOAD_TOO_LARGE', 'Shared lyrics data is too large')
        return
      }

      const secret = secretFromRequest(req)
      if (!secret) {
        sendJsonError(res, 401, 'UNAUTHORIZED', 'Missing authorization secret')
        return
      }

      if (!verifyPublicationSecret(secret, id)) {
        sendJsonError(res, 403, 'FORBIDDEN', 'Invalid authorization secret for this publication')
        return
      }

      const payload = (req.body?.payload ?? req.body) as SharedLyricsPayload
      if (!isSharedLyricsPayload(payload)) {
        sendJsonError(res, 400, 'BAD_REQUEST', 'Missing or invalid shared lyrics payload')
        return
      }

      if (payload.songs.length > MAX_SHARED_LYRICS_SONGS) {
        sendJsonError(res, 400, 'SONG_LIMIT_EXCEEDED', `Shared lyrics are limited to ${MAX_SHARED_LYRICS_SONGS} songs`)
        return
      }

      try {
        const result = await sharedLyricsStore.publish(id, payload)
        res.status(200).json({ id: result.id, expiresAt: result.expiresAt.toISOString() })
      } catch (err) {
        sendJsonError(res, 500, 'LYRICS_SHARE_FAILED', (err as Error).message || 'Failed to save lyrics publication')
      }
      return
    }

    if (req.method === 'GET') {
      res.setHeader('Cache-Control', 'no-store')
      let result
      try {
        result = await sharedLyricsStore.get(id)
      } catch (err) {
        sendJsonError(res, 500, 'LYRICS_LOOKUP_FAILED', (err as Error).message || 'Failed to retrieve shared lyrics')
        return
      }

      if (result.kind === 'expired') {
        sendJsonError(res, 410, 'EXPIRED', 'This lyrics share link has expired')
        return
      }

      if (result.kind === 'missing') {
        sendJsonError(res, 404, 'NOT_FOUND', 'Lyrics share not found')
        return
      }

      res.status(200).json({
        id,
        lyrics: result.lyrics,
        expiresAt: result.expiresAt.toISOString(),
        currentEntryId: result.currentEntryId,
      })
      return
    }

    sendJsonError(res, 405, 'METHOD_NOT_ALLOWED', 'Only GET and PUT are allowed for /api/lyrics-share/:id')
    return
  }


  // Set link endpoints: PUT /api/set-link/:id and GET /api/set-link/:id
  const setLinkMatch = req.path.match(/^\/(?:api\/)?set-link\/([A-Za-z0-9_-]{22})$/)
  if (setLinkMatch) {
    const id = setLinkMatch[1]

    if (req.method === 'PUT') {
      if (rejectIfLimited(req, res)) return

      const contentLength = Number(req.headers['content-length'] || 0)
      if (Number.isFinite(contentLength) && contentLength > 64 * 1024) {
        sendJsonError(res, 413, 'PAYLOAD_TOO_LARGE', 'Set link data is too large')
        return
      }

      const secret = secretFromRequest(req)
      if (!secret) {
        sendJsonError(res, 401, 'UNAUTHORIZED', 'Missing authorization secret')
        return
      }

      if (!verifySetLinkSecret(secret, id)) {
        sendJsonError(res, 403, 'FORBIDDEN', 'Invalid authorization secret for this set link')
        return
      }

      const payload = req.body?.payload as SetLinkPayload | undefined
      if (Array.isArray(payload?.songs) && payload.songs.length > MAX_SET_LINK_SONGS) {
        sendJsonError(res, 400, 'SONG_LIMIT_EXCEEDED', `Set links are limited to ${MAX_SET_LINK_SONGS} songs`)
        return
      }
      if (!isSetLinkPayload(payload)) {
        sendJsonError(res, 400, 'BAD_REQUEST', 'Missing or invalid set link payload')
        return
      }

      try {
        const result = await setLinkStore.publish(id, payload)
        res.status(200).json({ id: result.id, expiresAt: result.expiresAt.toISOString(), unchanged: result.unchanged })
      } catch (err) {
        if (err instanceof SetLinkThrottledError) {
          res.setHeader('Retry-After', String(err.retryAfterSeconds))
          sendJsonError(res, 429, 'RATE_LIMITED', err.message)
          return
        }
        sendJsonError(res, 500, 'SET_LINK_SAVE_FAILED', (err as Error).message || 'Failed to save set link')
      }
      return
    }

    if (req.method === 'GET') {
      res.setHeader('Cache-Control', 'no-store')
      let result
      try {
        result = await setLinkStore.get(id)
      } catch (err) {
        sendJsonError(res, 500, 'SET_LINK_LOOKUP_FAILED', (err as Error).message || 'Failed to retrieve set link')
        return
      }
      if (result.kind === 'expired') {
        sendJsonError(res, 410, 'EXPIRED', 'This set link has expired')
        return
      }
      if (result.kind === 'missing') {
        sendJsonError(res, 404, 'NOT_FOUND', 'Set link not found')
        return
      }
      res.status(200).json({ id, payload: result.payload, expiresAt: result.expiresAt.toISOString() })
      return
    }

    sendJsonError(res, 405, 'METHOD_NOT_ALLOWED', 'Only GET and PUT are allowed for /api/set-link/:id')
    return
  }

  // Live set endpoints: PUT/GET/DELETE /api/live-set/:id, POST /api/live-set/:id/resume
  // and PUT /api/live-set/:id/song/:hash
  const liveSetMatch = req.path.match(
    /^\/(?:api\/)?live-set\/([A-Za-z0-9_-]{22})(?:\/song\/([0-9a-f]{64}))?(?:\/(resume))?$/,
  )
  if (liveSetMatch) {
    const id = liveSetMatch[1]
    const songHash = liveSetMatch[2]
    const resume = liveSetMatch[3] === 'resume'

    // Sends the error response and returns true when the caller is not allowed to write.
    const rejectLiveWrite = (maxBytes: number): boolean => {
      const contentLength = Number(req.headers['content-length'] || 0)
      if (Number.isFinite(contentLength) && contentLength > maxBytes) {
        sendJsonError(res, 413, 'PAYLOAD_TOO_LARGE', 'Live set data is too large')
        return true
      }
      const secret = secretFromRequest(req)
      if (!secret) {
        sendJsonError(res, 401, 'UNAUTHORIZED', 'Missing authorization secret')
        return true
      }
      if (!verifyLiveSetSecret(secret, id)) {
        sendJsonError(res, 403, 'FORBIDDEN', 'Invalid authorization secret for this live set')
        return true
      }
      return false
    }
    const sendLiveError = (err: unknown, fallbackCode: string, fallbackMessage: string): void => {
      if (err instanceof LiveSetThrottledError) {
        res.setHeader('Retry-After', String(err.retryAfterSeconds))
        sendJsonError(res, 429, 'RATE_LIMITED', err.message)
      } else if (err instanceof LiveSetError) {
        res.status(err.status).json({ error: { code: err.code, message: err.message, ...err.extra } })
      } else {
        sendJsonError(res, 500, fallbackCode, (err as Error).message || fallbackMessage)
      }
    }

    if (resume && req.method === 'POST') {
      if (rejectIfLimited(req, res)) return
      if (rejectLiveWrite(LIVE_SET_MAX_MANIFEST_BYTES)) return
      try {
        const result = await liveSetStore.resume(id)
        res.status(200).json({ id: result.id, rev: result.rev, status: 'live' })
      } catch (err) {
        sendLiveError(err, 'LIVE_SET_RESUME_FAILED', 'Failed to resume live set')
      }
      return
    }

    if (songHash && req.method === 'PUT') {
      if (rejectIfLimited(req, res)) return
      if (rejectLiveWrite(LIVE_SET_MAX_CONTENT_BYTES + 1024)) return
      try {
        const result = await liveSetStore.putSong(id, songHash, req.body?.content)
        res.status(200).json({ id, hash: songHash, created: result.created, expiresAt: result.expiresAt.toISOString() })
      } catch (err) {
        sendLiveError(err, 'LIVE_SET_SAVE_FAILED', 'Failed to save song content')
      }
      return
    }

    if (!songHash && !resume && req.method === 'PUT') {
      if (rejectIfLimited(req, res)) return
      if (rejectLiveWrite(LIVE_SET_MAX_MANIFEST_BYTES)) return
      const manifest = req.body?.manifest
      if (Array.isArray(manifest?.entries) && manifest.entries.length > MAX_LIVE_SET_SONGS) {
        sendJsonError(res, 400, 'SONG_LIMIT_EXCEEDED', `Live sets are limited to ${MAX_LIVE_SET_SONGS} songs`)
        return
      }
      if (!isLiveSetManifestInput(manifest)) {
        sendJsonError(res, 400, 'BAD_REQUEST', 'Missing or invalid live set manifest')
        return
      }
      try {
        const result = await liveSetStore.publish(id, manifest)
        res.status(200).json({
          id: result.id,
          rev: result.rev,
          expiresAt: result.expiresAt.toISOString(),
          unchanged: result.unchanged,
        })
      } catch (err) {
        sendLiveError(err, 'LIVE_SET_SAVE_FAILED', 'Failed to save live set')
      }
      return
    }

    if (!songHash && !resume && req.method === 'DELETE') {
      if (rejectIfLimited(req, res)) return
      if (rejectLiveWrite(LIVE_SET_MAX_MANIFEST_BYTES)) return
      try {
        const result = await liveSetStore.stop(id)
        res.status(200).json({ id: result.id, rev: result.rev, status: 'stopped' })
      } catch (err) {
        sendLiveError(err, 'LIVE_SET_STOP_FAILED', 'Failed to stop live set')
      }
      return
    }

    if (!songHash && !resume && req.method === 'GET') {
      res.setHeader('Cache-Control', 'no-store')
      let result
      try {
        result = await liveSetStore.get(id)
      } catch (err) {
        sendJsonError(res, 500, 'LIVE_SET_LOOKUP_FAILED', (err as Error).message || 'Failed to retrieve live set')
        return
      }
      if (result.kind === 'expired') {
        sendJsonError(res, 410, 'EXPIRED', 'This live set has expired')
        return
      }
      if (result.kind === 'missing') {
        sendJsonError(res, 404, 'NOT_FOUND', 'Live set not found')
        return
      }
      res.status(200).json({
        id,
        manifest: result.manifest,
        contents: result.contents,
        expiresAt: result.expiresAt.toISOString(),
      })
      return
    }

    sendJsonError(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed for this live set path')
    return
  }

  // Account deletion: DELETE /api/account
  if (req.path === '/api/account' || req.path === '/account') {
    if (req.method !== 'DELETE') {
      sendJsonError(res, 405, 'METHOD_NOT_ALLOWED', 'Only DELETE is allowed for /api/account')
      return
    }

    if (rejectIfLimited(req, res)) return

    const token = secretFromRequest(req)
    if (!token) {
      sendJsonError(res, 401, 'UNAUTHENTICATED', 'Sign in to delete your account')
      return
    }

    let uid: string
    let authTime: number
    try {
      const decoded = await getAuth().verifyIdToken(token, true)
      uid = decoded.uid
      authTime = decoded.auth_time
    } catch {
      sendJsonError(res, 401, 'UNAUTHENTICATED', 'Sign in to delete your account')
      return
    }

    if (Date.now() - authTime * 1000 > 5 * 60 * 1000) {
      sendJsonError(res, 401, 'REAUTH', 'Sign in again to delete your account')
      return
    }

    try {
      await accountStore.deleteAccountData(uid)
    } catch (err) {
      sendJsonError(
        res,
        500,
        'ACCOUNT_DELETE_FAILED',
        (err as Error).message || 'Failed to delete the account data',
      )
      return
    }

    try {
      await getAuth().deleteUser(uid)
    } catch (err) {
      sendJsonError(
        res,
        500,
        'ACCOUNT_DELETE_FAILED',
        (err as Error).message || 'Failed to delete the sign-in record',
      )
      return
    }

    res.status(204).end()
    return
  }

  // 404 for unrouted paths
  sendJsonError(res, 404, 'NOT_FOUND', `Cannot ${req.method} ${req.path}`)
})

export const purgeDeletedSets = onSchedule('every 24 hours', async () => {
  const counts = await accountStore.purgeDeletedSets()
  console.info('[account-purge]', counts)
})

// Uploads can hold a request for minutes; keep them off the main API's instances.
export const extractSheet = onRequest(
  { secrets: ['GEMINI_API_KEY'], maxInstances: 1, concurrency: 3 },
  async (req, res) => {
    if (handleCors(req, res)) return
    if (req.method !== 'POST') {
      sendJsonError(res, 405, 'METHOD_NOT_ALLOWED', 'Only POST is allowed')
      return
    }
    await handleExtractSheet(req, res)
  },
)

export const sharePreview = onRequest(
  { memory: '512MiB', maxInstances: 3, concurrency: 10, timeoutSeconds: 15 },
  async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD')
      sendJsonError(res, 405, 'METHOD_NOT_ALLOWED', 'Only GET and HEAD are allowed')
      return
    }

    const origin = resolvePreviewOrigin(req.headers)
    const ogMatch = parseOgImagePath(req.path)

    if (ogMatch) {
      try {
        const meta = await loadSharePreview(ogMatch.kind, ogMatch.id, origin)
        if (meta.useDynamicImage) {
          const png = await renderOgCardPng(meta)
          res.setHeader('Content-Type', 'image/png')
          res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300')
          res.status(200).send(png)
          return
        }
      } catch (err) {
        console.error('[share-preview-og]', err)
      }
      res.setHeader('Cache-Control', 'no-store')
      res.redirect(302, `${origin}/og-image.png`)
      return
    }

    if (req.path.startsWith('/og/')) {
      res.setHeader('Cache-Control', 'no-store')
      res.status(404).send('Not found')
      return
    }

    const pageMatch = parseSharePagePath(req.path)
    if (!pageMatch) {
      const template = await loadIndexTemplate(origin)
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      if (template) {
        res.setHeader('Cache-Control', 'no-cache')
        res.status(200).send(template)
      } else {
        res.setHeader('Cache-Control', 'no-store')
        res.status(503).send('Service temporarily unavailable')
      }
      return
    }

    const [template, meta] = await Promise.all([
      loadIndexTemplate(origin),
      loadSharePreview(pageMatch.kind, pageMatch.id, origin).catch((err) => {
        console.error('[share-preview-meta]', err)
        return null
      }),
    ])

    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    if (meta && template) {
      res.setHeader('Cache-Control', 'no-cache')
      res.status(200).send(injectPreviewMeta(template, meta))
      return
    }
    if (meta) {
      res.setHeader('Cache-Control', 'no-store')
      res.status(200).send(buildFallbackHtml(meta))
      return
    }
    if (template) {
      res.setHeader('Cache-Control', 'no-cache')
      res.status(200).send(template)
      return
    }
    res.setHeader('Cache-Control', 'no-store')
    res.status(503).send('Service temporarily unavailable')
  },
)
