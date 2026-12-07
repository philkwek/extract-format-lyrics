import type { Line, Section } from '../types/song'
import { wrapLyricLine } from './lyricWrap'

/**
 * A4 at 96dpi, with compact 10mm margins. After the running header and footer,
 * a page holds roughly this much music.
 * Keep these in sync with `.print-page` in `src/index.css`.
 */
export const PRINT_PAGE_WIDTH_PX = 794
export const PRINT_PAGE_HEIGHT_PX = 1123
export const PRINT_CONTENT_WIDTH_PX = 718
export const PRINT_COLUMN_GAP_PX = 32
export const PRINT_CONTENT_HEIGHT_PX = 973

/** Smallest readable size on paper (9pt). */
export const PRINT_MIN_FONT_SIZE_PX = 12
/** Largest useful size for a short song (13.5pt). */
export const PRINT_MAX_FONT_SIZE_PX = 18
export const PRINT_SECTION_GAP_PX = 24

/** Measured advance width of the mono font at 16px, per character. */
const DEFAULT_CHAR_WIDTH_AT_16PX = 9.6

/** Character cells available in one printed column. */
export function printColumnWidthCh(
  fontSizePx: number,
  columns: 1 | 2,
  charWidthAt16Px: number = DEFAULT_CHAR_WIDTH_AT_16PX,
): number {
  const columnWidthPx =
    columns === 1
      ? PRINT_CONTENT_WIDTH_PX
      : (PRINT_CONTENT_WIDTH_PX - PRINT_COLUMN_GAP_PX) / columns
  const charWidthPx = (charWidthAt16Px * fontSizePx) / 16
  return Math.max(1, Math.floor(columnWidthPx / charWidthPx) - 1)
}

/**
 * Height of one section on paper. Lyric lines take one row per wrapped line,
 * exactly as `PrintSection` draws them, so pagination matches the page.
 */
export function estimatePrintSectionHeight(
  section: Section,
  fontSizePx: number,
  widthCh: number,
): number {
  let height = fontSizePx * 1.3 + 13 // label, rule and margins

  section.lines.forEach((line, index) => {
    height += estimatePrintLineHeight(line, fontSizePx, widthCh)
    if (index < section.lines.length - 1) height += 2
  })

  return height
}

function estimatePrintLineHeight(line: Line, fontSizePx: number, widthCh: number): number {
  if (line.kind === 'tab') return 12 * 1.5 + 2
  if (line.kind === 'chords-only') return fontSizePx * 1.5 + 4
  if (!line.text.trim() && line.chords.length === 0) return 12

  const rows = wrapLyricLine(line, widthCh).length
  return rows * fontSizePx * 2.625 + (rows - 1) * 2
}

function sectionHeights(sections: Section[], fontSizePx: number, widthCh: number): number[] {
  return sections.map((section) => estimatePrintSectionHeight(section, fontSizePx, widthCh))
}

function sumWithGaps(heights: number[], gapPx: number): number {
  if (heights.length === 0) return 0
  return heights.reduce((total, height) => total + height, 0) + (heights.length - 1) * gapPx
}

/**
 * Splits ordered sections into two contiguous columns, choosing the split that
 * makes the taller column as short as possible. Reading order is preserved.
 */
export function splitColumnsByHeight(
  sections: Section[],
  heights: number[],
  gapPx: number = PRINT_SECTION_GAP_PX,
): Section[][] {
  if (sections.length <= 1) return [sections, []]

  let bestIndex = 1
  let bestHeight = Number.POSITIVE_INFINITY
  for (let index = 1; index < sections.length; index += 1) {
    const left = sumWithGaps(heights.slice(0, index), gapPx)
    const right = sumWithGaps(heights.slice(index), gapPx)
    const tallest = Math.max(left, right)
    if (tallest < bestHeight) {
      bestHeight = tallest
      bestIndex = index
    }
  }

  return [sections.slice(0, bestIndex), sections.slice(bestIndex)]
}

export interface PrintLayoutChoice {
  fontSizePx: number
  columns: 1 | 2
  /** False when the song needs more than one page even at the smallest size. */
  fitsOnePage: boolean
}

interface SelectPrintLayoutOptions {
  sections: Section[]
  charWidthAt16Px?: number
  contentHeightPx?: number
  minFontSizePx?: number
  maxFontSizePx?: number
  sectionGapPx?: number
  /** Height of the song title block, which sits above the columns. */
  titleHeightPx?: number
}

/**
 * Two columns are the default, but only while they fill most of the page. A
 * short song split in two leaves a white band under both columns; one column
 * uses the same width to run further down the paper.
 */
export const PRINT_TWO_COLUMN_MIN_FILL = 0.7

