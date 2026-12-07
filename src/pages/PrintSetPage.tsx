import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { sessionStore, sessionPath, type Session, type SessionSongItem } from '../lib/sessionStore'
import { songCache } from '../lib/songCache'
import { applyItemSections } from '../lib/sessionSongs'
import { getSheetSections } from '../lib/sheetSections'
import type { Song, Section } from '../types/song'
import {
  buildSongPages,
  PRINT_CONTENT_HEIGHT_PX,
  PRINT_PAGE_HEIGHT_PX,
  PRINT_PAGE_WIDTH_PX,
  type PrintSongPage,
} from '../lib/printLayout'
import { TITLE_BLOCK_ESTIMATE_PX } from '../lib/songLayout'
import { useFontsReady } from '../lib/useFontsReady'
import { useSeo } from '../lib/useSeo'
import { scrapeApi } from '../lib/api'
import { MAX_URLS_PER_REQUEST } from '../../functions/src/urls'
import { sourceLabel } from '../lib/searchResults'
import PrintToolbar from '../components/print/PrintToolbar'
import PrintPage from '../components/print/PrintPage'
import PrintCover, { type PrintCoverEntry } from '../components/print/PrintCover'
import PrintSong from '../components/print/PrintSong'

interface PrintEntry {
  key: string
  item: SessionSongItem
  /** The cached song with the set's section edits applied. */
  song: Song | null
  /** What the musician sees: set key, simplified choice and custom sections. */
  sections: Section[] | null
}

type PageSpec =
  | { kind: 'cover' }
  | {
      kind: 'song'
      entry: PrintEntry
      showTitle: boolean
      songNumber: number
      songCount: number
      layout: PrintSongPage
    }

async function loadEntries(session: Session): Promise<PrintEntry[]> {
  return Promise.all(
    session.songs.map(async (item) => {
      const key = item.entryId || item.url
      const cached = await songCache.getSong(item.url)
      if (!cached) {
        return { key, item, song: null, sections: null }
      }
      const song = applyItemSections(cached, item)
      return { key, item, song, sections: getSheetSections(song, item) }
    }),
  )
}

