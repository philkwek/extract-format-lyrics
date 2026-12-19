import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Request, Response } from 'express'

const { getSetLink, getSharedSet, getLiveSet, getSharedLyrics } = vi.hoisted(() => ({
  getSetLink: vi.fn(),
  getSharedSet: vi.fn(),
  getLiveSet: vi.fn(),
  getSharedLyrics: vi.fn(),
}))

vi.mock('../src/setLinkStore.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/setLinkStore.js')>()
  return { ...actual, setLinkStore: { ...actual.setLinkStore, get: getSetLink } }
})
vi.mock('../src/shareStore.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/shareStore.js')>()
  return { ...actual, shareStore: { ...actual.shareStore, get: getSharedSet } }
})
vi.mock('../src/liveSetStore.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/liveSetStore.js')>()
  return { ...actual, liveSetStore: { ...actual.liveSetStore, get: getLiveSet } }
})
vi.mock('../src/sharedLyricsStore.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/sharedLyricsStore.js')>()
  return { ...actual, sharedLyricsStore: { ...actual.sharedLyricsStore, get: getSharedLyrics } }
})

import { clearTemplateCache } from '../src/htmlPreview.js'
import { sharePreview } from '../src/index.js'

const VALID_22 = 'AbCdEfGhIjKlMnOpQrStUv'
const TEMPLATE_HTML = `<!doctype html>
<html lang="en">
<head>
  <title>Sets &amp; Sheets</title>
  <meta name="description" content="Default" />
  <link rel="canonical" href="https://setsandsheets.com/" />
  <meta property="og:title" content="Default" />
  <meta property="og:description" content="Default" />
  <meta property="og:url" content="https://setsandsheets.com/" />
  <meta property="og:image" content="https://setsandsheets.com/og-image.png" />
  <meta property="og:image:alt" content="Default" />
  <meta name="twitter:title" content="Default" />
  <meta name="twitter:description" content="Default" />
  <meta name="twitter:image" content="https://setsandsheets.com/og-image.png" />
</head>
<body><div id="root"></div></body>
</html>`

async function invoke(path: string, method = 'GET', headers: Record<string, string> = {}) {
  const outHeaders: Record<string, string> = {}
  let statusCode = 200
  let sentBody: unknown
  let redirectedTo: string | undefined

  const res = {
    setHeader: vi.fn((name: string, value: string) => {
      outHeaders[name.toLowerCase()] = value
    }),
    status: vi.fn((code: number) => {
      statusCode = code
      return res
    }),
    send: vi.fn((body: unknown) => {
      sentBody = body
      return res
    }),
    json: vi.fn((body: unknown) => {
      sentBody = body
      return res
    }),
    redirect: vi.fn((code: number, url: string) => {
      statusCode = code
      redirectedTo = url
      return res
    }),
  }

  const req = {
    method,
    path,
    headers: { host: 'setsandsheets.com', ...headers },
  }

  await sharePreview(req as unknown as Request, res as unknown as Response)
  return { statusCode, headers: outHeaders, body: sentBody, redirectedTo }
}

