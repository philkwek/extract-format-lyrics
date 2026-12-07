import { describe, expect, it } from 'vitest'
import {
  buildSongPages,
  estimatePrintSectionHeight,
  maxLyricWrapRows,
  paginateSections,
  printColumnWidthCh,
  selectPrintLayout,
  splitColumnsByHeight,
  splitOversizedSections,
} from '../../src/lib/printLayout'
import type { Section } from '../../src/types/song'

const songSections = (count: number, linesEach: number): Section[] =>
  Array.from({ length: count }, (_, index) => ({
    type: 'Verse',
    label: `Verse ${index + 1}`,
    lines: Array.from({ length: linesEach }, (_, line) => ({
      kind: 'lyric' as const,
      text: `line ${line}`,
      chords: [],
    })),
  }))

/** "word word ..." long enough to wrap differently at each column width. */
const wrappedSections = (count: number, linesEach: number): Section[] =>
  Array.from({ length: count }, (_, index) => ({
    type: 'Verse',
    label: `Verse ${index + 1}`,
    lines: Array.from({ length: linesEach }, () => ({
      kind: 'lyric' as const,
      text: 'word '.repeat(14).trim(),
      chords: [],
    })),
  }))

describe('selectPrintLayout', () => {
  it('uses the largest size in one column for a short song', () => {
    const choice = selectPrintLayout({ sections: songSections(1, 5) })

    expect(choice).toEqual({ fontSizePx: 18, columns: 1, fitsOnePage: true })
  })

  it('keeps two columns even when they leave the page half empty', () => {
    const choice = selectPrintLayout({ sections: songSections(2, 10) })

    expect(choice.columns).toBe(2)
    expect(choice.fontSizePx).toBe(18)
    expect(choice.fitsOnePage).toBe(true)
  })

  it('defaults to two columns when they fill the page', () => {
    const choice = selectPrintLayout({ sections: songSections(3, 8) })

    expect(choice.columns).toBe(2)
    expect(choice.fontSizePx).toBe(18)
    expect(choice.fitsOnePage).toBe(true)
  })

  it('uses two columns when one column cannot fit at the smallest size', () => {
    const choice = selectPrintLayout({ sections: songSections(4, 10) })

    expect(choice.columns).toBe(2)
    expect(choice.fontSizePx).toBe(16)
    expect(choice.fitsOnePage).toBe(true)
  })

  it('falls back to one column and spills when even two columns cannot fit', () => {
    const choice = selectPrintLayout({ sections: songSections(12, 10) })

    expect(choice).toEqual({ fontSizePx: 12, columns: 1, fitsOnePage: false })
  })

  it('counts the title block against the page', () => {
    const withoutTitle = selectPrintLayout({ sections: songSections(1, 10) })
    const withTitle = selectPrintLayout({ sections: songSections(1, 10), titleHeightPx: 500 })

    expect(withoutTitle.fontSizePx).toBe(18)
    expect(withTitle.fontSizePx).toBe(16)
  })

  it('accounts for wrapped lyric lines', () => {
    const long: Section[] = [
      {
        type: 'Verse',
        label: 'Verse 1',
        lines: [{ kind: 'lyric', text: 'word '.repeat(50).trim(), chords: [] }],
      },
    ]
    const short = songSections(1, 1)

    const narrow = estimatePrintSectionHeight(long[0], 16, 30)
    const wide = estimatePrintSectionHeight(long[0], 16, 70)

    expect(narrow).toBeGreaterThan(wide)
    expect(wide).toBeGreaterThan(estimatePrintSectionHeight(short[0], 16, 70))
  })

  it('keeps a two-column line to one extra row', () => {
    const sections = wrappedSections(5, 3)
    const choice = selectPrintLayout({ sections })

    expect(choice.columns).toBe(2)
    expect(choice.fontSizePx).toBe(15)
    expect(maxLyricWrapRows(sections, printColumnWidthCh(16, 2))).toBeGreaterThan(2)
    expect(
      maxLyricWrapRows(sections, printColumnWidthCh(choice.fontSizePx, 2)),
    ).toBeLessThanOrEqual(2)
  })

  it('shrinks the type rather than dropping to one column for a third row', () => {
    const sections = wrappedSections(4, 3)
    const choice = selectPrintLayout({ sections })

    expect(choice.columns).toBe(2)
    expect(choice.fontSizePx).toBe(15)
    expect(
      maxLyricWrapRows(sections, printColumnWidthCh(choice.fontSizePx, 2)),
    ).toBeLessThanOrEqual(2)
  })

  it('handles a song with no sections', () => {
    expect(selectPrintLayout({ sections: [] })).toEqual({
      fontSizePx: 18,
      columns: 1,
      fitsOnePage: true,
    })
  })
})

