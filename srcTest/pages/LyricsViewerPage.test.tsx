// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach, beforeAll } from 'vitest'
import { act, render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import LyricsViewerPage from '../../src/pages/LyricsViewerPage'
import * as recentLyricsStore from '../../src/lib/recentLyricsStore'
import * as api from '../../src/lib/api'
import type { GetSharedLyricsResult } from '../../src/lib/api'
import { subscribeSharedLyrics } from '../../src/lib/lyricsLive'

vi.mock('../../src/lib/api', async () => {
  const actual = await vi.importActual('../../src/lib/api')
  return {
    ...actual,
    getSharedLyricsApi: vi.fn(),
  }
})

vi.mock('../../src/lib/lyricsLive', () => ({
  subscribeSharedLyrics: vi.fn(() => vi.fn()),
}))

beforeAll(() => {
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
})

afterEach(() => {
  cleanup()
})

const mockLyricsData: GetSharedLyricsResult = {
  id: 'pub-123',
  expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
  lyrics: {
    v: 1,
    name: 'Sunday Morning Set',
    songs: [
      {
        entryId: 'entry-song-1',
        title: 'Way Maker',
        sections: [
          { label: 'Verse 1', lines: ['You are here moving in our midst', 'I worship You'] },
          { label: 'Chorus', lines: ['Way maker miracle worker'] },
        ],
      },
      {
        entryId: 'entry-song-2',
        title: 'Goodness of God',
        sections: [
          { label: 'Intro', lines: [] },
          { label: 'Verse 1', lines: ['I love You Lord'] },
        ],
      },
      {
        entryId: 'entry-song-3',
        title: 'Empty Song',
        sections: [],
      },
    ],
  },
}

const newSong = {
  entryId: 'entry-song-4',
  title: 'New Song',
  sections: [{ label: 'Verse 1', lines: ['New lyrics'] }],
}
const anotherNewSong = {
  entryId: 'entry-song-5',
  title: 'Another New Song',
  sections: [{ label: 'Verse 1', lines: ['More lyrics'] }],
}

function withExtraSongs(
  songs: Array<{ entryId: string; title: string; sections: { label: string; lines: string[] }[] }>,
): GetSharedLyricsResult {
  return {
    ...mockLyricsData,
    lyrics: {
      ...mockLyricsData.lyrics,
      songs: [...mockLyricsData.lyrics.songs, ...songs],
    },
  }
}

function renderViewer(shortId = 'pub-123') {
  return render(
    <MemoryRouter initialEntries={[`/lyrics/${shortId}`]}>
      <Routes>
        <Route path="/lyrics/:shortId" element={<LyricsViewerPage />} />
        <Route path="/" element={<div>Home Page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

async function triggerLyricsUpdate(rev = 'rev-2') {
  await waitFor(() => expect(subscribeSharedLyrics).toHaveBeenCalled())
  const onUpdate = vi.mocked(subscribeSharedLyrics).mock.calls.at(-1)?.[1].onUpdate
  expect(onUpdate).toBeTruthy()
  await act(async () => {
    // The first snapshot only records the revision; the second one is a real change.
    onUpdate?.({ rev: 'rev-1', currentEntryId: null })
    onUpdate?.({ rev, currentEntryId: null })
    await Promise.resolve()
  })
}

describe('LyricsViewerPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loads from the server when this browser cannot store anything', async () => {
    vi.spyOn(recentLyricsStore, 'getCachedSharedLyrics').mockRejectedValue(new Error('no storage'))
    vi.mocked(api.getSharedLyricsApi).mockResolvedValue(mockLyricsData)
    render(
      <MemoryRouter initialEntries={['/lyrics/pub-123']}>
        <Routes>
          <Route path="/lyrics/:shortId" element={<LyricsViewerPage />} />
        </Routes>
      </MemoryRouter>,
    )
    expect((await screen.findAllByText('Way Maker')).length).toBeGreaterThan(0)
    vi.mocked(recentLyricsStore.getCachedSharedLyrics).mockRestore()
  })

  it('renders loading state initially', () => {
    vi.mocked(api.getSharedLyricsApi).mockReturnValue(new Promise(() => {}))
    renderViewer()
    expect(screen.getByText(/Loading lyrics…/i)).toBeTruthy()
  })

  it('renders missing state on 404 NOT_FOUND error', async () => {
    vi.mocked(api.getSharedLyricsApi).mockRejectedValue(
      new api.ShareApiError('Not found', 'NOT_FOUND', 404),
    )
    renderViewer()
    await waitFor(() => {
      expect(screen.getByText(/Lyrics link not found/i)).toBeTruthy()
    })
  })

  it('renders expired state on 410 EXPIRED error', async () => {
    vi.mocked(api.getSharedLyricsApi).mockRejectedValue(
      new api.ShareApiError('Link expired', 'EXPIRED', 410),
    )
    renderViewer()
    await waitFor(() => {
      expect(screen.getByText(/This lyrics link has expired/i)).toBeTruthy()
    })
  })

  it('renders retryable error and retries on button click', async () => {
    vi.mocked(api.getSharedLyricsApi)
      .mockRejectedValueOnce(new Error('Network offline'))
      .mockResolvedValueOnce(mockLyricsData)

    renderViewer()

    await waitFor(() => {
      expect(screen.getByText(/Could not load lyrics/i)).toBeTruthy()
      expect(screen.getByText(/Network offline/i)).toBeTruthy()
    })

    const retryBtn = screen.getByRole('button', { name: /Try again/i })
    fireEvent.click(retryBtn)

    await waitFor(() => {
      expect(screen.getByText('Sunday Morning Set')).toBeTruthy()
    })
  })

  it('renders set name, song tabs, and lyrics in single column format', async () => {
    vi.mocked(api.getSharedLyricsApi).mockResolvedValue(mockLyricsData)
    renderViewer()

    await waitFor(() => {
      expect(screen.getByText('Sunday Morning Set')).toBeTruthy()
    })

    // Song tabs
    const tabs = screen.getAllByRole('tab')
    expect(tabs).toHaveLength(3)
    expect(tabs[0].textContent).toContain('Way Maker')
    expect(tabs[1].textContent).toContain('Goodness of God')
    expect(tabs[2].textContent).toContain('Empty Song')

    // Initial selected song is the first one
    expect(tabs[0].getAttribute('aria-selected')).toBe('true')
    expect(tabs[1].getAttribute('aria-selected')).toBe('false')

    // Lyrics content for first song
    expect(screen.getByRole('heading', { level: 2, name: 'Way Maker' })).toBeTruthy()
    expect(within(screen.getByRole('tabpanel')).getByText('[Verse 1]')).toBeTruthy()
    expect(screen.getByText('You are here moving in our midst')).toBeTruthy()
    expect(screen.getByText('Way maker miracle worker')).toBeTruthy()

    // Switch to second song
    fireEvent.click(tabs[1])
    expect(tabs[1].getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('heading', { level: 2, name: 'Goodness of God' })).toBeTruthy()
    expect(screen.getByText('[Intro]')).toBeTruthy()
    expect(screen.getByText('Instrumental')).toBeTruthy()
    expect(screen.getByText('I love You Lord')).toBeTruthy()

    // Switch to third song (empty lyrics state)
    fireEvent.click(tabs[2])
    expect(screen.getByText(/No lyrics available for this song/i)).toBeTruthy()
  })

  it('supports keyboard navigation across song tabs', async () => {
    vi.mocked(api.getSharedLyricsApi).mockResolvedValue(mockLyricsData)
    renderViewer()

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2, name: 'Way Maker' })).toBeTruthy()
    })

    const tabs = screen.getAllByRole('tab')
    // ArrowRight moves to next song
    fireEvent.keyDown(tabs[0], { key: 'ArrowRight' })
    expect(tabs[1].getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('heading', { level: 2, name: 'Goodness of God' })).toBeTruthy()

    // ArrowLeft moves back
    fireEvent.keyDown(tabs[1], { key: 'ArrowLeft' })
    expect(tabs[0].getAttribute('aria-selected')).toBe('true')
  })

  it('refreshes data when returning to the browser tab', async () => {
    vi.mocked(api.getSharedLyricsApi).mockResolvedValue(mockLyricsData)
    renderViewer()

    await waitFor(() => {
      expect(screen.getByText('Sunday Morning Set')).toBeTruthy()
    })

    expect(api.getSharedLyricsApi).toHaveBeenCalledTimes(1)

    // Simulate tab visibility change
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    })
    fireEvent(document, new Event('visibilitychange'))

    expect(api.getSharedLyricsApi).toHaveBeenCalledTimes(2)
  })

  it('renders instantly from local cache and saves to recent store', async () => {
    const { saveRecentSharedLyrics, getRecentSharedLyrics, clearRecentSharedLyrics } =
      await import('../../src/lib/recentLyricsStore')
    await clearRecentSharedLyrics()
    await saveRecentSharedLyrics('pub-cached', mockLyricsData.lyrics, mockLyricsData.expiresAt)

    // Api takes long time to respond
    vi.mocked(api.getSharedLyricsApi).mockReturnValue(new Promise(() => {}))

    renderViewer('pub-cached')

    // Renders cached data immediately without waiting for API
    await waitFor(() => {
      expect(screen.getByText('Sunday Morning Set')).toBeTruthy()
      expect(screen.getByRole('heading', { level: 2, name: 'Way Maker' })).toBeTruthy()
    })

    const recents = await getRecentSharedLyrics()
    expect(recents.some((r) => r.id === 'pub-cached')).toBe(true)
  })

  it('renders dark mode / light mode toggle button next to refresh and toggles theme', async () => {
    vi.mocked(api.getSharedLyricsApi).mockResolvedValue(mockLyricsData)
    renderViewer()

    await waitFor(() => {
      expect(screen.getByText('Sunday Morning Set')).toBeTruthy()
    })

    const refreshButton = screen.getByRole('button', { name: /refresh/i })
    expect(refreshButton).toBeTruthy()

    const themeButton = screen.getByRole('button', { name: /switch to (light|dark) mode/i })
    expect(themeButton).toBeTruthy()

    // Verify button is sibling of refresh in the same header control group
    expect(refreshButton.parentElement).toBe(themeButton.parentElement)

    const initialLabel = themeButton.getAttribute('aria-label')
    fireEvent.click(themeButton)
    expect(themeButton.getAttribute('aria-label')).not.toBe(initialLabel)
  })

  it('shows a notice when a new song arrives, and Show opens it', async () => {
    vi.mocked(api.getSharedLyricsApi)
      .mockResolvedValueOnce(mockLyricsData)
      .mockResolvedValueOnce(withExtraSongs([newSong]))

    renderViewer()
    await waitFor(() => {
      expect(screen.getByText('Sunday Morning Set')).toBeTruthy()
    })
    expect(screen.getByRole('status').textContent).toBe('')

    await triggerLyricsUpdate()

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe('Added “New Song”')
    })

    fireEvent.click(screen.getByRole('button', { name: 'Show' }))

    expect(screen.getByRole('tab', { name: /New Song/ }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('summarises several new songs without a Show action', async () => {
    vi.mocked(api.getSharedLyricsApi)
      .mockResolvedValueOnce(mockLyricsData)
      .mockResolvedValueOnce(withExtraSongs([newSong, anotherNewSong]))

    renderViewer()
    await waitFor(() => {
      expect(screen.getByText('Sunday Morning Set')).toBeTruthy()
    })

    await triggerLyricsUpdate()

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe('Added 2 songs')
    })
    expect(screen.queryByRole('button', { name: 'Show' })).toBeNull()
  })

  it('does not show a notice when the refreshed payload is unchanged', async () => {
    vi.mocked(api.getSharedLyricsApi).mockResolvedValue(mockLyricsData)

    renderViewer()
    await waitFor(() => {
      expect(screen.getByText('Sunday Morning Set')).toBeTruthy()
    })

    await triggerLyricsUpdate()

    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('does not refetch when only the current song changes', async () => {
    vi.mocked(api.getSharedLyricsApi).mockResolvedValue(mockLyricsData)

    renderViewer()
    await waitFor(() => {
      expect(screen.getByText('Sunday Morning Set')).toBeTruthy()
    })
    expect(api.getSharedLyricsApi).toHaveBeenCalledTimes(1)

    const onUpdate = vi.mocked(subscribeSharedLyrics).mock.calls.at(-1)?.[1].onUpdate
    await act(async () => {
      onUpdate?.({ rev: 'rev-1', currentEntryId: null })
      onUpdate?.({ rev: 'rev-1', currentEntryId: 'entry-song-2' })
      await Promise.resolve()
    })

    expect(api.getSharedLyricsApi).toHaveBeenCalledTimes(1)
  })

  it('keeps loaded lyrics visible when a background or manual refresh fails transiently', async () => {
    vi.mocked(api.getSharedLyricsApi)
      .mockResolvedValueOnce(mockLyricsData)
      .mockRejectedValueOnce(new Error('Network offline'))

    renderViewer()
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2, name: 'Way Maker' })).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: /refresh/i }))

    await waitFor(() => {
      expect(api.getSharedLyricsApi).toHaveBeenCalledTimes(2)
    })
    expect(screen.getByRole('heading', { level: 2, name: 'Way Maker' })).toBeTruthy()
    expect(screen.queryByText(/Could not load lyrics/i)).toBeNull()
  })

  it('uses the set name in the page title once loaded', async () => {
    vi.mocked(api.getSharedLyricsApi).mockResolvedValue(mockLyricsData)
    renderViewer()

    await waitFor(() => {
      expect(screen.getByText('Sunday Morning Set')).toBeTruthy()
    })
    expect(document.title).toBe('Shared Lyrics · Sunday Morning Set')
  })
})