describe('sharePreview function', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    clearTemplateCache()
    getSetLink.mockReset()
    getSharedSet.mockReset()
    getLiveSet.mockReset()
    getSharedLyrics.mockReset()
    globalThis.fetch = vi.fn(async () => new Response(TEMPLATE_HTML, { status: 200 })) as typeof fetch
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('rejects non-GET/HEAD requests with 405', async () => {
    const result = await invoke(`/session/${VALID_22}`, 'POST')
    expect(result.statusCode).toBe(405)
    expect(result.headers.allow).toBe('GET, HEAD')
  })

  it('serves unmodified HTML without querying Firestore for local UUIDs', async () => {
    const result = await invoke('/session/550e8400-e29b-41d4-a716-446655440000')
    expect(result.statusCode).toBe(200)
    expect(result.headers['cache-control']).toBe('no-cache')
    expect(result.body).toBe(TEMPLATE_HTML)
    expect(getSetLink).not.toHaveBeenCalled()
  })

  it('serves injected HTML metadata for a live shared set', async () => {
    getSetLink.mockResolvedValue({
      kind: 'found',
      expiresAt: new Date('2027-01-01T00:00:00Z'),
      payload: {
        v: 1,
        name: 'Sunday Morning',
        songs: [{ entryId: 'e1', url: 'https://example.com/1', title: 'Morning Light', targetKey: 'G' }],
      },
    })

    const result = await invoke(`/session/${VALID_22}`)
    expect(result.statusCode).toBe(200)
    expect(result.headers['content-type']).toBe('text/html; charset=utf-8')
    expect(result.headers['cache-control']).toBe('no-cache')
    expect(String(result.body)).toContain('<title>Sunday Morning — Sets &amp; Sheets</title>')
    expect(String(result.body)).toContain('<meta name="robots" content="noindex, nofollow" />')
    expect(String(result.body)).toContain(`/og/session/${VALID_22}.png?v=`)
  })

  it('serves fallback HTML with no-store when index.html fails to load', async () => {
    globalThis.fetch = vi.fn(async () => new Response('error', { status: 500 })) as typeof fetch
    getSetLink.mockResolvedValue({
      kind: 'found',
      expiresAt: new Date('2027-01-01T00:00:00Z'),
      payload: {
        v: 1,
        name: 'Sunday Morning',
        songs: [{ entryId: 'e1', url: 'https://example.com/1', title: 'Morning Light', targetKey: 'G' }],
      },
    })

    const result = await invoke(`/session/${VALID_22}`)
    expect(result.statusCode).toBe(200)
    expect(result.headers['cache-control']).toBe('no-store')
    expect(String(result.body)).toContain('Reload page')
  })

  it('returns 404 with no-store for invalid /og/ paths without loading index.html', async () => {
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock as typeof fetch

    for (const badPath of ['/og/session/bad-id.png', `/og/session/${VALID_22}.jpg`, '/og/foo/bar']) {
      const result = await invoke(badPath)
      expect(result.statusCode).toBe(404)
      expect(result.headers['cache-control']).toBe('no-store')
    }
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('uses the static image for CJK sets in both HTML and /og/ requests', async () => {
    const cjkLookup = {
      kind: 'found' as const,
      expiresAt: new Date('2027-01-01T00:00:00Z'),
      payload: {
        v: 1 as const,
        name: '主日敬拜',
        songs: [{ entryId: 'e1', url: 'https://example.com/1', title: '奇妙恩典', targetKey: 'G' }],
      },
    }
    getSetLink.mockResolvedValue(cjkLookup)

    const page = await invoke(`/session/${VALID_22}`)
    expect(page.statusCode).toBe(200)
    expect(String(page.body)).toContain(
      '<meta property="og:image" content="https://setsandsheets.com/og-image.png" />',
    )

    const img = await invoke(`/og/session/${VALID_22}.png`)
    expect(img.statusCode).toBe(302)
    expect(img.headers['cache-control']).toBe('no-store')
    expect(img.redirectedTo).toBe('https://setsandsheets.com/og-image.png')
  })

  it('serves no-cache expired metadata when a link has expired', async () => {
    getSharedLyrics.mockResolvedValue({ kind: 'expired' })

    const result = await invoke('/lyrics/expired123')
    expect(result.statusCode).toBe(200)
    expect(result.headers['cache-control']).toBe('no-cache')
    expect(String(result.body)).toContain('Link expired — Sets &amp; Sheets')
  })

  it('serves a PNG image for /og/session/:id.png and redirects when expired', async () => {
    getSetLink.mockResolvedValueOnce({
      kind: 'found',
      expiresAt: new Date('2027-01-01T00:00:00Z'),
      payload: {
        v: 1,
        name: 'Sunday Morning',
        songs: [{ entryId: 'e1', url: 'https://example.com/1', title: 'Morning Light', targetKey: 'G' }],
      },
    })

    const img = await invoke(`/og/session/${VALID_22}.png`)
    expect(img.statusCode).toBe(200)
    expect(img.headers['content-type']).toBe('image/png')
    expect(Buffer.isBuffer(img.body)).toBe(true)

    getSetLink.mockResolvedValueOnce({ kind: 'expired' })
    const redirect = await invoke(`/og/session/${VALID_22}.png`)
    expect(redirect.statusCode).toBe(302)
    expect(redirect.headers['cache-control']).toBe('no-store')
    expect(redirect.redirectedTo).toBe('https://setsandsheets.com/og-image.png')
  })
})
