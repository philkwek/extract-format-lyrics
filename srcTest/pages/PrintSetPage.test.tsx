// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import PrintSetPage from '../../src/pages/PrintSetPage'
import type { Session } from '../../src/lib/sessionStore'
import type { Song } from '../../src/types/song'

const getSession = vi.hoisted(() => vi.fn())
const getSong = vi.hoisted(() => vi.fn())
const saveSong = vi.hoisted(() => vi.fn())
const buildSetPdf = vi.hoisted(() => vi.fn())
const deliverPdf = vi.hoisted(() => vi.fn())
const preloadPdfFonts = vi.hoisted(() => vi.fn())

vi.mock('../../src/lib/exportSetPdf', () => ({
  buildSetPdf,
  deliverPdf,
  preloadPdfFonts,
  sanitizePdfFilename: (name: string) => `${name.trim() || 'set'}.pdf`,
}))

const scrapeApi = vi.hoisted(() => vi.fn())

vi.mock('../../src/lib/sessionStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/lib/sessionStore')>()
  return { ...actual, sessionStore: { ...actual.sessionStore, getSession } }
})

vi.mock('../../src/lib/songCache', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/lib/songCache')>()
  return { ...actual, songCache: { ...actual.songCache, getSong, saveSong } }
})

vi.mock('../../src/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/lib/api')>()
  return { ...actual, scrapeApi }
})

const song = (id: string, title: string, capo?: number): Song => ({
  id,
  title,
  artist: `${title} artist`,
  sourceUrl: `https://example.com/${id}`,
  sourceSite: 'worshipchords',
  originalKey: 'G',
  capo,
  sections: [
    {
      type: 'Verse',
      label: 'Verse 1',
      lines: [{ kind: 'lyric', text: `${title} line`, chords: [{ pos: 0, chord: 'G' }] }],
    },
  ],
})

const session = (songs: Session['songs']): Session => ({
  id: 'set-1',
  createdAt: new Date(2026, 11, 7, 10).getTime(),
  name: 'Sunday set',
  songs,
})

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/session/set-1/pdf']}>
      <Routes>
        <Route path="/session/:sessionId/pdf" element={<PrintSetPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  getSession.mockReset()
  getSong.mockReset()
  saveSong.mockReset()
  scrapeApi.mockReset()
  buildSetPdf.mockReset().mockResolvedValue(new Uint8Array([1, 2, 3]))
  deliverPdf.mockReset().mockResolvedValue(undefined)
  preloadPdfFonts.mockReset().mockResolvedValue(undefined)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  delete (document as { fonts?: unknown }).fonts
})