describe('LyricsViewerPage swipe', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    vi.spyOn(recentLyricsStore, 'getCachedSharedLyrics').mockResolvedValue(undefined)
    vi.mocked(api.getSharedLyricsApi).mockResolvedValue(mockLyricsData)
  })

  function swipe(dx: number, dy = 0, pointerType = 'touch') {
    const target = screen.getByRole('tabpanel')
    const at = (x: number, y: number) => ({
      pointerId: 1,
      pointerType,
      isPrimary: true,
      clientX: x,
      clientY: y,
    })
    fireEvent.pointerDown(target, at(500, 300))
    fireEvent.pointerMove(target, at(500 + dx / 2, 300 + dy / 2))
    fireEvent.pointerUp(target, at(500 + dx, 300 + dy))
  }

  const selectedTab = () => screen.getByRole('tab', { selected: true }).textContent

  async function openPage() {
    renderViewer()
    await screen.findByRole('tabpanel')
  }

  it('moves to the next and previous song with a sideways swipe', async () => {
    await openPage()

    swipe(-600)
    await waitFor(() => expect(selectedTab()).toContain('Goodness of God'))

    swipe(600)
    await waitFor(() => expect(selectedTab()).toContain('Way Maker'))
  })

  it('stays on the song for a vertical scroll, a mouse drag or a swipe past the first', async () => {
    await openPage()

    swipe(-600, 700)
    swipe(-600, 0, 'mouse')
    swipe(600)
    await act(() => new Promise((resolve) => setTimeout(resolve, 500)))

    expect(selectedTab()).toContain('Way Maker')
  })

  it('lays the neighbouring song out beside the current one, hidden from screen readers', async () => {
    await openPage()

    const neighbour = screen.getByText('Goodness of God', { selector: 'h2' }).parentElement
    expect(neighbour?.getAttribute('aria-hidden')).toBe('true')
    expect(neighbour?.hasAttribute('inert')).toBe(true)
  })

  it('shows no edge arrows over the lyrics', async () => {
    await openPage()

    expect(screen.queryByRole('button', { name: /next song/i })).toBeNull()
    expect(localStorage.getItem('sets_swipe_hint_count')).toBeNull()
  })
})
