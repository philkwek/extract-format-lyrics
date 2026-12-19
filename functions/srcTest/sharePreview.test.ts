import { describe, expect, it, vi } from 'vitest'
import {
  buildFallbackHtml,
  clearTemplateCache,
  escapeHtmlAttr,
  injectPreviewMeta,
  loadIndexTemplate,
} from '../src/htmlPreview.js'
import {
  loadSharePreview,
  parseOgImagePath,
  parseSharePagePath,
  resolvePreviewOrigin,
} from '../src/sharePreview.js'

const VALID_22 = 'AbCdEfGhIjKlMnOpQrStUv'
const SAMPLE_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <script>window.__inlineFlag = "keep-me";</script>
  <title>Sets &amp; Sheets</title>
  <meta name="description"
    content="Default description." />
  <link rel="canonical" href="https://setsandsheets.com/" />
  <meta property="og:title" content="Default OG title" />
  <meta property="og:description"
    content="Default OG description." />
  <meta property="og:url" content="https://setsandsheets.com/" />
  <meta property="og:image" content="https://setsandsheets.com/og-image.png" />
  <meta property="og:image:type" content="image/png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="Default alt" />
  <meta name="twitter:title" content="Default twitter title" />
  <meta name="twitter:description"
    content="Default twitter description." />
  <meta name="twitter:image" content="https://setsandsheets.com/og-image.png" />
</head>
<body>
  <div id="root"></div>
  <script>console.log('<title>untouched</title>')</script>
