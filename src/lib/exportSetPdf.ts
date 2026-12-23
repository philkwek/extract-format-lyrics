import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage, type RGB } from 'pdf-lib'
import { chordLineGaps, chordLineText } from './chords'
import { isMobileOrTablet } from './device'
import { wrapLyricLine } from './lyricWrap'
import {
  PRINT_COLUMN_GAP_PX,
  PRINT_CONTENT_WIDTH_PX,
  PRINT_PAGE_WIDTH_PX,
  PRINT_SECTION_GAP_PX,
  printColumnWidthCh,
  type PrintSongPage,
} from './printLayout'
import type { Line, Section } from '../types/song'

export interface PdfCoverEntry {
  title: string
  artist: string
  meta: string
  missing: boolean
}

export interface PdfSongPageInput {
  title: string
  artist: string
  meta: string[]
  page: PrintSongPage
  showTitle: boolean
  charWidthAt16Px: number
}

export interface PdfDocumentInput {
  setName: string
  createdAt: number
  coverEntries: PdfCoverEntry[]
  songPages: PdfSongPageInput[]
}

const A4_WIDTH_PT = 595.28
const A4_HEIGHT_PT = 841.89
const PX_TO_PT = A4_WIDTH_PT / PRINT_PAGE_WIDTH_PX
const MARGIN_PX = 37.8
const BODY_TOP_PX = 68
const FOOTER_RULE_TOP_PX = 1065
const FOOTER_TEXT_TOP_PX = 1083

const CJK_RE = /[\u2E80-\u9FFF\uF900-\uFAFF\uAC00-\uD7AF\u3000-\u303F\uFF00-\uFFEF]/
const KOREAN_RE = /[\uAC00-\uD7AF]+/g
// These must be TrueType: pdf-lib breaks the letters when it subsets the OTF versions.
const CJK_FONT_URL =
  'https://cdn.jsdelivr.net/npm/@expo-google-fonts/noto-sans-sc@0.4.4/400Regular/NotoSansSC_400Regular.ttf'
/** The font above has no Korean letters. */
const KOREAN_FONT_URL =
  'https://cdn.jsdelivr.net/npm/@expo-google-fonts/noto-sans-kr@0.4.4/400Regular/NotoSansKR_400Regular.ttf'

const BRAND_FONT_URLS = {
  displayBold: '/fonts/pdf/BricolageGrotesque-Bold.ttf',
  sansRegular: '/fonts/pdf/InstrumentSans-Regular.ttf',
  sansSemiBold: '/fonts/pdf/InstrumentSans-SemiBold.ttf',
  sansBold: '/fonts/pdf/InstrumentSans-Bold.ttf',
  monoRegular: '/fonts/pdf/JetBrainsMono-Regular.ttf',
  monoBold: '/fonts/pdf/JetBrainsMono-Bold.ttf',
} as const

type BrandFontKey = keyof typeof BRAND_FONT_URLS

const COLORS = {
  ink: rgb(0x17 / 255, 0x17 / 255, 0x17 / 255),
  body: rgb(0x26 / 255, 0x26 / 255, 0x26 / 255),
  muted: rgb(0x57 / 255, 0x53 / 255, 0x4e / 255),
  subtle: rgb(0x78 / 255, 0x71 / 255, 0x6c / 255),
  faint: rgb(0xa8 / 255, 0xa2 / 255, 0x9e / 255),
  chord: rgb(0x25 / 255, 0x52 / 255, 0x83 / 255),
  rule: rgb(0xe7 / 255, 0xe5 / 255, 0xe4 / 255),
  sectionRule: rgb(0xd6 / 255, 0xd3 / 255, 0xd1 / 255),
  noticeBg: rgb(0xfa / 255, 0xfa / 255, 0xf9 / 255),
}

const fontBytesCache = new Map<string, Uint8Array>()
let preloadPromise: Promise<void> | null = null

