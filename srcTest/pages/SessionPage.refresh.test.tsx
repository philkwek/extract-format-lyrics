// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { CHART_CACHE_VERSION } from '../../functions/src/chartVersion'
import SessionPage from '../../src/pages/SessionPage'
import { ChromeVisibilityContext } from '../../src/lib/chromeVisibility'
import { scrapeApi } from '../../src/lib/api'
import { ensureLiveShareFresh } from '../../src/lib/liveShareSync'
import type { Session, SessionSongItem } from '../../src/lib/sessionStore'
import type { Section, Song } from '../../src/types/song'

const saved = vi.hoisted(() => ({
  songs: new Map<string, unknown>(),
  session: null as unknown,
}))

vi.mock('../../src/lib/sessionStore', () => ({
  sessionPath: (s: { id: string }) => `/session/${s.id}`,
  sessionStore: {
    getSession: vi.fn(async () => saved.session),
    getAllSessions: vi.fn(async () => [saved.session]),
    markOpened: vi.fn(),
    updateSession: vi.fn(async (next: unknown) => (saved.session = next)),
  },
}))
vi.mock('../../src/lib/setLinkSync', () => ({ ensureSetLinkFresh: vi.fn(async () => undefined) }))
vi.mock('../../src/lib/liveShareSync', () => ({
  ensureLiveShareFresh: vi.fn(async () => undefined),
  getLiveShare: vi.fn(async () => null),
  subscribeLiveShare: vi.fn(() => () => {}),
  subscribeLiveShareStatus: vi.fn(() => () => {}),
}))
vi.mock('../../src/lib/liveFollow', () => ({
  followLiveSet: vi.fn(() => ({ stop: vi.fn(), flushDeferred: vi.fn(), dropDeferred: vi.fn() })),
}))
vi.mock('../../src/lib/songCache', () => ({
  normalizeSongUrl: (url: string) => url,
  songCache: {
    getSong: vi.fn(async (url: string) => saved.songs.get(url) ?? null),
    saveSong: vi.fn(async (song: { sourceUrl: string }) => {
      saved.songs.set(song.sourceUrl, song)
    }),
  },
}))
vi.mock('../../src/lib/api', () => ({
  scrapeApi: vi.fn(),
  simplifyApi: vi.fn(),
  putLyricsCurrentApi: vi.fn(async () => undefined),
}))
vi.mock('../../src/lib/useThemeMode', () => ({
  useThemeMode: () => ({
    mode: 'light',
    isDark: false,
    setMode: vi.fn(),
    cycleMode: vi.fn(),
  }),
}))

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
})

const URL_A = 'https://pnwchords.com/demo-song-a'

function sections(text: string): Section[] {
  return [
    {
      type: 'Verse',
      label: 'Verse 1',
      lines: [{ kind: 'lyric', text, chords: [{ chord: 'G', pos: 0 }] }],
    },
  ]
}

function song(text: string, overrides: Partial<Song> = {}): Song {
  return {
    id: 'song-1',
    title: 'Demo Song A',
    artist: 'Demo Band',
    sourceUrl: URL_A,
    sourceSite: 'pnwchords',
    originalKey: 'G',
    sections: sections(text),
    ...overrides,
  }
}

function open(item: Partial<SessionSongItem> = {}, options: Partial<Session> = {}) {
  saved.session = {
    id: 'session-1',
    createdAt: 0,
    name: 'Sunday Set',
    songs: [{ entryId: 'entry-1', url: URL_A, title: 'Demo Song A', ...item }],
    ...options,
  }
  return render(
    <ChromeVisibilityContext.Provider value={{ hidden: false, setHidden: vi.fn() }}>
      <MemoryRouter initialEntries={['/session/session-1']}>
        <Routes>
          <Route path="/session/:sessionId" element={<SessionPage />} />
        </Routes>
      </MemoryRouter>
    </ChromeVisibilityContext.Provider>,
  )
}

const currentItem = () => (saved.session as Session).songs[0]
const sheetText = () => document.querySelector('[data-song-sheet]')?.textContent ?? ''
const updateButton = () => screen.queryByRole('button', { name: 'Update chart' })

function setOnline(online: boolean) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: online })
}

beforeEach(() => {
  setOnline(true)
  saved.songs = new Map([[URL_A, song('Old morning line')]])
  vi.mocked(scrapeApi).mockResolvedValue({
    results: [
      {
        url: URL_A,
        status: 'ok',
        song: song('New morning line', { parserVersion: CHART_CACHE_VERSION }),
      },
    ],
    invalid: [],
  })
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.clearAllMocks()
})

describe('SessionPage outdated charts', () => {
  it('shows the re-read chart and keeps the set key', async () => {
    open({ targetKey: 'A' })
    await waitFor(() => expect(sheetText()).toContain('New morning line'))
    expect(currentItem().targetKey).toBe('A')
    expect(updateButton()).toBeNull()
    await waitFor(() => expect(ensureLiveShareFresh).toHaveBeenCalledTimes(2))
  })

  it('leaves a current chart alone', async () => {
    saved.songs.set(URL_A, song('Current line', { parserVersion: CHART_CACHE_VERSION }))
    open()
    await waitFor(() => expect(sheetText()).toContain('Current line'))
    expect(scrapeApi).not.toHaveBeenCalled()
  })

  it('opens the saved chart offline without asking the server', async () => {
    setOnline(false)
    open({ customSections: sections('My edited line') })
    await waitFor(() => expect(sheetText()).toContain('My edited line'))
    expect(scrapeApi).not.toHaveBeenCalled()
    expect(updateButton()).toBeNull()
  })

  it('keeps the saved chart when the refresh fails', async () => {
    vi.mocked(scrapeApi).mockRejectedValue(new Error('down'))
    open()
    await waitFor(() => expect(scrapeApi).toHaveBeenCalledTimes(1))
    expect(sheetText()).toContain('Old morning line')
  })

  it('does not refresh a set that follows a live host', async () => {
    open({}, { liveSourceId: 'live-1' })
    await waitFor(() => expect(sheetText()).toContain('Old morning line'))
    expect(scrapeApi).not.toHaveBeenCalled()
  })

  it('keeps edits until Update chart is confirmed', async () => {
    open({ customSections: sections('My edited line'), customFlow: [0], targetKey: 'A' })
    await waitFor(() => expect(sheetText()).toContain('My edited line'))
    expect(scrapeApi).not.toHaveBeenCalled()

    fireEvent.click(await screen.findByRole('button', { name: 'Update chart' }))
    const dialog = await screen.findByRole('dialog', { name: 'Update this chart?' })
    expect(scrapeApi).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Update chart' }))

    await waitFor(() => expect(sheetText()).toContain('New morning line'))
    expect(currentItem()).toMatchObject({ targetKey: 'A', customSections: undefined })
    await waitFor(() => expect(updateButton()).toBeNull())
  })

  it('keeps edits and says so when Update chart fails', async () => {
    vi.mocked(scrapeApi).mockRejectedValue(new Error('down'))
    open({ customSections: sections('My edited line') })
    fireEvent.click(await screen.findByRole('button', { name: 'Update chart' }))
    const dialog = await screen.findByRole('dialog', { name: 'Update this chart?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Update chart' }))

    expect(
      await screen.findAllByText('Couldn\u2019t update the chart. Your copy is unchanged.'),
    ).not.toHaveLength(0)
    expect(sheetText()).toContain('My edited line')
    expect(currentItem().customSections).toBeDefined()
  })
})