</body>
</html>`

describe('parseSharePagePath', () => {
  it('parses all 5 shareable route types', () => {
    expect(parseSharePagePath(`/session/${VALID_22}`)).toEqual({ kind: 'session', id: VALID_22 })
    expect(parseSharePagePath(`/live/${VALID_22}/`)).toEqual({ kind: 'live', id: VALID_22 })
    expect(parseSharePagePath('/s/legacy123')).toEqual({ kind: 's', id: 'legacy123' })
    expect(parseSharePagePath('/lyrics/abc_123-def')).toEqual({ kind: 'lyrics', id: 'abc_123-def' })
    expect(parseSharePagePath('/present/abc_123-def')).toEqual({ kind: 'present', id: 'abc_123-def' })
  })

  it('rejects local UUIDs and nested sub-paths', () => {
    expect(parseSharePagePath('/session/550e8400-e29b-41d4-a716-446655440000')).toBeNull()
    expect(parseSharePagePath(`/session/${VALID_22}/pdf`)).toBeNull()
    expect(parseSharePagePath('/present/abc123/output')).toBeNull()
    expect(parseSharePagePath('/live/too-short')).toBeNull()
    expect(parseSharePagePath('/unknown/abc')).toBeNull()
  })
})

describe('parseOgImagePath', () => {
  it('parses valid OG PNG paths and rejects bad paths', () => {
    expect(parseOgImagePath(`/og/session/${VALID_22}.png`)).toEqual({
      kind: 'session',
      id: VALID_22,
    })
    expect(parseOgImagePath(`/og/live/${VALID_22}.png?v=deadbeef`)).toEqual({
      kind: 'live',
      id: VALID_22,
    })
    expect(parseOgImagePath('/og/s/legacy123.png')).toEqual({ kind: 's', id: 'legacy123' })
    expect(parseOgImagePath('/og/lyrics/pub123.png')).toEqual({ kind: 'lyrics', id: 'pub123' })
    expect(parseOgImagePath('/og/present/pub123.png')).toEqual({ kind: 'present', id: 'pub123' })
    expect(parseOgImagePath('/og/session/local-uuid.png')).toBeNull()
    expect(parseOgImagePath('/og/session/AbCdEfGhIjKlMnOpQrStUv.jpg')).toBeNull()
  })
})

describe('resolvePreviewOrigin', () => {
  it('maps production and unknown hosts to setsandsheets.com', () => {
    expect(resolvePreviewOrigin({ host: 'setsandsheets.com' }, false)).toBe(
      'https://setsandsheets.com',
    )
    expect(resolvePreviewOrigin({ host: 'extract-format-lyrics.web.app' }, false)).toBe(
      'https://setsandsheets.com',
    )
    expect(resolvePreviewOrigin({ host: 'evil.example.com' }, false)).toBe(
      'https://setsandsheets.com',
    )
  })

  it('allows Firebase preview channels', () => {
    expect(
      resolvePreviewOrigin({ 'x-forwarded-host': 'extract-format-lyrics--pr-42.web.app' }, false),
    ).toBe('https://extract-format-lyrics--pr-42.web.app')
  })

  it('allows localhost only when running in the emulator', () => {
    expect(resolvePreviewOrigin({ host: '127.0.0.1:5000' }, false)).toBe(
      'https://setsandsheets.com',
    )
    expect(resolvePreviewOrigin({ host: 'localhost:5000' }, true)).toBe('http://localhost:5000')
  })
})

describe('loadSharePreview', () => {
  const origin = 'https://setsandsheets.com'

  it('builds metadata for a shared set link (/session)', async () => {
    const meta = await loadSharePreview('session', VALID_22, origin, {
      getSetLink: async () => ({
        kind: 'found',
        expiresAt: new Date('2027-01-01T00:00:00Z'),
        payload: {
          v: 1,
          name: 'Sunday Morning',
          songs: [
            { entryId: 'e1', url: 'https://example.com/1', title: 'Morning Light', targetKey: 'G' },
            { entryId: 'e2', url: 'https://example.com/2', title: 'Steady Ground', targetKey: 'D' },
          ],
        },
      }),
    })

    expect(meta.status).toBe('found')
    expect(meta.badge).toBe('Set with chords')
    expect(meta.title).toBe('Sunday Morning — Sets & Sheets')
    expect(meta.description).toBe('2 songs · Morning Light (G), Steady Ground (D)')
    expect(meta.ogImageAlt).toBe('Sunday Morning — Set with chords (2 songs)')
    expect(meta.useDynamicImage).toBe(true)
    expect(meta.ogImageUrl).toMatch(
      new RegExp(`^https://setsandsheets\\.com/og/session/${VALID_22}\\.png\\?v=[0-9a-f]{8}$`),
    )
  })

  it('falls back cleanly when a set link has songs without titles', async () => {
    const meta = await loadSharePreview('session', VALID_22, origin, {
      getSetLink: async () => ({
        kind: 'found',
        expiresAt: new Date('2027-01-01T00:00:00Z'),
        payload: {
          v: 1,
          name: 'Midweek Set',
          songs: [{ entryId: 'e1', url: 'https://example.com/1' }],
        },
      }),
    })

    expect(meta.description).toBe('1 song')
    expect(meta.songs).toEqual([])
    expect(meta.songCount).toBe(1)
  })

  it('builds metadata for legacy shared sets (/s)', async () => {
    const meta = await loadSharePreview('s', 'legacy1', origin, {
      getSharedSet: async () => ({
        kind: 'found',
        expiresAt: new Date('2027-01-01T00:00:00Z'),
        snapshot: {
          v: 2,
          name: 'Evening Acoustic',
          songs: [
            {
              entryId: 'e1',
              targetKey: 'C',
              song: {
                id: 's1',
                title: 'Quiet Harbor',
                artist: 'Demo Band',
                sourceUrl: 'https://example.com/1',
                sourceSite: 'demo',
                originalKey: 'D',
                sections: [],
              },
            },
          ],
        },
      }),
    })

    expect(meta.status).toBe('found')
    expect(meta.badge).toBe('Set with chords')
    expect(meta.description).toBe('1 song · Quiet Harbor (C)')
    expect(meta.ogImageAlt).toBe('Evening Acoustic — Set with chords (1 song)')
    expect(meta.canonicalUrl).toBe('https://setsandsheets.com/s/legacy1')
  })

  it('builds metadata for live and stopped live sets', async () => {
    const live = await loadSharePreview('live', VALID_22, origin, {
      getLiveSet: async () => ({
        kind: 'found',
        expiresAt: new Date('2027-01-01T00:00:00Z'),
        manifest: {
          v: 1,
          name: 'Friday Night',
          status: 'live',
          rev: 4,
          entries: [{ entryId: 'e1', contentHash: 'a'.repeat(64), targetKey: 'A' }],
        },
        contents: {
          ['a'.repeat(64)]: {
            song: {
              id: 's1',
              title: 'Open Road',
              artist: 'Demo',
              sourceUrl: 'https://example.com/1',
              sourceSite: 'demo',
              originalKey: 'G',
              sections: [],
            },
          },
        },
      }),
    })
    expect(live.status).toBe('found')
    expect(live.badge).toBe('Live set')
    expect(live.title).toBe('Friday Night (Live) — Sets & Sheets')
    expect(live.description).toBe('Live set · 1 song · Open Road (A)')

    const stopped = await loadSharePreview('live', VALID_22, origin, {
      getLiveSet: async () => ({
        kind: 'found',
        expiresAt: new Date('2027-01-01T00:00:00Z'),
        manifest: { v: 1, name: 'Friday Night', status: 'stopped', rev: 5, entries: [] },
        contents: {},
      }),
    })
    expect(stopped.status).toBe('stopped')
    expect(stopped.description).toBe('This live set has ended.')
    expect(stopped.useDynamicImage).toBe(false)
    expect(stopped.ogImageUrl).toBe('https://setsandsheets.com/og-image.png')
  })

  it('builds metadata for shared lyrics and presentation links', async () => {
    const getSharedLyrics = async () => ({
      kind: 'found' as const,
      expiresAt: new Date('2027-01-01T00:00:00Z'),
      currentEntryId: 'e1',
      lyrics: {
        v: 1 as const,
        name: 'Youth Night',
        songs: [
          { entryId: 'e1', title: 'Lanterns', sections: [] },
          { entryId: 'e2', title: 'North Star', sections: [] },
        ],
      },
    })

    const lyrics = await loadSharePreview('lyrics', 'pub1', origin, { getSharedLyrics })
    expect(lyrics.badge).toBe('Shared lyrics')
    expect(lyrics.title).toBe('Youth Night — Lyrics · Sets & Sheets')
    expect(lyrics.description).toBe('Lyrics · 2 songs · Lanterns, North Star')
    expect(lyrics.ogImageAlt).toBe('Youth Night — Lyrics (2 songs)')

    const present = await loadSharePreview('present', 'pub1', origin, { getSharedLyrics })
    expect(present.badge).toBe('Presentation')
    expect(present.title).toBe('Youth Night — Presentation · Sets & Sheets')
    expect(present.description).toBe('Presentation · 2 songs · Lanterns, North Star')
    expect(present.ogImageAlt).toBe('Youth Night — Presentation (2 songs)')
  })

  it('handles expired and missing links', async () => {
    const expired = await loadSharePreview('session', VALID_22, origin, {
      getSetLink: async () => ({ kind: 'expired' }),
    })
    expect(expired.status).toBe('expired')
    expect(expired.title).toBe('Link expired — Sets & Sheets')
    expect(expired.description).toBe('This link has expired.')
    expect(expired.useDynamicImage).toBe(false)

    const missing = await loadSharePreview('session', VALID_22, origin, {
      getSetLink: async () => ({ kind: 'missing' }),
    })
    expect(missing.status).toBe('missing')
    expect(missing.useDynamicImage).toBe(false)
  })

  it('falls back to the static image for CJK titles while keeping text metadata', async () => {
    const meta = await loadSharePreview('session', VALID_22, origin, {
      getSetLink: async () => ({
        kind: 'found',
        expiresAt: new Date('2027-01-01T00:00:00Z'),
        payload: {
          v: 1,
          name: '主日敬拜歌单',
          songs: [{ entryId: 'e1', url: 'https://example.com/1', title: '奇妙恩典', targetKey: 'G' }],
        },
      }),
    })
    expect(meta.status).toBe('found')
    expect(meta.useDynamicImage).toBe(false)
    expect(meta.cacheTag).toBeUndefined()
    expect(meta.ogImageUrl).toBe('https://setsandsheets.com/og-image.png')
    expect(meta.title).toBe('主日敬拜歌单 — Sets & Sheets')
    expect(meta.description).toBe('1 song · 奇妙恩典 (G)')
  })

  it('does not split emoji surrogate pairs when truncating descriptions', async () => {
    const longTitle = `${'a'.repeat(143)}🎸rest`
    const meta = await loadSharePreview('session', VALID_22, origin, {
      getSetLink: async () => ({
        kind: 'found',
        expiresAt: new Date('2027-01-01T00:00:00Z'),
        payload: {
          v: 1,
          name: 'Sunday',
          songs: [{ entryId: 'e1', url: 'https://example.com/1', title: longTitle }],
        },
      }),
    })
    const withoutValidPairs = meta.description.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '')
    expect(withoutValidPairs).not.toMatch(/[\uD800-\uDFFF]/)
    expect(meta.description.endsWith('…')).toBe(true)
  })
})

