// @vitest-environment jsdom
import fs from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PDFDocument, PDFPage } from 'pdf-lib'
import {
  buildSetPdf,
  deliverPdf,
  hasCjkText,
  sanitizePdfFilename,
  wholeOffsetFontkit,
  type PdfDocumentInput,
} from '../../src/lib/exportSetPdf'
import { isMobileOrTablet } from '../../src/lib/device'
import type { Section } from '../../src/types/song'

vi.mock('../../src/lib/device', () => ({
  isMobileOrTablet: vi.fn(() => false),
}))

const sampleSections: Section[] = [
  {
    type: 'Verse',
    label: 'Verse 1',
    lines: [
      { kind: 'chords-only', chords: ['G', 'D/F#', 'Em7', 'C'] },
      {
        kind: 'lyric',
        text: 'Amazing grace how sweet the sound',
        chords: [
          { pos: 0, chord: 'G' },
          { pos: 14, chord: 'C' },
          { pos: 28, chord: 'G' },
        ],
      },
      { kind: 'lyric', text: '', chords: [] },
      { kind: 'tab', raw: 'e|--3---2---0---|' },
    ],
  },
]

function makeInput(overrides?: Partial<PdfDocumentInput>): PdfDocumentInput {
  return {
    setName: 'Sunday Morning Set',
    createdAt: new Date(2026, 11, 7, 10).getTime(),
    coverEntries: [
      { title: 'Amazing Grace', artist: 'John Newton', meta: 'Key G · Capo 2', missing: false },
      { title: 'Missing Song', artist: 'Someone', meta: 'Key D', missing: true },
    ],
    songPages: [
      {
        title: 'Amazing Grace',
        artist: 'John Newton',
        meta: ['Key G', 'Capo 2', 'WorshipChords'],
        showTitle: true,
        charWidthAt16Px: 9.6,
        page: {
          fontSizePx: 14,
          columns: 1,
          columnsData: [sampleSections],
        },
      },
      {
        title: 'Amazing Grace',
        artist: 'John Newton',
        meta: ['Key G'],
        showTitle: false,
        charWidthAt16Px: 9.6,
        page: {
          fontSizePx: 14,
          columns: 2,
          columnsData: [sampleSections, sampleSections],
        },
      },
    ],
    ...overrides,
  }
}