/**
 * In two columns a lyric line may spill onto one extra row, never two. A line
 * that needs a third row is too cramped for paper, so the layout shrinks the
 * type until it fits in two rows, or uses one column instead.
 */
export const PRINT_MAX_TWO_COLUMN_WRAP_ROWS = 2

/** The most rows any lyric line needs in a column of this width. */
export function maxLyricWrapRows(sections: Section[], widthCh: number): number {
  let widest = 0
  for (const section of sections) {
    for (const line of section.lines) {
      if (line.kind !== 'lyric') continue
      if (!line.text.trim() && line.chords.length === 0) continue
      widest = Math.max(widest, wrapLyricLine(line, widthCh).length)
    }
  }
  return widest
}

interface FitCandidate {
  fontSizePx: number
  /** Height of the whole block, including the title. */
  heightPx: number
}

/**
 * Picks two columns by default. One column is used when two columns leave more
 * than a third of the page empty and one column would use that space better.
 */
export function selectPrintLayout({
  sections,
  charWidthAt16Px = DEFAULT_CHAR_WIDTH_AT_16PX,
  contentHeightPx = PRINT_CONTENT_HEIGHT_PX,
  minFontSizePx = PRINT_MIN_FONT_SIZE_PX,
  maxFontSizePx = PRINT_MAX_FONT_SIZE_PX,
  sectionGapPx = PRINT_SECTION_GAP_PX,
  titleHeightPx = 0,
}: SelectPrintLayoutOptions): PrintLayoutChoice {
  if (sections.length === 0) {
    return { fontSizePx: maxFontSizePx, columns: 1, fitsOnePage: true }
  }

  const bestOneColumn = (): FitCandidate | null => {
    for (let fontSizePx = maxFontSizePx; fontSizePx >= minFontSizePx; fontSizePx -= 1) {
      const widthCh = printColumnWidthCh(fontSizePx, 1, charWidthAt16Px)
      const heightPx =
        sumWithGaps(sectionHeights(sections, fontSizePx, widthCh), sectionGapPx) + titleHeightPx
      if (heightPx <= contentHeightPx) return { fontSizePx, heightPx }
    }
    return null
  }

  const bestTwoColumn = (maxWrapRows: number): FitCandidate | null => {
    // A single section cannot fill two columns; the second would be empty.
    if (sections.length < 2) return null

    for (let fontSizePx = maxFontSizePx; fontSizePx >= minFontSizePx; fontSizePx -= 1) {
      const widthCh = printColumnWidthCh(fontSizePx, 2, charWidthAt16Px)
      if (
        maxWrapRows < Number.POSITIVE_INFINITY &&
        maxLyricWrapRows(sections, widthCh) > maxWrapRows
      ) {
        continue
      }
      const heights = sectionHeights(sections, fontSizePx, widthCh)
      const [left] = splitColumnsByHeight(sections, heights, sectionGapPx)
      const tallest = Math.max(
        sumWithGaps(heights.slice(0, left.length), sectionGapPx),
        sumWithGaps(heights.slice(left.length), sectionGapPx),
      )
      const heightPx = tallest + titleHeightPx
      if (heightPx <= contentHeightPx) return { fontSizePx, heightPx }
    }
    return null
  }

  const twoColumns = bestTwoColumn(PRINT_MAX_TWO_COLUMN_WRAP_ROWS)
  const oneColumn = bestOneColumn()

  if (twoColumns && twoColumns.heightPx >= contentHeightPx * PRINT_TWO_COLUMN_MIN_FILL) {
    return { fontSizePx: twoColumns.fontSizePx, columns: 2, fitsOnePage: true }
  }
  if (twoColumns && (!oneColumn || oneColumn.heightPx <= twoColumns.heightPx)) {
    return { fontSizePx: twoColumns.fontSizePx, columns: 2, fitsOnePage: true }
  }
  if (oneColumn) {
    return { fontSizePx: oneColumn.fontSizePx, columns: 1, fitsOnePage: true }
  }
  if (twoColumns) {
    return { fontSizePx: twoColumns.fontSizePx, columns: 2, fitsOnePage: true }
  }

  // Neither fits under the wrap limit. A short, wide song is worse on six
  // pages than a two-column page with one line too many.
  const relaxed = bestTwoColumn(Number.POSITIVE_INFINITY)
  if (relaxed) {
    return { fontSizePx: relaxed.fontSizePx, columns: 2, fitsOnePage: true }
  }

  return { fontSizePx: minFontSizePx, columns: 1, fitsOnePage: false }
}

export interface PrintPagination {
  /** Section indices for each page, in reading order. */
  pages: number[][]
  /** Sections taller than a page on their own; only these may need to split. */
  overflowing: number[]
}