describe('printColumnWidthCh', () => {
  it('gives two columns roughly half the cells of one', () => {
    expect(printColumnWidthCh(16, 1)).toBe(73)
    expect(printColumnWidthCh(16, 2)).toBe(34)
  })

  it('fits fewer characters as the font grows', () => {
    expect(printColumnWidthCh(18, 1)).toBeLessThan(printColumnWidthCh(12, 1))
  })
})

describe('maxLyricWrapRows', () => {
  it('counts the rows a long line needs at each column width', () => {
    const sections = wrappedSections(1, 1)

    expect(maxLyricWrapRows(sections, 30)).toBeGreaterThan(2)
    expect(maxLyricWrapRows(sections, 46)).toBe(2)
  })

  it('ignores tab, chord-only and blank lines', () => {
    const sections: Section[] = [
      {
        type: 'Instrumental',
        label: 'Intro',
        lines: [
          { kind: 'tab', raw: '|'.repeat(200) },
          { kind: 'chords-only', chords: ['G', 'D'] },
          { kind: 'lyric', text: '', chords: [] },
        ],
      },
    ]

    expect(maxLyricWrapRows(sections, 10)).toBe(0)
  })
})

describe('paginateSections', () => {
  it('keeps sections whole and in order', () => {
    expect(paginateSections([400, 400, 400], 958, 24)).toEqual({
      pages: [[0, 1], [2]],
      overflowing: [],
    })
  })

  it('puts everything on one page when it fits', () => {
    expect(paginateSections([100, 100], 958, 24)).toEqual({
      pages: [[0, 1]],
      overflowing: [],
    })
  })

  it('gives an oversized section its own page and reports it', () => {
    expect(paginateSections([1200, 100], 958, 24)).toEqual({
      pages: [[0], [1]],
      overflowing: [0],
    })
  })

  it('returns no pages for an empty song', () => {
    expect(paginateSections([], 958, 24)).toEqual({ pages: [], overflowing: [] })
  })
})

describe('splitColumnsByHeight', () => {
  it('keeps every section and preserves order', () => {
    const sections = songSections(5, 2)
    const heights = [100, 100, 100, 100, 100]
    const columns = splitColumnsByHeight(sections, heights)

    expect(columns).toHaveLength(2)
    expect(columns.flat()).toEqual(sections)
  })

  it('balances the two columns as closely as whole sections allow', () => {
    const sections = songSections(4, 2)
    const columns = splitColumnsByHeight(sections, [300, 200, 200, 300])

    expect(columns.map((column) => column.length)).toEqual([2, 2])
  })
})

describe('splitOversizedSections', () => {
  it('leaves a section that fits untouched', () => {
    const sections = songSections(2, 4)

    expect(splitOversizedSections(sections, 12)).toEqual(sections)
  })

  it('splits a section at a line boundary and marks the continuation', () => {
    const long = songSections(1, 200)
    const result = splitOversizedSections(long, 12)

    expect(result.length).toBeGreaterThan(1)
    expect(result[0].label).toBe('Verse 1')
    expect(result.slice(1).every((section) => section.label.endsWith('(continued)'))).toBe(true)
    expect(result.flatMap((section) => section.lines)).toEqual(long[0].lines)
  })
})

describe('buildSongPages', () => {
  it('returns one page for a song that fits', () => {
    const pages = buildSongPages({ sections: songSections(2, 4) })

    expect(pages).toHaveLength(1)
    expect(pages[0].columns).toBe(2)
    expect(pages[0].columnsData).toHaveLength(2)
    expect(pages[0].columnsData.flat()).toHaveLength(2)
  })

  it('returns two columns for a song that only fits side by side', () => {
    const pages = buildSongPages({ sections: songSections(4, 10) })

    expect(pages).toHaveLength(1)
    expect(pages[0].columns).toBe(2)
    expect(pages[0].columnsData.flat()).toHaveLength(4)
  })

  it('splits a long song into pages without losing a section', () => {
    const sections = songSections(12, 10)
    const pages = buildSongPages({ sections })

    expect(pages.length).toBeGreaterThan(1)
    expect(pages.every((page) => page.columns === 1)).toBe(true)
    expect(pages.flatMap((page) => page.columnsData.flat())).toEqual(sections)
  })

  it('never clips a single oversized section', () => {
    const pages = buildSongPages({ sections: songSections(1, 200) })
    const rendered = pages.flatMap((page) => page.columnsData.flat())

    expect(pages.length).toBeGreaterThan(1)
    expect(rendered.flatMap((section) => section.lines)).toHaveLength(200)
  })
})