beforeEach(() => {
  vi.mocked(isMobileOrTablet).mockReturnValue(false)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('sanitizePdfFilename', () => {
  it('strips invalid filename characters and appends .pdf', () => {
    expect(sanitizePdfFilename('Sunday / Set: "Morning" *?<>|')).toBe('Sunday Set Morning.pdf')
  })

  it('falls back to set.pdf when empty', () => {
    expect(sanitizePdfFilename('   ///   ')).toBe('set.pdf')
  })
})

describe('hasCjkText', () => {
  it('detects CJK characters and ignores Latin', () => {
    expect(hasCjkText('Amazing Grace')).toBe(false)
    expect(hasCjkText('奇异恩典')).toBe(true)
    expect(hasCjkText('찬양')).toBe(true)
  })
})

describe('buildSetPdf', () => {
  it('builds a valid A4 PDF with embedded brand fonts and expected page count', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (typeof url === 'string' && url.startsWith('/fonts/pdf/')) {
          const filePath = path.join(process.cwd(), 'public', url)
          const buf = fs.readFileSync(filePath)
          return {
            ok: true,
            arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
          } as Response
        }
        return { ok: false } as Response
      }),
    )

    const bytes = await buildSetPdf(makeInput())
    const doc = await PDFDocument.load(bytes)

    expect(doc.getPageCount()).toBe(3)
    const { width, height } = doc.getPage(0).getSize()
    expect(width).toBeCloseTo(595.28, 1)
    expect(height).toBeCloseTo(841.89, 1)
  })

  it('draws sharps, flats and whole tab lines with the brand fonts', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (!url.startsWith('/fonts/pdf/')) return { ok: false } as Response
        const buf = fs.readFileSync(path.join(process.cwd(), 'public', url))
        return { ok: true, arrayBuffer: async () => new Uint8Array(buf).buffer } as Response
      }),
    )
    const drawText = vi.spyOn(PDFPage.prototype, 'drawText')
    const raw = `e|${'-0-2-3-'.repeat(20)}|`
    const input = makeInput()
    input.songPages = [
      {
        ...input.songPages[0],
        page: {
          fontSizePx: 14,
          columns: 2,
          columnsData: [
            [
              {
                type: 'Verse',
                label: 'Verse 1',
                lines: [
                  { kind: 'lyric', text: 'la 奇 la', chords: [{ pos: 0, chord: 'F♯m/B♭' }] },
                  { kind: 'tab', raw },
                ],
              },
            ],
            [],
          ],
        },
      },
    ]

    await buildSetPdf(input)

    const drawn = drawText.mock.calls.map(([text]) => text)
    expect(drawn).toContain('F#m/Bb')
    expect(drawn).toContain('la ? la')
    expect(drawn).toContain(raw)
  })

  it('colours the chords of a timed line and draws its bars like lyrics', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false }) as Response),
    )
    const drawText = vi.spyOn(PDFPage.prototype, 'drawText')
    const input = makeInput()
    const lines: Section['lines'] = [
      { kind: 'chords-only', chords: ['G', 'A'], marks: ['| ', ' /// | ', ' // |'] },
    ]
    input.songPages = [
      {
        ...input.songPages[0],
        page: {
          fontSizePx: 14,
          columns: 1,
          columnsData: [[{ type: 'Intro', label: 'Intro', lines }]],
        },
      },
    ]

    await buildSetPdf(input)

    const colorOf = (text: string) =>
      JSON.stringify(drawText.mock.calls.find((call) => call[0] === text)?.[1]?.color)
    expect(colorOf('G')).toBe(colorOf('A'))
    expect(colorOf(' /// | ')).toBe(colorOf(' // |'))
    expect(colorOf('G')).not.toBe(colorOf(' // |'))
  })

  it('uses a TrueType font that has the letters of the song', async () => {
    const fetchMock = vi.fn(async (url: string) => ({ ok: false, url }) as Response)
    vi.stubGlobal('fetch', fetchMock)
    const cjkFontFor = async (setName: string) => {
      fetchMock.mockClear()
      await buildSetPdf({ ...makeInput(), setName })
      return fetchMock.mock.calls.map(([url]) => url).filter((url) => url.startsWith('https:'))
    }

    expect(await cjkFontFor('Sunday')).toEqual([])
    expect(await cjkFontFor('小灯')).toEqual([expect.stringMatching(/SansSC.*\.ttf$/)])
    expect(await cjkFontFor('작은 등불')).toEqual([expect.stringMatching(/SansKR.*\.ttf$/)])
    expect(await cjkFontFor('작은 등불 小灯')).toHaveLength(2)
  })

  it('keeps whole glyph offsets in a trimmed font', async () => {
    const bytes = fs.readFileSync(path.join(process.cwd(), 'public/fonts/pdf/JetBrainsMono-Regular.ttf'))
    const subset = wholeOffsetFontkit.create(bytes).createSubset()
    subset.includeGlyph(40)
    const chunks: Uint8Array[] = []
    await new Promise((resolve) => {
      subset
        .encodeStream()
        .on('data', (chunk) => chunks.push(chunk))
        .on('end', () => resolve(null))
    })
    const trimmed = wholeOffsetFontkit.create(Buffer.concat(chunks))
    const { head } = trimmed as unknown as { head: { indexToLocFormat: number } }
    expect(head.indexToLocFormat).toBe(1)
  })

  it('falls back cleanly when offline and handles symbols, emoji, CJK, and compact cover', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline')
      }),
    )

    const manyEntries = Array.from({ length: 18 }, (_, i) => ({
      title: `Song ${i + 1} 🎵`,
      artist: i % 2 === 0 ? 'Artist' : '',
      meta: 'Key F♯',
      missing: i === 17,
    }))

    const bytes = await buildSetPdf(
      makeInput({
        setName: 'Set — F♯ / B♭ “Live” 奇异恩典',
        coverEntries: manyEntries,
        songPages: [
          {
            title: 'Song 1',
            artist: 'Artist',
            meta: ['Key F♯'],
            showTitle: true,
            charWidthAt16Px: 9.6,
            page: {
              fontSizePx: 14,
              columns: 1,
              columnsData: [
                [
                  {
                    type: 'Verse',
                    label: 'Verse 1',
                    lines: [
                      {
                        kind: 'lyric',
                        text: '奇异恩典 🎵 — praise',
                        chords: [{ pos: 0, chord: 'F♯m7' }],
                      },
                    ],
                  },
                ],
              ],
            },
          },
        ],
      }),
    )

    const doc = await PDFDocument.load(bytes)
    expect(doc.getPageCount()).toBe(2)
  })
})