export function sanitizePdfFilename(setName: string): string {
  const cleaned = setName
    .replace(/[/\\:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return `${cleaned || 'set'}.pdf`
}

export function hasCjkText(text: string): boolean {
  return CJK_RE.test(text)
}

async function fetchFontBytes(url: string): Promise<Uint8Array | null> {
  const cached = fontBytesCache.get(url)
  if (cached) return cached
  if (typeof fetch !== 'function') return null
  try {
    const response = await fetch(url)
    if (!response.ok) return null
    const bytes = new Uint8Array(await response.arrayBuffer())
    if (bytes.byteLength === 0) return null
    fontBytesCache.set(url, bytes)
    return bytes
  } catch {
    return null
  }
}

/** Warms the brand PDF fonts so mobile tap-to-export stays inside the user-gesture window. */
export function preloadPdfFonts(): Promise<void> {
  if (!preloadPromise) {
    preloadPromise = Promise.all(
      Object.values(BRAND_FONT_URLS).map((url) => fetchFontBytes(url)),
    ).then(() => undefined)
  }
  return preloadPromise
}

interface FontBundle {
  displayBold: PDFFont
  sansRegular: PDFFont
  sansSemiBold: PDFFont
  sansBold: PDFFont
  monoRegular: PDFFont
  monoBold: PDFFont
  cjk: PDFFont[]
}

function cjkFontUrls(input: PdfDocumentInput): string[] {
  const text = JSON.stringify(input)
  return [
    ...(hasCjkText(text.replace(KOREAN_RE, '')) ? [CJK_FONT_URL] : []),
    ...(text.search(KOREAN_RE) >= 0 ? [KOREAN_FONT_URL] : []),
  ]
}

interface GlyphSubset {
  loca: { version?: number }
  _addGlyph?: (glyphId: number) => number
}

/**
 * fontkit halves glyph offsets when it writes a small subset, so a glyph with an odd byte length
 * makes the ones after it vanish. Version 1 of the offset table keeps them whole.
 */
export const wholeOffsetFontkit: typeof fontkit = {
  create(bytes, postscriptName) {
    const font = fontkit.create(bytes, postscriptName)
    const createSubset = font.createSubset.bind(font)
    font.createSubset = () => {
      const subset = createSubset()
      const glyphs = subset as unknown as GlyphSubset
      const addGlyph = glyphs._addGlyph?.bind(subset)
      if (addGlyph) {
        glyphs._addGlyph = (glyphId) => {
          glyphs.loca.version = 1
          return addGlyph(glyphId)
        }
      }
      return subset
    }
    return font
  },
}

async function loadFonts(pdfDoc: PDFDocument, cjkUrls: string[]): Promise<FontBundle> {
  pdfDoc.registerFontkit(wholeOffsetFontkit)

  const keys = Object.keys(BRAND_FONT_URLS) as BrandFontKey[]
  const loadedBytes = await Promise.all(keys.map((key) => fetchFontBytes(BRAND_FONT_URLS[key])))
  const cjkBytesPromise = Promise.all(cjkUrls.map(fetchFontBytes))

  const embedOrFallback = async (bytes: Uint8Array | null, fallback: StandardFonts) => {
    if (bytes) {
      try {
        return await pdfDoc.embedFont(bytes, {
          subset: true,
          features: { calt: false, liga: false },
        })
      } catch {
        // Fall back to standard PDF font if custom font bytes cannot be embedded.
      }
    }
    return pdfDoc.embedFont(fallback)
  }

  const [displayBold, sansRegular, sansSemiBold, sansBold, monoRegular, monoBold, cjkBytes] =
    await Promise.all([
      embedOrFallback(loadedBytes[0], StandardFonts.HelveticaBold),
      embedOrFallback(loadedBytes[1], StandardFonts.Helvetica),
      embedOrFallback(loadedBytes[2], StandardFonts.HelveticaBold),
      embedOrFallback(loadedBytes[3], StandardFonts.HelveticaBold),
      embedOrFallback(loadedBytes[4], StandardFonts.Courier),
      embedOrFallback(loadedBytes[5], StandardFonts.CourierBold),
      cjkBytesPromise,
    ])

  const cjk: PDFFont[] = []
  for (const bytes of cjkBytes) {
    if (!bytes) continue
    try {
      cjk.push(await pdfDoc.embedFont(bytes, { subset: true }))
    } catch {
      // Letters with no font print as "?".
    }
  }

  return { displayBold, sansRegular, sansSemiBold, sansBold, monoRegular, monoBold, cjk }
}

const encodableCache = new WeakMap<PDFFont, Map<string, boolean>>()

function canEncodeChar(font: PDFFont, ch: string): boolean {
  let cache = encodableCache.get(font)
  if (!cache) {
    cache = new Map()
    encodableCache.set(font, cache)
  }
  const hit = cache.get(ch)
  if (hit !== undefined) return hit
  // Embedded fonts encode a missing character as an empty box instead of throwing.
  const ok = font.getCharacterSet().includes(ch.codePointAt(0)!)
  cache.set(ch, ok)
  return ok
}

const SYMBOL_FALLBACKS: Record<string, string> = {
  '♯': '#',
  '♭': 'b',
  '–': '-',
  '—': '-',
  '…': '...',
  '‘': "'",
  '’': "'",
  '“': '"',
  '”': '"',
  '·': '.',
  '•': '*',
}

interface TextRun {
  text: string
  font: PDFFont
}

function segmentRuns(text: string, primaryFont: PDFFont, cjkFonts: PDFFont[]): TextRun[] {
  const runs: TextRun[] = []
  let currentFont: PDFFont | null = null
  let buffer = ''

  const pushChar = (ch: string, font: PDFFont) => {
    if (currentFont === font) {
      buffer += ch
    } else {
      if (buffer && currentFont) runs.push({ text: buffer, font: currentFont })
      currentFont = font
      buffer = ch
    }
  }

  for (const ch of text) {
    const cjkFont = cjkFonts.find((font) => canEncodeChar(font, ch))
    if (cjkFont && hasCjkText(ch)) {
      pushChar(ch, cjkFont)
      continue
    }
    if (canEncodeChar(primaryFont, ch)) {
      pushChar(ch, primaryFont)
      continue
    }
    const mapped = SYMBOL_FALLBACKS[ch]
    if (mapped) {
      let safeMapped = ''
      for (const m of mapped) {
        if (canEncodeChar(primaryFont, m)) safeMapped += m
      }
      if (safeMapped) {
        pushChar(safeMapped, primaryFont)
        continue
      }
    }
    if (cjkFont) {
      pushChar(ch, cjkFont)
      continue
    }
    // A missing lyric must stay visible; a missing symbol such as an emoji can go.
    pushChar(hasCjkText(ch) ? '?' : ' ', primaryFont)
  }

  if (buffer && currentFont) {
    runs.push({ text: buffer, font: currentFont })
  }

  return runs
}

function measureTextPx(
  text: string,
  font: PDFFont,
  fontSizePx: number,
  cjkFonts: PDFFont[],
): number {
  const sizePt = fontSizePx * PX_TO_PT
  let widthPt = 0
  for (const run of segmentRuns(text, font, cjkFonts)) {
    widthPt += run.font.widthOfTextAtSize(run.text, sizePt)
  }
  return widthPt / PX_TO_PT
}

function drawSafeText(
  page: PDFPage,
  text: string,
  options: {
    xPx: number
    topPx: number
    fontSizePx: number
    font: PDFFont
    cjkFonts: PDFFont[]
    color: RGB
  },
): void {
  const sizePt = options.fontSizePx * PX_TO_PT
  let xPt = options.xPx * PX_TO_PT
  const yPt = A4_HEIGHT_PT - options.topPx * PX_TO_PT

  for (const run of segmentRuns(text, options.font, options.cjkFonts)) {
    if (!run.text) continue
    page.drawText(run.text, {
      x: xPt,
      y: yPt,
      size: sizePt,
      font: run.font,
      color: options.color,
    })
    xPt += run.font.widthOfTextAtSize(run.text, sizePt)
  }
}

function drawLineRule(
  page: PDFPage,
  x1Px: number,
  x2Px: number,
  topPx: number,
  color: RGB,
  thicknessPx = 1,
): void {
  const yPt = A4_HEIGHT_PT - topPx * PX_TO_PT
  page.drawLine({
    start: { x: x1Px * PX_TO_PT, y: yPt },
    end: { x: x2Px * PX_TO_PT, y: yPt },
    thickness: Math.max(0.5, thicknessPx * PX_TO_PT),
    color,
  })
}

function wrapTextPx(
  text: string,
  maxWidthPx: number,
  font: PDFFont,
  fontSizePx: number,
  cjkFonts: PDFFont[],
): string[] {
  if (!text) return ['']
  const words = text.split(/\s+/)
  const lines: string[] = []
  let current = ''

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (measureTextPx(candidate, font, fontSizePx, cjkFonts) <= maxWidthPx) {
      current = candidate
    } else {
      if (current) lines.push(current)
      if (measureTextPx(word, font, fontSizePx, cjkFonts) <= maxWidthPx) {
        current = word
      } else {
        let chunk = ''
        for (const ch of word) {
          if (measureTextPx(chunk + ch, font, fontSizePx, cjkFonts) <= maxWidthPx) {
            chunk += ch
          } else {
            if (chunk) lines.push(chunk)
            chunk = ch
          }
        }
        current = chunk
      }
    }
  }
  if (current) lines.push(current)
  return lines.length > 0 ? lines : ['']
}

function truncateTextPx(
  text: string,
  maxWidthPx: number,
  font: PDFFont,
  fontSizePx: number,
  cjkFonts: PDFFont[],
): string {
  if (measureTextPx(text, font, fontSizePx, cjkFonts) <= maxWidthPx) return text
  let out = ''
  for (const ch of text) {
    if (measureTextPx(out + ch, font, fontSizePx, cjkFonts) > maxWidthPx) break
    out += ch
  }
  return out
}

function drawRunningChrome(
  page: PDFPage,
  fonts: FontBundle,
  options: {
    pageNumber: number
    pageCount: number
    headerLeft?: string
    headerRight?: string
    footerLeft?: string
  },
): void {
  const leftX = MARGIN_PX
  const rightEdgeX = PRINT_PAGE_WIDTH_PX - MARGIN_PX
  const headerBaselinePx = MARGIN_PX + 9
  const headerRulePx = MARGIN_PX + 20

  if (options.headerLeft) {
    drawSafeText(page, options.headerLeft, {
      xPx: leftX,
      topPx: headerBaselinePx,
      fontSizePx: 9,
      font: fonts.sansRegular,
      cjkFonts: fonts.cjk,
      color: COLORS.subtle,
    })
  }
  if (options.headerRight) {
    const w = measureTextPx(options.headerRight, fonts.sansRegular, 9, fonts.cjk)
    drawSafeText(page, options.headerRight, {
      xPx: rightEdgeX - w,
      topPx: headerBaselinePx,
      fontSizePx: 9,
      font: fonts.sansRegular,
      cjkFonts: fonts.cjk,
      color: COLORS.subtle,
    })
  }
  drawLineRule(page, leftX, rightEdgeX, headerRulePx, COLORS.rule, 1)

  drawLineRule(page, leftX, rightEdgeX, FOOTER_RULE_TOP_PX, COLORS.rule, 1)
  if (options.footerLeft) {
    drawSafeText(page, options.footerLeft, {
      xPx: leftX,
      topPx: FOOTER_TEXT_TOP_PX,
      fontSizePx: 9,
      font: fonts.sansRegular,
      cjkFonts: fonts.cjk,
      color: COLORS.subtle,
    })
  }
  const pageLabel = `Page ${options.pageNumber} of ${options.pageCount}`
  const labelW = measureTextPx(pageLabel, fonts.sansRegular, 9, fonts.cjk)
  drawSafeText(page, pageLabel, {
    xPx: rightEdgeX - labelW,
    topPx: FOOTER_TEXT_TOP_PX,
    fontSizePx: 9,
    font: fonts.sansRegular,
    cjkFonts: fonts.cjk,
    color: COLORS.subtle,
  })
}

function createdLabel(createdAt: number): string {
  return new Date(createdAt).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

function drawCoverPage(
  page: PDFPage,
  fonts: FontBundle,
  input: PdfDocumentInput,
  pageCount: number,
): void {
  drawRunningChrome(page, fonts, {
    pageNumber: 1,
    pageCount,
    footerLeft: 'Sets & Sheets · setsandsheets.com',
  })

  const leftX = MARGIN_PX
  let y = BODY_TOP_PX + 28

  const nameLines = wrapTextPx(
    input.setName,
    PRINT_CONTENT_WIDTH_PX,
    fonts.displayBold,
    34,
    fonts.cjk,
  )
  for (const line of nameLines) {
    drawSafeText(page, line, {
      xPx: leftX,
      topPx: y,
      fontSizePx: 34,
      font: fonts.displayBold,
      cjkFonts: fonts.cjk,
      color: COLORS.ink,
    })
    y += 34 * 1.1
  }

  y += 6
  drawSafeText(page, `Created ${createdLabel(input.createdAt)}`, {
    xPx: leftX,
    topPx: y,
    fontSizePx: 12,
    font: fonts.sansRegular,
    cjkFonts: fonts.cjk,
    color: COLORS.muted,
  })
  y += 28

  const entries = input.coverEntries
  const compact = entries.length > 14

  if (entries.length === 0) {
    drawSafeText(page, 'This set has no songs yet.', {
      xPx: leftX,
      topPx: y,
      fontSizePx: 13,
      font: fonts.sansRegular,
      cjkFonts: fonts.cjk,
      color: COLORS.muted,
    })
    return
  }

  if (!compact) {
    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i]
      drawLineRule(page, leftX, leftX + PRINT_CONTENT_WIDTH_PX, y, COLORS.rule, 1)
      const rowTop = y + 9
      const titleBaseline = rowTop + 12
      drawSafeText(page, String(i + 1), {
        xPx: leftX,
        topPx: titleBaseline,
        fontSizePx: 12,
        font: fonts.monoRegular,
        cjkFonts: fonts.cjk,
        color: COLORS.faint,
      })

      const metaW = entry.meta
        ? measureTextPx(entry.meta, fonts.monoRegular, 10, fonts.cjk)
        : 0
      const titleMaxW = PRINT_CONTENT_WIDTH_PX - 40 - (metaW > 0 ? metaW + 12 : 0)
      const titleText = truncateTextPx(
        entry.title,
        Math.max(40, titleMaxW),
        fonts.sansSemiBold,
        14,
        fonts.cjk,
      )
      drawSafeText(page, titleText, {
        xPx: leftX + 40,
        topPx: titleBaseline,
        fontSizePx: 14,
        font: fonts.sansSemiBold,
        cjkFonts: fonts.cjk,
        color: entry.missing ? COLORS.faint : COLORS.ink,
      })
      if (entry.missing) {
        const tw = measureTextPx(titleText, fonts.sansSemiBold, 14, fonts.cjk)
        drawLineRule(page, leftX + 40, leftX + 40 + tw, titleBaseline - 4, COLORS.faint, 1)
      }

      if (entry.meta) {
        drawSafeText(page, entry.meta, {
          xPx: leftX + PRINT_CONTENT_WIDTH_PX - metaW,
          topPx: titleBaseline,
          fontSizePx: 10,
          font: fonts.monoRegular,
          cjkFonts: fonts.cjk,
          color: COLORS.muted,
        })
      }

      if (entry.artist) {
        drawSafeText(
          page,
          truncateTextPx(entry.artist, Math.max(40, titleMaxW), fonts.sansRegular, 11, fonts.cjk),
          {
            xPx: leftX + 40,
            topPx: titleBaseline + 14,
            fontSizePx: 11,
            font: fonts.sansRegular,
            cjkFonts: fonts.cjk,
            color: COLORS.subtle,
          },
        )
        y = rowTop + 34
      } else {
        y = rowTop + 22
      }
    }
    drawLineRule(page, leftX, leftX + PRINT_CONTENT_WIDTH_PX, y, COLORS.rule, 1)
  } else {
    const colGap = 24
    const colW = (PRINT_CONTENT_WIDTH_PX - colGap) / 2
    const rowsPerCol = Math.ceil(entries.length / 2)
    let maxColY = y

    for (let col = 0; col < 2; col += 1) {
      let colY = y
      const start = col * rowsPerCol
      const end = Math.min(entries.length, start + rowsPerCol)
      const colX = leftX + col * (colW + colGap)

      for (let i = start; i < end; i += 1) {
        const entry = entries[i]
        const rowTop = colY + 5
        const titleBaseline = rowTop + 10
        drawSafeText(page, String(i + 1), {
          xPx: colX,
          topPx: titleBaseline,
          fontSizePx: 11,
          font: fonts.monoRegular,
          cjkFonts: fonts.cjk,
          color: COLORS.faint,
        })

        const metaW = entry.meta
          ? measureTextPx(entry.meta, fonts.monoRegular, 10, fonts.cjk)
          : 0
        const titleMaxW = colW - 32 - (metaW > 0 ? metaW + 8 : 0)
        const titleText = truncateTextPx(
          entry.title,
          Math.max(30, titleMaxW),
          fonts.sansSemiBold,
          12,
          fonts.cjk,
        )
        drawSafeText(page, titleText, {
          xPx: colX + 32,
          topPx: titleBaseline,
          fontSizePx: 12,
          font: fonts.sansSemiBold,
          cjkFonts: fonts.cjk,
          color: entry.missing ? COLORS.faint : COLORS.ink,
        })
        if (entry.missing) {
          const tw = measureTextPx(titleText, fonts.sansSemiBold, 12, fonts.cjk)
          drawLineRule(page, colX + 32, colX + 32 + tw, titleBaseline - 3.5, COLORS.faint, 1)
        }

        if (entry.meta) {
          drawSafeText(page, entry.meta, {
            xPx: colX + colW - metaW,
            topPx: titleBaseline,
            fontSizePx: 10,
            font: fonts.monoRegular,
            cjkFonts: fonts.cjk,
            color: COLORS.muted,
          })
        }

        if (entry.artist) {
          drawSafeText(
            page,
            truncateTextPx(entry.artist, Math.max(30, titleMaxW), fonts.sansRegular, 10, fonts.cjk),
            {
              xPx: colX + 32,
              topPx: titleBaseline + 12,
              fontSizePx: 10,
              font: fonts.sansRegular,
              cjkFonts: fonts.cjk,
              color: COLORS.subtle,
            },
          )
          colY = rowTop + 28
        } else {
          colY = rowTop + 17
        }
        drawLineRule(page, colX, colX + colW, colY, COLORS.rule, 1)
      }
      maxColY = Math.max(maxColY, colY)
    }
    y = maxColY
  }

  const missing = entries.filter((entry) => entry.missing)
  if (missing.length > 0 && y < FOOTER_RULE_TOP_PX - 60) {
    const boxTop = y + (compact ? 16 : 24)
    const boxH = Math.min(FOOTER_RULE_TOP_PX - boxTop - 12, 54 + missing.length * 14)
    if (boxH >= 50) {
      page.drawRectangle({
        x: leftX * PX_TO_PT,
        y: A4_HEIGHT_PT - (boxTop + boxH) * PX_TO_PT,
        width: PRINT_CONTENT_WIDTH_PX * PX_TO_PT,
        height: boxH * PX_TO_PT,
        color: COLORS.noticeBg,
        borderColor: COLORS.rule,
        borderWidth: 0.75,
      })

      let ny = boxTop + 18
      drawSafeText(page, 'Not in this PDF', {
        xPx: leftX + 14,
        topPx: ny,
        fontSizePx: 12,
        font: fonts.sansBold,
        cjkFonts: fonts.cjk,
        color: COLORS.ink,
      })
      ny += 14
      drawSafeText(
        page,
        'These songs are not saved on this device, so their pages are missing.',
        {
          xPx: leftX + 14,
          topPx: ny,
          fontSizePx: 11,
          font: fonts.sansRegular,
          cjkFonts: fonts.cjk,
          color: COLORS.muted,
        },
      )
      ny += 16
      for (const item of missing) {
        if (ny > boxTop + boxH - 8) break
        drawSafeText(page, `• ${item.title}`, {
          xPx: leftX + 18,
          topPx: ny,
          fontSizePx: 11,
          font: fonts.sansRegular,
          cjkFonts: fonts.cjk,
          color: COLORS.muted,
        })
        ny += 14
      }
    }
  }
}

