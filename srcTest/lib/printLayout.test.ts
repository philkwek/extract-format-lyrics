import { describe, expect, it } from 'vitest'
import {
  buildSongPages,
  estimatePrintSectionHeight,
  paginateTwoColumns,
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

describe('selectPrintLayout', () => {
  it('uses one column for a single section', () => {
    expect(selectPrintLayout({ sections: songSections(1, 5) })).toEqual({
      fontSizePx: 18,
      columns: 1,
    })
  })

  it('uses one column when two columns leave the page half empty', () => {
    const choice = selectPrintLayout({ sections: songSections(2, 10) })

    expect(choice).toEqual({ fontSizePx: 16, columns: 1 })
  })

  it('uses the largest size that keeps the song on one page', () => {
    const choice = selectPrintLayout({ sections: songSections(4, 10) })

    expect(choice).toEqual({ fontSizePx: 16, columns: 2 })
  })

  it('falls back to the smallest size when a song spills past one page', () => {
    const choice = selectPrintLayout({ sections: songSections(12, 10) })

    expect(choice).toEqual({ fontSizePx: 12, columns: 2 })
  })

  it('counts the title block against the page', () => {
    const choice = selectPrintLayout({ sections: songSections(1, 10), titleHeightPx: 500 })

    expect(choice.fontSizePx).toBe(16)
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

  it('accounts for wrapped chords-only lines', () => {
    const chordsOnly: Section = {
      type: 'Intro',
      label: 'Intro',
      lines: [{ kind: 'chords-only', chords: ['G', 'D/F#', 'Em7', 'Cadd9', 'G/B', 'Am7', 'D'] }],
    }

    const narrow = estimatePrintSectionHeight(chordsOnly, 16, 20)
    const wide = estimatePrintSectionHeight(chordsOnly, 16, 60)

    expect(narrow).toBeGreaterThan(wide)
  })

  it('handles a song with no sections', () => {
    expect(selectPrintLayout({ sections: [] })).toEqual({
      fontSizePx: 18,
      columns: 2,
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

describe('paginateTwoColumns', () => {
  it('packs as many whole sections as two columns hold', () => {
    expect(paginateTwoColumns([600, 600, 600, 600], 973, 24)).toEqual([
      [0, 1],
      [2, 3],
    ])
  })

  it('keeps a short song on one page', () => {
    expect(paginateTwoColumns([400, 400, 400], 973, 24)).toEqual([[0, 1, 2]])
  })

  it('gives an oversized section its own page', () => {
    expect(paginateTwoColumns([1200, 100], 973, 24)).toEqual([[0], [1]])
  })

  it('returns no pages for an empty song', () => {
    expect(paginateTwoColumns([], 973, 24)).toEqual([])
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
  it('returns one two-column page for a song that fills the page', () => {
    const pages = buildSongPages({ sections: songSections(4, 10) })

    expect(pages).toHaveLength(1)
    expect(pages[0].columns).toBe(2)
    expect(pages[0].columnsData).toHaveLength(2)
    expect(pages[0].columnsData.flat()).toHaveLength(4)
  })

  it('returns one column for a song with little music in it', () => {
    const pages = buildSongPages({ sections: songSections(2, 4) })

    expect(pages).toHaveLength(1)
    expect(pages[0].columns).toBe(1)
    expect(pages[0].columnsData).toEqual([songSections(2, 4)])
  })

  it('uses one column for a single section', () => {
    const pages = buildSongPages({ sections: songSections(1, 4) })

    expect(pages).toHaveLength(1)
    expect(pages[0].columns).toBe(1)
    expect(pages[0].columnsData).toEqual([songSections(1, 4)])
  })

  it('splits a long song into two-column pages without losing a section', () => {
    const sections = songSections(12, 10)
    const pages = buildSongPages({ sections })

    expect(pages.length).toBeGreaterThan(1)
    expect(pages.every((page) => page.columns === 2)).toBe(true)
    expect(pages.flatMap((page) => page.columnsData.flat())).toEqual(sections)
  })

  it('never clips a single oversized section', () => {
    const pages = buildSongPages({ sections: songSections(1, 200) })
    const rendered = pages.flatMap((page) => page.columnsData.flat())

    expect(pages.length).toBeGreaterThan(1)
    expect(rendered.flatMap((section) => section.lines)).toHaveLength(200)
  })

  it('reserves titleHeightPx on page 1 of a multi-page song while page 2 uses full height', () => {
    const sections = songSections(6, 15)
    const contentHeightPx = 973
    const titleHeightPx = 200
    const pages = buildSongPages({ sections, contentHeightPx, titleHeightPx })

    expect(pages.length).toBeGreaterThan(1)

    const columnHeight = (col: Section[], fontSizePx: number, widthCh: number) =>
      col.reduce((sum, sec) => sum + estimatePrintSectionHeight(sec, fontSizePx, widthCh), 0) +
      Math.max(0, col.length - 1) * 24

    const p0 = pages[0]
    const w0 = printColumnWidthCh(p0.fontSizePx, p0.columns)
    const p0Tallest = Math.max(...p0.columnsData.map((c) => columnHeight(c, p0.fontSizePx, w0)))
    expect(p0Tallest + titleHeightPx).toBeLessThanOrEqual(contentHeightPx)

    const p1 = pages[1]
    const w1 = printColumnWidthCh(p1.fontSizePx, p1.columns)
    const p1Tallest = Math.max(...p1.columnsData.map((c) => columnHeight(c, p1.fontSizePx, w1)))
    expect(p1Tallest).toBeLessThanOrEqual(contentHeightPx)
  })
})
