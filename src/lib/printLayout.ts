import type { Line, Section } from '../types/song'
import { chordLineText } from './chords'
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
  if (line.kind === 'chords-only') {
    const text = chordLineText(line)
    const rows = Math.max(1, Math.ceil(text.length / Math.max(1, widthCh)))
    return rows * fontSizePx * 1.5 + 4
  }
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

/** The shortest possible height of two columns holding these sections. */
function tallestColumnHeight(heights: number[], gapPx: number = PRINT_SECTION_GAP_PX): number {
  if (heights.length === 0) return 0
  if (heights.length === 1) return heights[0]

  let best = Number.POSITIVE_INFINITY
  for (let split = 1; split < heights.length; split += 1) {
    const left = sumWithGaps(heights.slice(0, split), gapPx)
    const right = sumWithGaps(heights.slice(split), gapPx)
    best = Math.min(best, Math.max(left, right))
  }
  return best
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

/**
 * Two columns are the default. A song with little music in it leaves a white
 * band under both columns; one column then uses the same width to run further
 * down the page.
 */
export const PRINT_TWO_COLUMN_MIN_FILL = 0.7

export interface PrintLayoutChoice {
  fontSizePx: number
  columns: 1 | 2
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

interface FitCandidate {
  fontSizePx: number
  /** Height of the whole block, including the title. */
  heightPx: number
}

/**
 * Two columns by default. One column is used for a single-section song, or when
 * two columns would leave more than a third of the page empty and one column
 * fills it better.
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
    return { fontSizePx: maxFontSizePx, columns: 2 }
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

  const oneColumn = bestOneColumn()

  // One section in two columns leaves the second column empty.
  if (sections.length < 2) {
    if (oneColumn) return { fontSizePx: oneColumn.fontSizePx, columns: 1 }
    return { fontSizePx: minFontSizePx, columns: 2 }
  }

  const bestTwoColumn = (): FitCandidate | null => {
    for (let fontSizePx = maxFontSizePx; fontSizePx >= minFontSizePx; fontSizePx -= 1) {
      const widthCh = printColumnWidthCh(fontSizePx, 2, charWidthAt16Px)
      const heights = sectionHeights(sections, fontSizePx, widthCh)
      const heightPx = tallestColumnHeight(heights, sectionGapPx) + titleHeightPx
      if (heightPx <= contentHeightPx) return { fontSizePx, heightPx }
    }
    return null
  }

  const twoColumns = bestTwoColumn()

  if (
    twoColumns &&
    oneColumn &&
    twoColumns.heightPx < contentHeightPx * PRINT_TWO_COLUMN_MIN_FILL &&
    oneColumn.heightPx > twoColumns.heightPx
  ) {
    return { fontSizePx: oneColumn.fontSizePx, columns: 1 }
  }

  if (twoColumns) {
    return { fontSizePx: twoColumns.fontSizePx, columns: 2 }
  }

  return { fontSizePx: minFontSizePx, columns: 2 }
}

/**
 * Packs sections onto pages two columns at a time, keeping reading order. A
 * page takes the longest run of whole sections whose two columns still fit.
 */
export function paginateTwoColumns(
  heights: number[],
  pageHeightPx: number = PRINT_CONTENT_HEIGHT_PX,
  sectionGapPx: number = PRINT_SECTION_GAP_PX,
  firstPageHeightPx: number = pageHeightPx,
): number[][] {
  const pages: number[][] = []
  let start = 0

  while (start < heights.length) {
    const budget = pages.length === 0 ? firstPageHeightPx : pageHeightPx
    let bestEnd = start + 1
    let end = start + 1
    while (end <= heights.length) {
      if (tallestColumnHeight(heights.slice(start, end), sectionGapPx) <= budget) {
        bestEnd = end
        end += 1
      } else {
        break
      }
    }

    pages.push(Array.from({ length: bestEnd - start }, (_, index) => start + index))
    start = bestEnd
  }

  return pages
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
 * A section taller than a column is split at a line boundary so it can
 * continue on the next page instead of being clipped.
 */
export function splitOversizedSections(
  sections: Section[],
  fontSizePx: number,
  pageHeightPx: number = PRINT_CONTENT_HEIGHT_PX,
  widthCh: number = printColumnWidthCh(fontSizePx, 2),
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
 * Chooses the type size, then splits the song into two-column pages. A song
 * that fits returns one page; a long song returns one page per run of sections.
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
    return [{ fontSizePx: maxFontSizePx, columns: 2, columnsData: [[], []] }]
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
  const widthCh = printColumnWidthCh(choice.fontSizePx, choice.columns, charWidthAt16Px)
  const firstPageHeightPx = Math.max(1, contentHeightPx - titleHeightPx)
  const fitted = splitOversizedSections(sections, choice.fontSizePx, firstPageHeightPx, widthCh)

  if (choice.columns === 1) {
    return [{ fontSizePx: choice.fontSizePx, columns: 1, columnsData: [fitted] }]
  }

  const heights = sectionHeights(fitted, choice.fontSizePx, widthCh)
  const pages = paginateTwoColumns(heights, contentHeightPx, sectionGapPx, firstPageHeightPx)

  return pages.map((indices) => ({
    fontSizePx: choice.fontSizePx,
    columns: 2,
    columnsData: splitColumnsByHeight(
      indices.map((index) => fitted[index]),
      indices.map((index) => heights[index]),
      sectionGapPx,
    ),
  }))
}
