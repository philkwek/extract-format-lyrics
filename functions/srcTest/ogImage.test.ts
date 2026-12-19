import { describe, expect, it } from 'vitest'
import { buildOgCardSvg, renderOgCardPng } from '../src/ogImage.js'
import type { SharePreviewMeta } from '../src/sharePreview.js'

const VALID_22 = 'AbCdEfGhIjKlMnOpQrStUv'

function makeMeta(overrides: Partial<SharePreviewMeta> = {}): SharePreviewMeta {
  return {
    kind: 'session',
    id: VALID_22,
    status: 'found',
    badge: 'Shared set',
    title: 'Sunday Morning — Sets & Sheets',
    setName: 'Sunday Morning',
    description: '6 songs · Morning Light (G)',
    songs: [
      { title: 'Morning Light', key: 'G' },
      { title: 'Steady Ground', key: 'D' },
      { title: 'Harbor Song', key: 'Em' },
      { title: 'Silver Horizon', key: 'C' },
      { title: 'Quiet Lantern', key: 'A' },
      { title: 'Homeward Trail', key: 'F' },
    ],
    songCount: 6,
    canonicalUrl: `https://setsandsheets.com/session/${VALID_22}`,
    ogImageUrl: `https://setsandsheets.com/og/session/${VALID_22}.png?v=11223344`,
    ogImageAlt: 'Sunday Morning preview',
    useDynamicImage: true,
    cacheTag: '11223344',
    ...overrides,
  }
}

function readPngDimensions(buffer: Buffer): { width: number; height: number } {
  const pngSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  expect(buffer.subarray(0, 8).equals(pngSig)).toBe(true)
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  }
}

describe('ogImage', () => {
  it('escapes XML-special characters and handles overflow count', () => {
    const svg = buildOgCardSvg(
      makeMeta({
        setName: 'Songs & Stories <Live> "2026"',
        songs: [
          { title: 'A very long original song title that should be truncated cleanly', key: 'Bb' },
          { title: 'Rock & Roll', key: 'E' },
          { title: 'Song Three', key: 'G' },
          { title: 'Song Four', key: 'C' },
          { title: 'Song Five', key: 'D' },
        ],
        songCount: 8,
      }),
    )

    expect(svg).toContain('Songs &amp;')
    expect(svg).toContain('Stories')
    expect(svg).toContain('&lt;Live&gt; &quot;2026&quot;')
    expect(svg).toContain('Rock &amp; Roll')
    expect(svg).toContain('+ 3 more')
    expect(svg).not.toContain('<Live>')
  })

  it('renders placeholder bars when a set has no song titles', () => {
    const svg = buildOgCardSvg(
      makeMeta({
        songs: [],
        songCount: 3,
      }),
    )

    expect(svg).toContain('>3 songs</text>')
    expect(svg).toContain('01')
    expect(svg).toContain('02')
    expect(svg).toContain('03')
  })

  it('shows a clear subtitle above the set title for every link type', () => {
    const cases: Array<{ overrides: Partial<SharePreviewMeta>; subtitle: string }> = [
      { overrides: { kind: 'session', badge: 'Set with chords' }, subtitle: 'Set with chords' },
      { overrides: { kind: 's', badge: 'Set with chords' }, subtitle: 'Set with chords' },
      { overrides: { kind: 'live', badge: 'Live set' }, subtitle: 'Live set with chords' },
      { overrides: { kind: 'lyrics', badge: 'Shared lyrics' }, subtitle: 'Shared lyrics' },
      { overrides: { kind: 'present', badge: 'Presentation' }, subtitle: 'Lyrics presentation' },
    ]

    for (const { overrides, subtitle } of cases) {
      const svg = buildOgCardSvg(makeMeta(overrides))
      const subtitleIndex = svg.indexOf(`>${subtitle}</text>`)
      const titleIndex = svg.indexOf('>Sunday</text>')
      expect(subtitleIndex).toBeGreaterThan(-1)
      expect(titleIndex).toBeGreaterThan(subtitleIndex)
    }
  })

  it('renders valid 1200x630 PNGs for all 4 card types', async () => {
    const cases: Array<Partial<SharePreviewMeta>> = [
      { kind: 'session', badge: 'Set with chords', cacheTag: 'set11111' },
      { kind: 'live', badge: 'Live set', cacheTag: 'liv22222' },
      {
        kind: 'lyrics',
        badge: 'Shared lyrics',
        songs: [{ title: 'Morning Light' }, { title: 'Steady Ground' }],
        songCount: 2,
        cacheTag: 'lyr33333',
      },
      {
        kind: 'present',
        badge: 'Presentation',
        songs: [{ title: 'Morning Light' }, { title: 'Steady Ground' }],
        songCount: 2,
        cacheTag: 'prs44444',
      },
    ]

    for (const overrides of cases) {
      const png = await renderOgCardPng(makeMeta(overrides))
      expect(readPngDimensions(png)).toEqual({ width: 1200, height: 630 })
      expect(png.byteLength).toBeGreaterThan(5_000)
    }
  })

  it('does not split emoji surrogate pairs when truncating titles', async () => {
    const meta = makeMeta({
      setName: '1234567890🎸rest',
      songs: [{ title: '12345678901234567🎸rest', key: 'G' }],
      songCount: 1,
      cacheTag: 'emoji111',
    })
    const svg = buildOgCardSvg(meta)
    const withoutValidPairs = svg.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '')
    expect(withoutValidPairs).not.toMatch(/[\uD800-\uDFFF]/)

    const png = await renderOgCardPng(meta)
    expect(readPngDimensions(png)).toEqual({ width: 1200, height: 630 })
  })
})