describe('htmlPreview', () => {
  it('escapes HTML attribute characters and strips control chars', () => {
    expect(escapeHtmlAttr('A & B <"C"> \'D\'\nE')).toBe('A &amp; B &lt;&quot;C&quot;&gt; &#39;D&#39; E')
  })

  it('replaces head meta tags while preserving inline scripts and body', () => {
    const html = injectPreviewMeta(SAMPLE_HTML, {
      kind: 'session',
      id: VALID_22,
      status: 'found',
      badge: 'Shared set',
      title: 'Friends & Family "Night" — Sets & Sheets',
      setName: 'Friends & Family "Night"',
      description: '2 songs · Morning Light (G), Steady Ground (D)',
      songs: [],
      songCount: 2,
      canonicalUrl: `https://setsandsheets.com/session/${VALID_22}`,
      ogImageUrl: `https://setsandsheets.com/og/session/${VALID_22}.png?v=1234abcd`,
      ogImageAlt: 'Alt <safe>',
      useDynamicImage: true,
      cacheTag: '1234abcd',
    })

    expect(html).toContain('<title>Friends &amp; Family &quot;Night&quot; — Sets &amp; Sheets</title>')
    expect(html).toContain(
      '<meta property="og:image" content="https://setsandsheets.com/og/session/AbCdEfGhIjKlMnOpQrStUv.png?v=1234abcd" />',
    )
    expect(html).toContain('<meta property="og:image:alt" content="Alt &lt;safe&gt;" />')
    expect(html).toContain('<meta name="robots" content="noindex, nofollow" />')
    expect(html).toContain('window.__inlineFlag = "keep-me";')
    expect(html).toContain("console.log('<title>untouched</title>')")
  })

  it('returns HTML unchanged for missing status', () => {
    const html = injectPreviewMeta(SAMPLE_HTML, {
      kind: 'session',
      id: VALID_22,
      status: 'missing',
      badge: '',
      title: 'ignored',
      description: 'ignored',
      songs: [],
      songCount: 0,
      canonicalUrl: 'https://setsandsheets.com/',
      ogImageUrl: 'https://setsandsheets.com/og-image.png',
      ogImageAlt: 'ignored',
      useDynamicImage: false,
    })
    expect(html).toBe(SAMPLE_HTML)
  })

  it('builds a valid fallback HTML document', () => {
    const html = buildFallbackHtml({
      kind: 'live',
      id: VALID_22,
      status: 'found',
      badge: 'Live set',
      title: 'Evening Set (Live) — Sets & Sheets',
      setName: 'Evening Set',
      description: 'Live set · 1 song · Open Road (G)',
      songs: [],
      songCount: 1,
      canonicalUrl: `https://setsandsheets.com/live/${VALID_22}`,
      ogImageUrl: `https://setsandsheets.com/og/live/${VALID_22}.png?v=aaaa1111`,
      ogImageAlt: 'Evening Set',
      useDynamicImage: true,
    })
    expect(html).toContain('<!doctype html>')
    expect(html).toContain('<meta property="og:image:type" content="image/png" />')
    expect(html).toContain('<meta name="robots" content="noindex, nofollow" />')
    expect(html).toContain('Reload page')
    expect(html).toContain('Evening Set (Live) — Sets &amp; Sheets')
  })
})

