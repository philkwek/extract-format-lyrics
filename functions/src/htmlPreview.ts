import { BoundedMap } from './boundedMap.js'
import { stripControlChars, type SharePreviewMeta } from './sharePreview.js'

const TEMPLATE_TTL_MS = 10 * 1000
const TEMPLATE_FETCH_TIMEOUT_MS = 5000
const templateCache = new BoundedMap<{ html: string; fetchedAt: number; etag?: string }>(10)

export function clearTemplateCache(): void {
  templateCache.clear()
}

export function escapeHtmlAttr(value: string): string {
  return stripControlChars(value)
    .replace(/\s+/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function replaceOrInsert(head: string, pattern: RegExp, replacement: string): string {
  if (pattern.test(head)) {
    return head.replace(pattern, () => replacement)
  }
  return `${head}\n  ${replacement}`
}

export function injectPreviewMeta(html: string, meta: SharePreviewMeta): string {
  if (meta.status === 'missing') return html

  const headStart = html.indexOf('<head>')
  const headEnd = html.indexOf('</head>')
  if (headStart === -1 || headEnd === -1 || headEnd < headStart) {
    return html
  }

  const beforeHead = html.slice(0, headStart + '<head>'.length)
  let head = html.slice(headStart + '<head>'.length, headEnd)
  const afterHead = html.slice(headEnd)

  const title = escapeHtmlAttr(meta.title)
  const description = escapeHtmlAttr(meta.description)
  const canonicalUrl = escapeHtmlAttr(meta.canonicalUrl)
  const ogImageUrl = escapeHtmlAttr(meta.ogImageUrl)
  const ogImageAlt = escapeHtmlAttr(meta.ogImageAlt)

  head = replaceOrInsert(head, /<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`)
  head = replaceOrInsert(
    head,
    /<meta\s+name="description"[\s\S]*?\/?>/i,
    `<meta name="description" content="${description}" />`,
  )
  head = replaceOrInsert(
    head,
    /<link\s+rel="canonical"[\s\S]*?\/?>/i,
    `<link rel="canonical" href="${canonicalUrl}" />`,
  )
  head = replaceOrInsert(
    head,
    /<meta\s+property="og:title"[\s\S]*?\/?>/i,
    `<meta property="og:title" content="${title}" />`,
  )
  head = replaceOrInsert(
    head,
    /<meta\s+property="og:description"[\s\S]*?\/?>/i,
    `<meta property="og:description" content="${description}" />`,
  )
  head = replaceOrInsert(
    head,
    /<meta\s+property="og:url"[\s\S]*?\/?>/i,
    `<meta property="og:url" content="${canonicalUrl}" />`,
  )
  head = replaceOrInsert(
    head,
    /<meta\s+property="og:image"[\s\S]*?\/?>/i,
    `<meta property="og:image" content="${ogImageUrl}" />`,
  )
  head = replaceOrInsert(
    head,
    /<meta\s+property="og:image:alt"[\s\S]*?\/?>/i,
    `<meta property="og:image:alt" content="${ogImageAlt}" />`,
  )
  head = replaceOrInsert(
    head,
    /<meta\s+name="twitter:title"[\s\S]*?\/?>/i,
    `<meta name="twitter:title" content="${title}" />`,
  )
  head = replaceOrInsert(
    head,
    /<meta\s+name="twitter:description"[\s\S]*?\/?>/i,
    `<meta name="twitter:description" content="${description}" />`,
  )
  head = replaceOrInsert(
    head,
    /<meta\s+name="twitter:image"[\s\S]*?\/?>/i,
    `<meta name="twitter:image" content="${ogImageUrl}" />`,
  )
  head = replaceOrInsert(
    head,
    /<meta\s+name="robots"[\s\S]*?\/?>/i,
    '<meta name="robots" content="noindex, nofollow" />',
  )

  return `${beforeHead}${head}${afterHead}`
}

export function buildFallbackHtml(meta: SharePreviewMeta): string {
  const title = escapeHtmlAttr(meta.title)
  const description = escapeHtmlAttr(meta.description)
  const canonicalUrl = escapeHtmlAttr(meta.canonicalUrl)
  const ogImageUrl = escapeHtmlAttr(meta.ogImageUrl)
  const ogImageAlt = escapeHtmlAttr(meta.ogImageAlt)

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <meta name="description" content="${description}" />
  <link rel="canonical" href="${canonicalUrl}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Sets &amp; Sheets" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${description}" />
  <meta property="og:url" content="${canonicalUrl}" />
  <meta property="og:image" content="${ogImageUrl}" />
  <meta property="og:image:type" content="image/png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="${ogImageAlt}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${title}" />
  <meta name="twitter:description" content="${description}" />
  <meta name="robots" content="noindex, nofollow" />
  <meta name="twitter:image" content="${ogImageUrl}" />
</head>
<body>
  <div id="root">
    <p>Sets &amp; Sheets could not load right now. <a href="${canonicalUrl}">Reload page</a></p>
  </div>
</body>
</html>`
}

export async function loadIndexTemplate(
  templateOrigin: string,
  fetchImpl: typeof fetch = fetch,
  now: number = Date.now(),
): Promise<string | null> {
  const cached = templateCache.get(templateOrigin)
  if (cached && now - cached.fetchedAt < TEMPLATE_TTL_MS) {
    return cached.html
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TEMPLATE_FETCH_TIMEOUT_MS)
  try {
    const headers: Record<string, string> = { accept: 'text/html' }
    if (cached?.etag) headers['if-none-match'] = cached.etag
    const response = await fetchImpl(`${templateOrigin}/index.html`, {
      signal: controller.signal,
      headers,
    })
    if (response.status === 304 && cached) {
      templateCache.set(templateOrigin, { ...cached, fetchedAt: now })
      return cached.html
    }
    if (!response.ok) {
      return cached?.html ?? null
    }
    const html = await response.text()
    if (!html.includes('<head>')) {
      return cached?.html ?? null
    }
    const etag = response.headers.get('etag') ?? undefined
    templateCache.set(templateOrigin, { html, fetchedAt: now, ...(etag ? { etag } : {}) })
    return html
  } catch {
    return cached?.html ?? null
  } finally {
    clearTimeout(timer)
  }
}