/**
 * Packs measured section heights onto pages without ever splitting a section.
 * A section taller than the page gets a page to itself and is reported as
 * overflowing.
 */
export function paginateSections(
  heights: number[],
  pageHeightPx: number = PRINT_CONTENT_HEIGHT_PX,
  sectionGapPx: number = PRINT_SECTION_GAP_PX,
): PrintPagination {
  const pages: number[][] = []
  const overflowing: number[] = []
  let current: number[] = []
  let used = 0

  heights.forEach((height, index) => {
    const extra = current.length === 0 ? height : height + sectionGapPx
    if (current.length > 0 && used + extra > pageHeightPx) {
      pages.push(current)
      current = [index]
      used = height
    } else {
      current.push(index)
      used += extra
    }
    if (height > pageHeightPx) overflowing.push(index)
  })

  if (current.length > 0) pages.push(current)

  return { pages, overflowing }
}

function splitSection(
  section: Section,
  fontSizePx: number,
  pageHeightPx: number,
  widthCh: number,
): Section[] {
  if (estimatePrintSectionHeight(section, fontSizePx, widthCh) <= pageHeightPx) return [section]

  const chunks: Section[] = []
  let start = 0
  while (start < section.lines.length) {
    let count = 1
    while (
      start + count < section.lines.length &&
      estimatePrintSectionHeight(
        { ...section, lines: section.lines.slice(start, start + count + 1) },
        fontSizePx,
        widthCh,
      ) <= pageHeightPx
    ) {
      count += 1
    }
    chunks.push({
      ...section,
      label: chunks.length === 0 ? section.label : `${section.label} (continued)`,
      lines: section.lines.slice(start, start + count),
    })
    start += count
  }

  return chunks
}

/**
 * A section taller than a page (a very long chorus, say) is split at a line
 * boundary so it can continue on the next page instead of being clipped.
 */
export function splitOversizedSections(
  sections: Section[],
  fontSizePx: number,
  pageHeightPx: number = PRINT_CONTENT_HEIGHT_PX,
  widthCh: number = printColumnWidthCh(fontSizePx, 1),
): Section[] {
  return sections.flatMap((section) => splitSection(section, fontSizePx, pageHeightPx, widthCh))
}

export interface PrintSongPage {
  fontSizePx: number
  columns: 1 | 2
  /** One array per column, already in reading order. */
  columnsData: Section[][]
}

interface BuildSongPagesOptions extends SelectPrintLayoutOptions {
  sections: Section[]
}

/**
 * Chooses the type size and column count, then splits the song into pages.
 * A song that fits returns exactly one page; a long song returns one page per
 * group of whole sections.
 */
export function buildSongPages({
  sections,
  charWidthAt16Px = DEFAULT_CHAR_WIDTH_AT_16PX,
  contentHeightPx = PRINT_CONTENT_HEIGHT_PX,
  minFontSizePx = PRINT_MIN_FONT_SIZE_PX,
  maxFontSizePx = PRINT_MAX_FONT_SIZE_PX,
  sectionGapPx = PRINT_SECTION_GAP_PX,
  titleHeightPx = 0,
}: BuildSongPagesOptions): PrintSongPage[] {
  if (sections.length === 0) {
    return [{ fontSizePx: maxFontSizePx, columns: 1, columnsData: [[]] }]
  }

  const choice = selectPrintLayout({
    sections,
    charWidthAt16Px,
    contentHeightPx,
    minFontSizePx,
    maxFontSizePx,
    sectionGapPx,
    titleHeightPx,
  })
  const fittedWidthCh = printColumnWidthCh(choice.fontSizePx, 1, charWidthAt16Px)
  const fitted = splitOversizedSections(sections, choice.fontSizePx, contentHeightPx, fittedWidthCh)

  if (choice.fitsOnePage) {
    if (choice.columns === 1) {
      return [{ fontSizePx: choice.fontSizePx, columns: 1, columnsData: [fitted] }]
    }
    const widthCh = printColumnWidthCh(choice.fontSizePx, 2, charWidthAt16Px)
    const heights = sectionHeights(fitted, choice.fontSizePx, widthCh)
    return [
      {
        fontSizePx: choice.fontSizePx,
        columns: 2,
        columnsData: splitColumnsByHeight(fitted, heights, sectionGapPx),
      },
    ]
  }

  const heights = sectionHeights(fitted, choice.fontSizePx, fittedWidthCh)
  const { pages } = paginateSections(heights, contentHeightPx, sectionGapPx)

  return pages.map((indices) => ({
    fontSizePx: choice.fontSizePx,
    columns: 1,
    columnsData: [indices.map((index) => fitted[index])],
  }))
}
