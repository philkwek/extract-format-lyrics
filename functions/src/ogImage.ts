import { fileURLToPath } from 'node:url'
import { BoundedMap } from './boundedMap.js'
import { stripControlChars, type ShareKind, type SharePreviewMeta } from './sharePreview.js'

const WIDTH = 1200
const HEIGHT = 630
const MAX_VISIBLE_SONGS = 5
const PNG_CACHE_TTL_MS = 5 * 60 * 1000
const pngCache = new BoundedMap<{ png: Buffer; cachedAt: number }>(50)

const FONT_FILES = [
  fileURLToPath(new URL('../assets/fonts/BricolageGrotesque-Bold.ttf', import.meta.url)),
  fileURLToPath(new URL('../assets/fonts/InstrumentSans-Regular.ttf', import.meta.url)),
  fileURLToPath(new URL('../assets/fonts/InstrumentSans-SemiBold.ttf', import.meta.url)),
  fileURLToPath(new URL('../assets/fonts/JetBrainsMono-Regular.ttf', import.meta.url)),
  fileURLToPath(new URL('../assets/fonts/JetBrainsMono-Bold.ttf', import.meta.url)),
]

const BRAND_MARK_MAIN_PATH =
  'M 60 20 H 152 V 64 A 20 20 0 0 0 172 84 H 224 V 208 A 28 28 0 0 1 196 236 H 60 A 28 28 0 0 1 32 208 V 48 A 28 28 0 0 1 60 20 Z M 72 58 H 104 A 8 8 0 0 1 112 66 V 78 A 8 8 0 0 1 104 86 H 72 A 8 8 0 0 1 64 78 V 66 A 8 8 0 0 1 72 58 Z M 72 96 H 172 A 8 8 0 0 1 180 104 V 104 A 8 8 0 0 1 172 112 H 72 A 8 8 0 0 1 64 104 V 104 A 8 8 0 0 1 72 96 Z M 72 140 H 104 A 8 8 0 0 1 112 148 V 160 A 8 8 0 0 1 104 168 H 72 A 8 8 0 0 1 64 160 V 148 A 8 8 0 0 1 72 140 Z M 136 140 H 168 A 8 8 0 0 1 176 148 V 160 A 8 8 0 0 1 168 168 H 136 A 8 8 0 0 1 128 160 V 148 A 8 8 0 0 1 136 140 Z M 72 178 H 184 A 8 8 0 0 1 192 186 V 186 A 8 8 0 0 1 184 194 H 72 A 8 8 0 0 1 64 186 V 186 A 8 8 0 0 1 72 178 Z'
const BRAND_MARK_FOLD_PATH = 'M 168 20 L 224 76 H 176 A 8 8 0 0 1 168 68 V 20 Z'

interface BadgeStyle {
  bg: string
  border: string
  text: string
  dot?: string
}

function pluralSongs(count: number): string {
  return count === 1 ? '1 song' : `${count} songs`
}

function badgeStyleFor(kind: ShareKind): BadgeStyle {
  if (kind === 'live') {
    return {
      bg: '#FEF2F2',
      border: '#FECACA',
      text: '#B91C1C',
      dot: '#DC2626',
    }
  }
  if (kind === 'lyrics') {
    return {
      bg: '#EAF4F1',
      border: '#C8DFDB',
      text: '#1F5E56',
    }
  }
  if (kind === 'present') {
    return {
      bg: '#EEF2FF',
      border: '#C7D2FE',
      text: '#3730A3',
    }
  }
  return {
    bg: '#EBF2F8',
    border: '#C5D9EC',
    text: '#255283',
  }
}