function drawPrintLine(
  page: PDFPage,
  fonts: FontBundle,
  line: Line,
  xPx: number,
  topPx: number,
  fontSizePx: number,
  widthCh: number,
  columnWidthPx: number,
): number {
  if (line.kind === 'tab') {
    const fullSize = fontSizePx * 0.75
    const widthPx = measureTextPx(line.raw, fonts.monoRegular, fullSize, fonts.cjk)
    // Shrink a wide tab to its column: the end of the riff must not be cut off.
    const tabSize = fullSize * Math.min(1, columnWidthPx / Math.max(1, widthPx))
    drawSafeText(page, line.raw, {
      xPx,
      topPx: topPx + tabSize * 1.15,
      fontSizePx: tabSize,
      font: fonts.monoRegular,
      cjkFonts: fonts.cjk,
      color: COLORS.muted,
    })
    return fullSize * 1.5 + 2
  }

  if (line.kind === 'chords-only') {
    const raw = chordLineText(line)
    const rows = wrapTextPx(raw, columnWidthPx, fonts.monoBold, fontSizePx, fonts.cjk)
    // Wrapping only drops spaces, so chords are found by counting the other characters.
    const gaps = chordLineGaps(line)
    const isChordChar = [gaps[0], ...line.chords.flatMap((chord, i) => [chord, gaps[i + 1]])]
      .flatMap((piece, i) => Array.from(piece.replace(/\s/g, ''), () => i % 2 === 1))
    let charIndex = 0
    let y = topPx
    for (const row of rows) {
      const runs: { text: string; chord: boolean }[] = []
      for (const ch of row) {
        const chord = /\s/.test(ch) ? false : isChordChar[charIndex++]
        const last = runs[runs.length - 1]
        if (last?.chord === chord) last.text += ch
        else runs.push({ text: ch, chord })
      }
      let runX = xPx
      for (const run of runs) {
        const font = run.chord ? fonts.monoBold : fonts.monoRegular
        drawSafeText(page, run.text, {
          xPx: runX,
          topPx: y + fontSizePx * 1.15,
          fontSizePx,
          font,
          cjkFonts: fonts.cjk,
          color: run.chord ? COLORS.chord : COLORS.body,
        })
        runX += measureTextPx(run.text, font, fontSizePx, fonts.cjk)
      }
      y += fontSizePx * 1.5
    }
    return rows.length * fontSizePx * 1.5 + 4
  }

  if (!line.text.trim() && line.chords.length === 0) {
    return 12
  }

  const rows = wrapLyricLine(line, widthCh)
  let y = topPx

  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex]
    const sorted = row.chords
      .map((c, originalIndex) => ({ ...c, originalIndex }))
      .sort((a, b) => a.pos - b.pos || a.originalIndex - b.originalIndex)

    const segments: { chord?: string; text: string }[] = []
    const firstPos =
      sorted.length > 0 ? Math.min(Math.max(sorted[0].pos, 0), row.text.length) : row.text.length
    if (firstPos > 0 || sorted.length === 0) {
      segments.push({ text: row.text.slice(0, firstPos) })
    }
    sorted.forEach((c, idx) => {
      const start = Math.min(Math.max(c.pos, 0), row.text.length)
      const next = sorted[idx + 1]
      const end = next ? Math.min(Math.max(next.pos, start), row.text.length) : row.text.length
      segments.push({ chord: c.chord, text: row.text.slice(start, end) })
    })

    const chordBaseline = y + fontSizePx * 0.95
    const lyricBaseline = y + fontSizePx * 2.15
    let segX = xPx

    for (const seg of segments) {
      if (seg.chord) {
        drawSafeText(page, seg.chord, {
          xPx: segX,
          topPx: chordBaseline,
          fontSizePx,
          font: fonts.monoBold,
          cjkFonts: fonts.cjk,
          color: COLORS.chord,
        })
      }
      const segText = seg.text || ' '
      drawSafeText(page, segText, {
        xPx: segX,
        topPx: lyricBaseline,
        fontSizePx,
        font: fonts.monoRegular,
        cjkFonts: fonts.cjk,
        color: COLORS.body,
      })

      const chordW = seg.chord
        ? measureTextPx(`${seg.chord} `, fonts.monoBold, fontSizePx, fonts.cjk)
        : 0
      const lyricW = measureTextPx(segText, fonts.monoRegular, fontSizePx, fonts.cjk)
      segX += Math.max(chordW, lyricW)
    }

    y += fontSizePx * 2.625
    if (rowIndex < rows.length - 1) y += 2
  }

  return y - topPx
}