describe('loadIndexTemplate', () => {
  it('caches within TTL, revalidates with ETag, falls back to stale cache, and clears all origins', async () => {
    clearTemplateCache()
    const previewOrigin = 'https://extract-format-lyrics--pr-99.web.app'
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('<head><title>v1</title></head>', { status: 200, headers: { etag: '"v1"' } }))
      .mockResolvedValueOnce(new Response(null, { status: 304 }))
      .mockResolvedValueOnce(new Response('<head><title>v2</title></head>', { status: 200, headers: { etag: '"v2"' } }))
      .mockResolvedValueOnce(new Response('error', { status: 500 }))
      .mockRejectedValueOnce(new Error('network down'))

    expect(await loadIndexTemplate(previewOrigin, fetchImpl, 1_000)).toBe(
      '<head><title>v1</title></head>',
    )
    expect(await loadIndexTemplate(previewOrigin, fetchImpl, 5_000)).toBe(
      '<head><title>v1</title></head>',
    )
    expect(fetchImpl).toHaveBeenCalledTimes(1)

    expect(await loadIndexTemplate(previewOrigin, fetchImpl, 12_000)).toBe(
      '<head><title>v1</title></head>',
    )
    expect(fetchImpl.mock.calls[1]?.[1]?.headers).toEqual({
      accept: 'text/html',
      'if-none-match': '"v1"',
    })

    expect(await loadIndexTemplate(previewOrigin, fetchImpl, 25_000)).toBe(
      '<head><title>v2</title></head>',
    )

    expect(await loadIndexTemplate(previewOrigin, fetchImpl, 40_000)).toBe(
      '<head><title>v2</title></head>',
    )

    clearTemplateCache()
    expect(await loadIndexTemplate(previewOrigin, fetchImpl, 41_000)).toBeNull()
  })
})