describe('deliverPdf', () => {
  it('downloads via anchor on desktop', async () => {
    vi.mocked(isMobileOrTablet).mockReturnValue(false)
    const createObjectURL = vi.fn(() => 'blob:mock-url')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })

    const clickSpy = vi.fn()
    const origCreateElement = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = origCreateElement(tagName)
      if (tagName === 'a') {
        el.click = clickSpy
      }
      return el
    })

    await deliverPdf(new Uint8Array([1, 2, 3]), 'Sunday Set.pdf', 'Sunday Set')

    expect(createObjectURL).toHaveBeenCalledTimes(1)
    expect(clickSpy).toHaveBeenCalledTimes(1)
  })

  it('uses navigator.share on mobile when supported', async () => {
    vi.mocked(isMobileOrTablet).mockReturnValue(true)
    const share = vi.fn(async () => {})
    const canShare = vi.fn(() => true)
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: canShare })
    Object.defineProperty(navigator, 'share', { configurable: true, value: share })

    await deliverPdf(new Uint8Array([1, 2, 3]), 'Sunday Set.pdf', 'Sunday Set')

    expect(canShare).toHaveBeenCalledTimes(1)
    expect(share).toHaveBeenCalledTimes(1)
  })

  it('does not fall back to download when user cancels share sheet (AbortError)', async () => {
    vi.mocked(isMobileOrTablet).mockReturnValue(true)
    const share = vi.fn(async () => {
      throw new DOMException('Cancelled', 'AbortError')
    })
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true })
    Object.defineProperty(navigator, 'share', { configurable: true, value: share })

    const createObjectURL = vi.fn(() => 'blob:mock-url')
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL: vi.fn() })

    await deliverPdf(new Uint8Array([1, 2, 3]), 'Sunday Set.pdf')

    expect(createObjectURL).not.toHaveBeenCalled()
  })

  it('falls back to download if navigator.share throws a non-abort error', async () => {
    vi.mocked(isMobileOrTablet).mockReturnValue(true)
    const share = vi.fn(async () => {
      throw new Error('Share failed')
    })
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true })
    Object.defineProperty(navigator, 'share', { configurable: true, value: share })

    const createObjectURL = vi.fn(() => 'blob:mock-url')
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL: vi.fn() })
    const origCreateElement = document.createElement.bind(document)
    const clickSpy = vi.fn()
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = origCreateElement(tagName)
      if (tagName === 'a') el.click = clickSpy
      return el
    })

    await deliverPdf(new Uint8Array([1, 2, 3]), 'Sunday Set.pdf')

    expect(createObjectURL).toHaveBeenCalledTimes(1)
    expect(clickSpy).toHaveBeenCalledTimes(1)
  })
})