describe('PrintSetPage', () => {
  it('lists the set order with keys on the cover', async () => {
    getSession.mockResolvedValue(
      session([{ url: 'https://example.com/a', targetKey: 'D' }, { url: 'https://example.com/b' }]),
    )
    getSong.mockImplementation(async (url: string) =>
      url.endsWith('/a') ? song('a', 'Opening song', 2) : song('b', 'Closing song'),
    )

    renderPage()

    expect((await screen.findAllByText('Sunday set')).length).toBeGreaterThan(0)
    expect(screen.getByText(/^Created .*Dec/)).toBeTruthy()
    expect(screen.getAllByText('Opening song').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Closing song').length).toBeGreaterThan(0)
    expect(screen.getByText('Key D · Capo 2')).toBeTruthy()
    expect(screen.getByText('Key G')).toBeTruthy()
    await waitFor(() => expect(document.title).toBe('Sunday set'))
  })

  it('leaves a missing song out of the pages and names it on the cover', async () => {
    getSession.mockResolvedValue(
      session([
        { url: 'https://example.com/a', title: 'Opening song' },
        { url: 'https://example.com/b', title: 'Closing song' },
      ]),
    )
    getSong.mockImplementation(async (url: string) =>
      url.endsWith('/a') ? song('a', 'Opening song') : null,
    )

    renderPage()

    expect(await screen.findByText('Not in this PDF')).toBeTruthy()
    expect(
      screen.getByText('1 song is not saved on this device and is left out of the PDF.'),
    ).toBeTruthy()
    expect(screen.getAllByText('Closing song')).toHaveLength(2)
    expect(screen.getAllByText('Opening song')).toHaveLength(2)

    const missingRow = screen.getAllByText('Closing song')[0].closest('li')
    expect(missingRow?.classList.contains('print-cover__item')).toBe(true)
    expect(missingRow?.classList.contains('print-cover__item--missing')).toBe(true)
  })

  it('uses compact two-column cover list for large sets', async () => {
    const items = Array.from({ length: 30 }, (_, index) => ({
      url: `https://example.com/song-${index + 1}`,
      title: `Song ${index + 1}`,
    }))
    getSession.mockResolvedValue(session(items))
    getSong.mockImplementation(async (url: string) => {
      const id = url.split('/').pop() ?? 'song'
      return song(id, id)
    })

    const { container } = renderPage()

    expect((await screen.findAllByText('Song 30')).length).toBeGreaterThan(0)
    const list = container.querySelector('ol.print-cover__list')
    expect(list?.classList.contains('print-cover__list--compact')).toBe(true)
  })

  it('reloads missing songs and refreshes the preview', async () => {
    const cached = new Map<string, Song>([['https://example.com/a', song('a', 'Opening song')]])
    getSession.mockResolvedValue(
      session([
        { url: 'https://example.com/a', title: 'Opening song' },
        { url: 'https://example.com/b', title: 'Closing song' },
      ]),
    )
    getSong.mockImplementation(async (url: string) => cached.get(url) ?? null)
    saveSong.mockImplementation(async (saved: Song, url?: string) => {
      cached.set(url ?? saved.sourceUrl, saved)
    })
    scrapeApi.mockResolvedValue({
      results: [{ url: 'https://example.com/b', status: 'ok', song: song('b', 'Closing song') }],
      invalid: [],
    })

    renderPage()

    const reload = await screen.findByRole('button', { name: 'Reload missing' })
    fireEvent.click(reload)

    await waitFor(() => {
      expect(scrapeApi).toHaveBeenCalledWith(['https://example.com/b'])
      expect(saveSong).toHaveBeenCalledTimes(1)
    })
    await waitFor(() => {
      expect(screen.queryByText('Not in this PDF')).toBeNull()
    })
  })

  it('deduplicates and chunks reloads above 20 URLs', async () => {
    const items = Array.from({ length: 25 }, (_, index) => ({
      url: `https://example.com/missing-${index + 1}`,
      title: `Missing ${index + 1}`,
    }))
    items.push({ url: 'https://example.com/missing-1', title: 'Missing 1' })

    getSession.mockResolvedValue(session(items))
    getSong.mockResolvedValue(null)
    scrapeApi.mockImplementation(async (urls: string[]) => ({
      results: urls.map((url) => ({
        url,
        status: 'ok' as const,
        song: song(url.split('/').pop() ?? 'x', 'Reloaded'),
      })),
      invalid: [],
    }))

    renderPage()

    const reload = await screen.findByRole('button', { name: 'Reload missing' })
    fireEvent.click(reload)

    await waitFor(() => expect(scrapeApi).toHaveBeenCalledTimes(2))
    expect(scrapeApi.mock.calls[0][0]).toHaveLength(20)
    expect(scrapeApi.mock.calls[1][0]).toHaveLength(5)
  })

  it('exports a PDF from the toolbar', async () => {
    getSession.mockResolvedValue(session([{ url: 'https://example.com/a' }]))
    getSong.mockResolvedValue(song('a', 'Opening song'))

    renderPage()

    const download = await screen.findByRole('button', { name: 'Download PDF' })
    fireEvent.click(download)

    await waitFor(() => {
      expect(buildSetPdf).toHaveBeenCalledOnce()
      expect(deliverPdf).toHaveBeenCalledWith(
        new Uint8Array([1, 2, 3]),
        'Sunday set.pdf',
        'Sunday set',
      )
    })
  })

  it('shows a loading state while creating the PDF and handles errors', async () => {
    getSession.mockResolvedValue(session([{ url: 'https://example.com/a' }]))
    getSong.mockResolvedValue(song('a', 'Opening song'))

    let rejectPdf: (err: Error) => void = () => {}
    buildSetPdf.mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          rejectPdf = reject
        }),
    )

    renderPage()

    const download = await screen.findByRole('button', { name: 'Download PDF' })
    fireEvent.click(download)

    const creating = await screen.findByRole('button', { name: 'Creating PDF…' })
    expect((creating as HTMLButtonElement).disabled).toBe(true)

    await act(async () => {
      rejectPdf(new Error('boom'))
    })

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByText('Could not create the PDF. Please try again.')).toBeTruthy()
  })

  it('measures the print width only after the mono webfont has loaded', async () => {
    getSession.mockResolvedValue(session([{ url: 'https://example.com/a' }]))
    getSong.mockResolvedValue(song('a', 'Opening song'))

    let resolveLoad: () => void = () => {}
    const load = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveLoad = resolve
        }),
    )
    Object.defineProperty(document, 'fonts', {
      configurable: true,
      value: { ready: Promise.resolve(), load },
    })

    const { container } = renderPage()

    // The toolbar appears once the set has loaded, whether or not pages exist yet.
    expect(await screen.findByRole('button', { name: 'Download PDF' })).toBeTruthy()
    expect(load).toHaveBeenCalledWith(expect.stringContaining('16px'))
    // A fallback face would make every lyric line wrap at the wrong width.
    expect(container.querySelector('.print-page')).toBeNull()
    expect(screen.getByText('Preparing pages…')).toBeTruthy()

    await act(async () => {
      resolveLoad()
    })

    await waitFor(() => {
      expect(container.querySelectorAll('.print-page').length).toBeGreaterThan(0)
    })
  })

  it('explains an empty set and disables PDF download', async () => {
    getSession.mockResolvedValue(session([]))

    renderPage()

    expect(await screen.findByText('This set has no songs yet.')).toBeTruthy()
    expect(
      (screen.getByRole('button', { name: 'Download PDF' }) as HTMLButtonElement).disabled,
    ).toBe(true)
  })

  it('returns home when the set is not on this device', async () => {
    getSession.mockResolvedValue(null)

    render(
      <MemoryRouter initialEntries={['/session/missing/pdf']}>
        <Routes>
          <Route path="/session/:sessionId/pdf" element={<PrintSetPage />} />
          <Route path="/" element={<p>Home</p>} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByText('Home')).toBeTruthy()
  })
})