function drawSection(
  page: PDFPage,
  fonts: FontBundle,
  section: Section,
  xPx: number,
  topPx: number,
  fontSizePx: number,
  widthCh: number,
  columnWidthPx: number,
): number {
  let y = topPx
  const labelBaseline = y + fontSizePx * 1.05
  drawSafeText(page, section.label.toUpperCase(), {
    xPx,
    topPx: labelBaseline,
    fontSizePx,
    font: fonts.monoBold,
    cjkFonts: fonts.cjk,
    color: COLORS.body,
  })
  const ruleY = y + fontSizePx * 1.3 + 4
  drawLineRule(page, xPx, xPx + columnWidthPx, ruleY, COLORS.sectionRule, 1)
  y = ruleY + 8

  for (let i = 0; i < section.lines.length; i += 1) {
    y += drawPrintLine(page, fonts, section.lines[i], xPx, y, fontSizePx, widthCh, columnWidthPx)
    if (i < section.lines.length - 1) y += 2
  }

  return y - topPx
}

function drawSongPage(
  page: PDFPage,
  fonts: FontBundle,
  input: PdfSongPageInput,
  setName: string,
  pageNumber: number,
  pageCount: number,
  songNumber: number,
  songCount: number,
): void {
  drawRunningChrome(page, fonts, {
    pageNumber,
    pageCount,
    headerLeft: setName,
    headerRight: `Song ${songNumber} of ${songCount}`,
  })

  const leftX = MARGIN_PX
  let y = BODY_TOP_PX

  if (input.showTitle) {
    const titleLines = wrapTextPx(
      input.title,
      PRINT_CONTENT_WIDTH_PX,
      fonts.displayBold,
      20,
      fonts.cjk,
    )
    for (const line of titleLines) {
      drawSafeText(page, line, {
        xPx: leftX,
        topPx: y + 18,
        fontSizePx: 20,
        font: fonts.displayBold,
        cjkFonts: fonts.cjk,
        color: COLORS.ink,
      })
      y += 20 * 1.2
    }

    const metaLine = [input.artist, ...input.meta].filter(Boolean).join(' · ')
    if (metaLine) {
      y += 2
      drawSafeText(page, metaLine, {
        xPx: leftX,
        topPx: y + 9,
        fontSizePx: 10,
        font: fonts.sansRegular,
        cjkFonts: fonts.cjk,
        color: COLORS.muted,
      })
      y += 14
    }

    y += 16
  }

  const { fontSizePx, columns, columnsData } = input.page
  const widthCh = printColumnWidthCh(fontSizePx, columns, input.charWidthAt16Px)
  const columnWidthPx =
    columns === 1
      ? PRINT_CONTENT_WIDTH_PX
      : (PRINT_CONTENT_WIDTH_PX - PRINT_COLUMN_GAP_PX) / 2

  for (let colIdx = 0; colIdx < columnsData.length; colIdx += 1) {
    const colX = leftX + colIdx * (columnWidthPx + PRINT_COLUMN_GAP_PX)
    let colY = y
    const sections = columnsData[colIdx]
    for (let sIdx = 0; sIdx < sections.length; sIdx += 1) {
      colY += drawSection(
        page,
        fonts,
        sections[sIdx],
        colX,
        colY,
        fontSizePx,
        widthCh,
        columnWidthPx,
      )
      if (sIdx < sections.length - 1) colY += PRINT_SECTION_GAP_PX
    }
  }
}