function xmlEscape(value: string): string {
  return stripControlChars(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function truncateLine(text: string, maxChars: number): string {
  const clean = stripControlChars(text).replace(/\s+/g, ' ').trim()
  if (clean.length <= maxChars) return clean
  return `${clean.slice(0, maxChars - 1).trimEnd()}…`
}

function wrapLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const clean = stripControlChars(text).replace(/\s+/g, ' ').trim()
  if (!clean) return ['Untitled set']
  if (clean.length <= maxCharsPerLine) return [clean]

  const words = clean.split(' ')
  const lines: string[] = []
  let current = ''

  for (let i = 0; i < words.length; i++) {
    const word = words[i]
    const candidate = current ? `${current} ${word}` : word
    if (candidate.length <= maxCharsPerLine) {
      current = candidate
      continue
    }
    if (current) {
      lines.push(current)
      current = word
    } else {
      lines.push(word.slice(0, maxCharsPerLine - 1) + '…')
      current = ''
    }
    if (lines.length === maxLines - 1) {
      const rest = [current, ...words.slice(i + 1)].filter(Boolean).join(' ')
      if (rest) lines.push(truncateLine(rest, maxCharsPerLine))
      return lines
    }
  }

  if (current) lines.push(truncateLine(current, maxCharsPerLine))
  return lines.slice(0, maxLines)
}

function renderSongRows(meta: SharePreviewMeta): string {
  const listX = 584
  const startY = 148
  const rowStep = 78

  if (meta.songs.length === 0) {
    const barCount = Math.min(Math.max(meta.songCount, 1), 4)
    const widths = [420, 350, 390, 320]
    const bars = Array.from({ length: barCount }, (_, i) => {
      const y = startY + i * rowStep
      const num = String(i + 1).padStart(2, '0')
      const w = widths[i % widths.length]
      return `
  <text x="${listX}" y="${y + 34}" font-family="JetBrains Mono" font-size="26" font-weight="400" fill="#7D8888">${num}</text>
  <rect x="${listX + 52}" y="${y + 12}" width="${w}" height="24" rx="12" fill="#DCEAE7" />`
    }).join('')

    return `${bars}
  <text x="${listX + 52}" y="${startY + barCount * rowStep + 34}" font-family="Instrument Sans" font-size="30" font-weight="600" fill="#5B6666">${xmlEscape(pluralSongs(meta.songCount))}</text>`
  }

  const visible = meta.songs.slice(0, MAX_VISIBLE_SONGS)
  const rows = visible
    .map((song, i) => {
      const y = startY + i * rowStep
      const num = String(i + 1).padStart(2, '0')
      const hasKey = Boolean(song.key)
      const titleText = truncateLine(song.title, hasKey ? 19 : 25)

      let keyChip = ''
      if (hasKey && song.key) {
        const keyLabel = truncateLine(song.key, 6)
        const chipW = Math.max(70, keyLabel.length * 18 + 30)
        const chipX = 1152 - chipW
        keyChip = `
  <rect x="${chipX}" y="${y}" width="${chipW}" height="50" rx="10" fill="#EBF2F8" stroke="#C5D9EC" stroke-width="1.5" />
  <text x="${chipX + chipW / 2}" y="${y + 34}" text-anchor="middle" font-family="JetBrains Mono" font-size="26" font-weight="700" fill="#3368A0">${xmlEscape(keyLabel)}</text>`
      }

      return `
  <text x="${listX}" y="${y + 35}" font-family="JetBrains Mono" font-size="26" font-weight="400" fill="#7D8888">${num}</text>
  <text x="${listX + 52}" y="${y + 37}" font-family="Instrument Sans" font-size="36" font-weight="600" fill="#171717">${xmlEscape(titleText)}</text>${keyChip}`
    })
    .join('')

  const remaining = Math.max(0, meta.songCount - visible.length)
  const moreText =
    remaining > 0
      ? `\n  <text x="${listX + 52}" y="${startY + visible.length * rowStep + 34}" font-family="Instrument Sans" font-size="28" font-weight="600" fill="#5B6666">+ ${remaining} more</text>`
      : ''

  return `${rows}${moreText}`
}

export function buildOgCardSvg(meta: SharePreviewMeta): string {
  const style = badgeStyleFor(meta.kind)
  const titleText = meta.setName || meta.badge || 'Sets & Sheets'
  const probeLines = wrapLines(titleText, 11, 3)
  const isThreeLines = probeLines.length >= 3
  const titleFontSize = isThreeLines ? 58 : 72
  const titleLines = isThreeLines ? wrapLines(titleText, 13, 3) : probeLines
  const titleLineHeight = isThreeLines ? 68 : 82

  const badgeLabel = xmlEscape(meta.badge.toUpperCase())
  const badgeCharWidth = 15.5
  const badgeDotSpace = style.dot ? 26 : 0
  const badgeWidth = Math.round(Math.max(168, meta.badge.length * badgeCharWidth + badgeDotSpace + 44))
  const badgeX = 1152 - badgeWidth
  const badgeY = 30
  const badgeTextX = style.dot ? badgeX + 46 : badgeX + badgeWidth / 2
  const badgeTextAnchor = style.dot ? 'start' : 'middle'
  const badgeDot = style.dot
    ? `<circle cx="${badgeX + 26}" cy="${badgeY + 24}" r="6" fill="${style.dot}" />`
    : ''

  const titleStartY = isThreeLines ? 228 : titleLines.length === 1 ? 304 : 258
  const titleSvg = titleLines
    .map(
      (line, index) =>
        `<text x="48" y="${titleStartY + index * titleLineHeight}" font-family="Bricolage Grotesque" font-size="${titleFontSize}" font-weight="700" fill="#171717">${xmlEscape(line)}</text>`,
    )
    .join('\n  ')

  const songCountY = titleStartY + (titleLines.length - 1) * titleLineHeight + 66

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <rect width="${WIDTH}" height="${HEIGHT}" fill="#F7FAF9" />

  <!-- Top bar -->
  <g transform="translate(48, 30) scale(0.148)">
    <path fill="#3368A0" fill-rule="evenodd" d="${BRAND_MARK_MAIN_PATH}" />
    <path fill="#3368A0" d="${BRAND_MARK_FOLD_PATH}" />
  </g>
  <text x="102" y="65" font-family="Bricolage Grotesque" font-size="34" font-weight="700" fill="#171717">Sets &amp; Sheets</text>

  <rect x="${badgeX}" y="${badgeY}" width="${badgeWidth}" height="48" rx="24" fill="${style.bg}" stroke="${style.border}" stroke-width="1.5" />
  ${badgeDot}
  <text x="${badgeTextX}" y="${badgeY + 32}" text-anchor="${badgeTextAnchor}" font-family="JetBrains Mono" font-size="22" font-weight="700" letter-spacing="1.4" fill="${style.text}">${badgeLabel}</text>
  <line x1="48" y1="104" x2="1152" y2="104" stroke="#C8DFDB" stroke-width="2" />

  <!-- Left column -->
  ${titleSvg}
  <text x="48" y="${songCountY}" font-family="Instrument Sans" font-size="36" font-weight="600" fill="#5B6666">${xmlEscape(pluralSongs(meta.songCount))}</text>

  <!-- Column divider -->
  <line x1="548" y1="136" x2="548" y2="590" stroke="#C8DFDB" stroke-width="2" />

  <!-- Right column -->
  ${renderSongRows(meta)}
</svg>`
}

export async function renderOgCardPng(meta: SharePreviewMeta, now: number = Date.now()): Promise<Buffer> {
  const cacheKey = meta.cacheTag ? `${meta.kind}:${meta.id}:${meta.cacheTag}` : null
  if (cacheKey) {
    const cached = pngCache.get(cacheKey)
    if (cached && now - cached.cachedAt < PNG_CACHE_TTL_MS) {
      return cached.png
    }
  }

  const { Resvg } = await import('@resvg/resvg-js')
  const svg = buildOgCardSvg(meta)
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: WIDTH },
    font: {
      fontFiles: FONT_FILES,
      loadSystemFonts: false,
      defaultFontFamily: 'Instrument Sans',
    },
  })
  const png = Buffer.from(resvg.render().asPng())
  if (cacheKey) {
    pngCache.set(cacheKey, { png, cachedAt: now })
  }
  return png
}