function entryTitle(entry: PrintEntry): string {
  return entry.item.title || entry.song?.title || entry.item.url.replace(/^https?:\/\//, '')
}

function entryArtist(entry: PrintEntry): string {
  return entry.item.artist || entry.song?.artist || ''
}

function keyOf(entry: PrintEntry): string {
  return entry.item.targetKey || entry.song?.originalKey || ''
}

function entryMeta(entry: PrintEntry, includeSource: boolean): string[] {
  const key = keyOf(entry)
  return [
    key ? `Key ${key}` : '',
    entry.song?.capo ? `Capo ${entry.song.capo}` : '',
    includeSource && entry.song ? sourceLabel(entry.song.sourceSite) : '',
  ].filter(Boolean)
}

/** The browser's print dialog takes the filename from the page title. */
export default function PrintSetPage() {
  const { sessionId = '' } = useParams()
  const navigate = useNavigate()
  const fontsReady = useFontsReady()

  const [session, setSession] = useState<Session | null>(null)
  const [entries, setEntries] = useState<PrintEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [reloading, setReloading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const [density, setDensity] = useState(1)
  const [scale, setScale] = useState(1)
  const [charWidthAt16Px, setCharWidthAt16Px] = useState<number | null>(null)

  const pagesRef = useRef<HTMLDivElement | null>(null)
  const probeRef = useRef<HTMLSpanElement | null>(null)

  useSeo({ title: session?.name ?? 'Export PDF', noindex: true })

  const load = useCallback(async (stored: Session) => {
    setEntries(await loadEntries(stored))
  }, [])

  useEffect(() => {
    let cancelled = false
    void sessionStore.getSession(sessionId).then((stored) => {
      if (cancelled) return
      if (!stored) {
        setNotFound(true)
        setLoading(false)
        return
      }
      setSession(stored)
      void load(stored).then(() => {
        if (!cancelled) setLoading(false)
      })
    })
    return () => {
      cancelled = true
    }
  }, [sessionId, load])

  // One hidden probe gives the mono advance width; every size scales from it.
  // It only exists once the real page is on screen, so `loading` is an input.
  // The webfont has to be applied before measuring: while it loads, WebKit
  // answers with the wider fallback face and every lyric line wraps early.
  useLayoutEffect(() => {
    const probe = probeRef.current
    if (!probe) return
    let cancelled = false

    const measure = () => {
      if (cancelled) return
      const measured = probe.getBoundingClientRect().width / 10
      setCharWidthAt16Px(measured > 0 ? measured : 9.6)
    }

    if (!document.fonts) {
      measure()
      return
    }

    const family = getComputedStyle(probe).fontFamily || 'monospace'
    void document.fonts.load(`16px ${family}`).then(measure, measure)
    return () => {
      cancelled = true
    }
  }, [session, loading])

  useEffect(() => {
    const update = () => setScale(Math.min(1, (window.innerWidth - 32) / PRINT_PAGE_WIDTH_PX))
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  const pages = useMemo<PageSpec[]>(() => {
    if (!session || charWidthAt16Px === null) return []

    const contentHeightPx = PRINT_CONTENT_HEIGHT_PX * density
    const specs: PageSpec[] = [{ kind: 'cover' }]
    const available = entries.filter((entry) => entry.sections)

    available.forEach((entry, index) => {
      const layouts = buildSongPages({
        sections: entry.sections ?? [],
        charWidthAt16Px,
        contentHeightPx,
        titleHeightPx: TITLE_BLOCK_ESTIMATE_PX,
      })
      layouts.forEach((layout, layoutIndex) => {
        specs.push({
          kind: 'song',
          entry,
          showTitle: layoutIndex === 0,
          songNumber: index + 1,
          songCount: available.length,
          layout,
        })
      })
    })

    return specs
  }, [session, entries, charWidthAt16Px, density])

  const coverEntries = useMemo<PrintCoverEntry[]>(
    () =>
      entries.map((entry) => ({
        title: entryTitle(entry),
        artist: entryArtist(entry),
        meta: entryMeta(entry, false).join(' · '),
        missing: !entry.sections,
      })),
    [entries],
  )

  const missing = entries.filter((entry) => !entry.sections)
  const reloadable = Array.from(
    new Set(missing.map((entry) => entry.item.url).filter((url) => /^https?:\/\//i.test(url))),
  )

  // Guards the estimate: if a measured song page overflows, tighten the page
  // budget and lay out again. Only ever shrinks, and stops at 86%, so it
  // cannot loop.
  useLayoutEffect(() => {
    if (pages.length === 0 || density <= 0.86) return
    const bodies = pagesRef.current?.querySelectorAll<HTMLElement>('[data-print-body="song"]')
    if (!bodies || bodies.length === 0) return
    const overflows = Array.from(bodies).some((body) => body.scrollHeight > body.clientHeight + 1)
    if (overflows) {
      setDensity((current) => Math.max(0.86, Math.round((current - 0.04) * 100) / 100))
    }
  }, [pages, density])

  const handleReload = async () => {
    if (!session || reloadable.length === 0) return
    setReloading(true)
    let savedAny = false
    try {
      for (let offset = 0; offset < reloadable.length; offset += MAX_URLS_PER_REQUEST) {
        const chunk = reloadable.slice(offset, offset + MAX_URLS_PER_REQUEST)
        const result = await scrapeApi(chunk)
        await Promise.all(
          result.results.map(async (item) => {
            if (item.status === 'ok' && item.song) {
              await songCache.saveSong(item.song, item.url)
              savedAny = true
            }
          }),
        )
      }
    } catch {
      // The notice stays accurate; a failed reload keeps whatever was saved.
    } finally {
      if (savedAny) {
        await load(session)
      }
      setReloading(false)
    }
  }

  useEffect(() => {
    if (!fontsReady || pages.length <= 1) return
    void import('../lib/exportSetPdf').then((m) => m.preloadPdfFonts())
  }, [fontsReady, pages.length])

  const handleExportPdf = async () => {
    if (!session || charWidthAt16Px === null || pages.length <= 1 || exporting) return
    setExporting(true)
    setExportError(null)
    try {
      const { buildSetPdf, deliverPdf, sanitizePdfFilename } = await import('../lib/exportSetPdf')
      const songPages = pages.filter((p): p is Extract<PageSpec, { kind: 'song' }> => p.kind === 'song')
      const bytes = await buildSetPdf({
        setName: session.name,
        createdAt: session.createdAt,
        coverEntries,
        songPages: songPages.map((page) => ({
          title: entryTitle(page.entry),
          artist: entryArtist(page.entry),
          meta: entryMeta(page.entry, true),
          page: page.layout,
          showTitle: page.showTitle,
          charWidthAt16Px,
        })),
        songNumbers: songPages.map((page) => ({
          songNumber: page.songNumber,
          songCount: page.songCount,
        })),
      })
      await deliverPdf(bytes, sanitizePdfFilename(session.name), session.name)
    } catch {
      setExportError('Could not create the PDF. Please try again.')
    } finally {
      setExporting(false)
    }
  }

  if (notFound) return <Navigate to="/" replace />

  if (loading || !session) {
    return (
      <div className="print-preview">
        <p className="print-preview__status">Preparing pages…</p>
      </div>
    )
  }

  const documentHeight = pages.length * PRINT_PAGE_HEIGHT_PX + Math.max(0, pages.length - 1) * 24

  return (
    <div className="print-preview">
      <span ref={probeRef} className="print-char-probe" aria-hidden="true">
        0000000000
      </span>

      <PrintToolbar
        setName={session.name}
        missingCount={missing.length}
        canReload={reloadable.length > 0}
        reloading={reloading}
        exporting={exporting}
        exportDisabled={pages.length <= 1 || !fontsReady || charWidthAt16Px === null}
        onReload={() => void handleReload()}
        onClose={() => navigate(sessionPath(session))}
        onExport={() => void handleExportPdf()}
      />

      {exportError && (
        <p className="print-preview__notice" role="alert">
          {exportError}
        </p>
      )}

      {missing.length > 0 && (
        <p className="print-preview__notice">
          {missing.length === 1
            ? '1 song is not saved on this device and is left out of the PDF.'
            : `${missing.length} songs are not saved on this device and are left out of the PDF.`}
        </p>
      )}

      {!fontsReady || charWidthAt16Px === null ? (
        <p className="print-preview__status">Preparing pages…</p>
      ) : (
        <div className="print-preview__scroller">
          <div className="print-preview__stage" style={{ height: documentHeight * scale }}>
            <div className="print-document" ref={pagesRef} style={{ transform: `scale(${scale})` }}>
              {pages.map((page, index) => (
                <PrintPage
                  key={index}
                  pageNumber={index + 1}
                  pageCount={pages.length}
                  bodyKind={page.kind}
                  headerLeft={index === 0 ? undefined : session.name}
                  headerRight={
                    page.kind === 'song'
                      ? `Song ${page.songNumber} of ${page.songCount}`
                      : undefined
                  }
                  footerLeft={index === 0 ? 'Sets & Sheets · setsandsheets.com' : undefined}
                >
                  {page.kind === 'cover' ? (
                    <PrintCover
                      name={session.name}
                      createdAt={session.createdAt}
                      entries={coverEntries}
                    />
                  ) : (
                    <PrintSong
                      title={entryTitle(page.entry)}
                      artist={entryArtist(page.entry)}
                      meta={entryMeta(page.entry, true)}
                      page={page.layout}
                      showTitle={page.showTitle}
                      charWidthAt16Px={charWidthAt16Px}
                    />
                  )}
                </PrintPage>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