export async function buildSetPdf(
  input: PdfDocumentInput & { songNumbers?: Array<{ songNumber: number; songCount: number }> },
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create()
  pdfDoc.setTitle(input.setName)
  pdfDoc.setCreator('Sets & Sheets')

  const fonts = await loadFonts(pdfDoc, cjkFontUrls(input))
  const totalPages = 1 + input.songPages.length

  const coverPage = pdfDoc.addPage([A4_WIDTH_PT, A4_HEIGHT_PT])
  drawCoverPage(coverPage, fonts, input, totalPages)

  input.songPages.forEach((songPageInput, index) => {
    const page = pdfDoc.addPage([A4_WIDTH_PT, A4_HEIGHT_PT])
    const counts = input.songNumbers?.[index] ?? {
      songNumber: index + 1,
      songCount: input.songPages.length,
    }
    drawSongPage(
      page,
      fonts,
      songPageInput,
      input.setName,
      index + 2,
      totalPages,
      counts.songNumber,
      counts.songCount,
    )
  })

  return pdfDoc.save()
}

function triggerDownload(bytes: Uint8Array, filename: string): void {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  const blob = new Blob([copy.buffer], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export async function deliverPdf(
  bytes: Uint8Array,
  filename: string,
  title?: string,
): Promise<void> {
  if (isMobileOrTablet() && typeof navigator !== 'undefined') {
    const copy = new Uint8Array(bytes.byteLength)
    copy.set(bytes)
    const file = new File([copy.buffer], filename, { type: 'application/pdf' })
    const canShare =
      typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })
    if (canShare && typeof navigator.share === 'function') {
      try {
        await navigator.share({ files: [file], title: title || filename })
        return
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') return
        // Fall through to direct download if sharing fails for another reason.
      }
    }
  }

  triggerDownload(bytes, filename)
}
