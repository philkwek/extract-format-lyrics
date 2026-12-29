// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, within, act } from '@testing-library/react'
import { useState } from 'react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import SessionPage from '../../src/pages/SessionPage'
import { ChromeVisibilityContext } from '../../src/lib/chromeVisibility'
import { sessionStore, type Session } from '../../src/lib/sessionStore'
import { simplifyApi } from '../../src/lib/api'
import { songCache } from '../../src/lib/songCache'
import { loadSetLinkPreview, savePreviewAsNew } from '../../src/lib/setLinkImport'
import { followLiveSet, type FollowHandlers } from '../../src/lib/liveFollow'

const shareMocks = vi.hoisted(() => ({
  getLyricsPublicationIdentity: vi.fn(async () => null),
  publishLyricsForSession: vi.fn(async () => ({
    id: 'pub-test',
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    shareUrl: 'https://example.test/lyrics/pub-test',
  })),
  ensureLyricsFresh: vi.fn(async () => ({ ok: true })),
}))

vi.mock('../../src/lib/lyricsPublishIdentity', async () => {
  const actual = await vi.importActual<typeof import('../../src/lib/lyricsPublishIdentity')>(
    '../../src/lib/lyricsPublishIdentity',
  )
  return {
    ...actual,
    getLyricsPublicationIdentity: shareMocks.getLyricsPublicationIdentity,
    publishLyricsForSession: shareMocks.publishLyricsForSession,
  }
})

vi.mock('../../src/lib/lyricsSync', () => ({ ensureLyricsFresh: shareMocks.ensureLyricsFresh }))

const fixtures = vi.hoisted(() => {
  const sections = [
    {
      type: 'Verse',
      label: 'Verse 1',
      lines: [
        { kind: 'lyric', text: 'You give life, You are love', chords: [{ chord: 'G', pos: 0 }] },
      ],
    },
  ]

  const song = {
    id: 'song-1',
    title: 'Great Are You Lord',
    artist: 'All Sons & Daughters',
    sourceUrl: 'https://example.test/great-are-you-lord',
    sourceSite: 'Demo',
    originalKey: 'G',
    sections,
    simplifiedSections: sections,
    simplifiedSource: 'algorithmic',
  }

  const session = {
    id: 'session-1',
    createdAt: 0,
    name: 'Sunday Set',
    songs: [
      {
        entryId: 'entry-1',
        url: song.sourceUrl,
        title: song.title,
        artist: song.artist,
      },
    ],
  }

  return { song, session }
})

vi.mock('../../src/lib/sessionStore', () => ({
  sessionPath: (s: { id: string; publicId?: string }) => `/session/${s.publicId ?? s.id}`,
  sessionStore: {
    getSession: vi.fn(async () => fixtures.session),
    markOpened: vi.fn(),
    updateSession: vi.fn(),
    reorderSongsInSession: vi.fn(),
    renameSession: vi.fn(),
    createSession: vi.fn(),
    createSetCopy: vi.fn(),
    dismissImportFailures: vi.fn(),
    findByImportedLinkId: vi.fn(),
    replaceSongsFromLink: vi.fn(),
  },
  makeEntryId: () => 'entry-2',
}))

vi.mock('../../src/lib/setLinkSync', () => ({
  ensureSetLinkFresh: vi.fn(async () => undefined),
}))

vi.mock('../../src/lib/liveShareSync', () => ({
  ensureLiveShareFresh: vi.fn(async () => undefined),
  getLiveShare: vi.fn(async () => null),
  subscribeLiveShare: vi.fn(() => () => {}),
  subscribeLiveShareStatus: vi.fn(() => () => {}),
}))

vi.mock('../../src/lib/liveFollow', () => ({
  followLiveSet: vi.fn(),
}))

vi.mock('../../src/lib/setLinkImport', async () => {
  const actual = await vi.importActual<typeof import('../../src/lib/setLinkImport')>(
    '../../src/lib/setLinkImport',
  )
  return {
    loadSetLinkPreview: vi.fn(),
    savePreviewAsNew: vi.fn(),
    diffLinkSnapshot: actual.diffLinkSnapshot,
  }
})

vi.mock('../../src/lib/songCache', () => ({
  songCache: {
    getSong: vi.fn(async () => fixtures.song),
    saveSong: vi.fn(async () => undefined),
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

afterEach(() => {
  cleanup()
  localStorage.clear()
})

function LocationProbe() {
  const loc = useLocation()
  return <output data-testid="loc">{loc.pathname}</output>
}

function NavProbe() {
  const navigate = useNavigate()
  return (
    <button type="button" onClick={() => navigate('/session/session-2')}>
      Open second set
    </button>
  )
}

function TestHarness() {
  const [chromeHidden, setChromeHidden] = useState(false)
  return (
    <ChromeVisibilityContext.Provider value={{ hidden: chromeHidden, setHidden: setChromeHidden }}>
      <MemoryRouter initialEntries={['/session/session-1']}>
        <Routes>
          <Route path="/session/:sessionId" element={<SessionPage />} />
        </Routes>
      </MemoryRouter>
      <output data-testid="chrome-hidden">{String(chromeHidden)}</output>
    </ChromeVisibilityContext.Provider>
  )
}

describe('SessionPage full screen mode', () => {
  let originalScrollTo: typeof window.scrollTo

  beforeEach(() => {
    originalScrollTo = window.scrollTo
    window.scrollTo = vi.fn()
  })

  afterEach(() => {
    window.scrollTo = originalScrollTo
    cleanup()
    localStorage.clear()
  })

  it('enters full screen, hides set management, and exits with the button', async () => {
    render(<TestHarness />)

    const fullScreenButton = await screen.findByRole('button', { name: /full screen/i })
    fireEvent.click(fullScreenButton)

    expect(screen.getByTestId('chrome-hidden').textContent).toBe('true')
    expect(screen.queryByRole('button', { name: /share chords/i })).toBeNull()
    expect(screen.queryByText('1 song in setlist')).toBeNull()
    expect(screen.getByRole('button', { name: /exit full screen/i })).toBeTruthy()
    expect(screen.queryByText('Original key')).toBeNull()
    expect(screen.getByRole('button', { name: /play ambient pad/i })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Fit screen' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Simplify' }))
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Simplified' })).toBeTruthy()
    })

    const customiseButton = screen.getByRole('button', {
      name: /customise song sheet display/i,
    })
    expect(customiseButton.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(customiseButton)
    expect(customiseButton.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('button', { name: 'Fit screen' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '4' })).toBeTruthy()

    fireEvent.click(customiseButton)
    expect(customiseButton.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('button', { name: 'Fit screen' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /exit full screen/i }))

    expect(screen.getByTestId('chrome-hidden').textContent).toBe('false')
    expect(screen.getByRole('button', { name: 'Share chords/lyrics' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add song' })).toBeTruthy()
  })

  it('puts the controls in the song tab row and the title at the top of the song', async () => {
    render(<TestHarness />)
    fireEvent.click(await screen.findByRole('button', { name: /full screen/i }))

    const tabList = screen.getByRole('tablist', { name: 'Songs in setlist' })
    const tabRow = tabList.parentElement as HTMLElement
    for (const name of [
      /exit full screen/i,
      /customise song sheet display/i,
      /play ambient pad/i,
    ]) {
      expect(tabRow.contains(screen.getByRole('button', { name }))).toBe(true)
    }

    const sheet = document.querySelector('[data-song-sheet]') as HTMLElement
    const title = screen.getByRole('heading', { name: 'Great Are You Lord' })
    expect(sheet.contains(title)).toBe(true)
    expect(screen.getAllByRole('heading', { name: 'Great Are You Lord' })).toHaveLength(1)
    expect(screen.getByText('All Sons & Daughters')).toBeTruthy()
    // No separate row for the name and controls any more.
    expect(sheet.closest('[data-sheet-page]')?.previousElementSibling).toBeNull()
  })

  it('stacks the controls under the tabs on a phone held upright', async () => {
    const originalMatchMedia = window.matchMedia
    window.matchMedia = ((query: string) => ({
      matches: query === '(max-width: 639px)',
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia
    try {
      render(<TestHarness />)
      fireEvent.click(await screen.findByRole('button', { name: /full screen/i }))

      const tabRow = screen.getByRole('tablist', { name: 'Songs in setlist' })
        .parentElement as HTMLElement
      expect(tabRow.className).toContain('grid')
      expect(tabRow.contains(screen.getByRole('button', { name: /exit full screen/i }))).toBe(true)
      expect(tabRow.contains(screen.getByRole('button', { name: /customise song sheet/i }))).toBe(
        true,
      )
      expect(screen.getByRole('heading', { name: 'Great Are You Lord' })).toBeTruthy()
    } finally {
      window.matchMedia = originalMatchMedia
    }
  })

  it('marks the one-row header compact on a phone turned sideways', async () => {
    const originalMatchMedia = window.matchMedia
    window.matchMedia = ((query: string) => ({
      matches: query.includes('pointer: coarse'),
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia
    try {
      render(<TestHarness />)
      fireEvent.click(await screen.findByRole('button', { name: /full screen/i }))
      const tabRow = screen.getByRole('tablist', { name: 'Songs in setlist' })
        .parentElement as HTMLElement
      expect(tabRow.classList.contains('fullscreen-compact-row')).toBe(true)
      expect(tabRow.className).not.toContain('grid')
    } finally {
      window.matchMedia = originalMatchMedia
    }
  })

  it('keeps one header row on a regular screen', async () => {
    render(<TestHarness />)
    fireEvent.click(await screen.findByRole('button', { name: /full screen/i }))
    const tabRow = screen.getByRole('tablist', { name: 'Songs in setlist' })
      .parentElement as HTMLElement
    expect(tabRow.className).not.toContain('grid')
  })

  it('groups set sharing behind one Share modal with both share options', async () => {
    render(<TestHarness />)

    fireEvent.click(await screen.findByRole('button', { name: 'Share chords/lyrics' }))

    expect(
      await screen.findByText('For other musicians to follow along your created set.'),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Copy' })).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Share live' }))
    expect(screen.getByRole('switch', { name: 'Share live' }).getAttribute('aria-checked')).toBe(
      'false',
    )

    const createLink = screen.getByRole('button', { name: 'Create link' }) as HTMLButtonElement
    await waitFor(() => expect(createLink.disabled).toBe(false))
    fireEvent.click(createLink)

    expect(await screen.findByRole('button', { name: 'Preview' })).toBeTruthy()
    expect(shareMocks.publishLyricsForSession).toHaveBeenCalled()
  })

  it('layers the lyrics preview over Share and returns to Share when closed', async () => {
    render(<TestHarness />)

    fireEvent.click(await screen.findByRole('button', { name: 'Share chords/lyrics' }))

    const createLink = screen.getByRole('button', { name: 'Create link' }) as HTMLButtonElement
    await waitFor(() => expect(createLink.disabled).toBe(false))
    fireEvent.click(createLink)
    fireEvent.click(await screen.findByRole('button', { name: 'Preview' }))

    expect(screen.getByRole('heading', { name: /\(Preview\) Sunday Set/ })).toBeTruthy()
    expect(screen.getByRole('heading', { name: /Share .*Sunday Set/ })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Close preview' }))

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: /\(Preview\) Sunday Set/ })).toBeNull()
    })
    expect(screen.getByRole('heading', { name: /Share .*Sunday Set/ })).toBeTruthy()
  })

  it('puts Add song first in the title bar, then Start presentation, before Share chords/lyrics', async () => {
    render(<TestHarness />)

    const addSong = await screen.findByRole('button', { name: 'Add song' })
    const present = screen.getByRole('button', { name: 'Start presentation' })
    const share = screen.getByRole('button', { name: 'Share chords/lyrics' })

    expect(addSong.compareDocumentPosition(present) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(present.compareDocumentPosition(share) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('Start presentation opens the presentation modal with its controls', async () => {
    render(<TestHarness />)

    fireEvent.click(await screen.findByRole('button', { name: 'Start presentation' }))

    expect(screen.getByRole('heading', { name: 'Start presentation mode for lyrics' })).toBeTruthy()
    expect(screen.getByText('Just like a PowerPoint presentation.')).toBeTruthy()
    expect(screen.getByText('Present on this device')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Open presenter window' })).toBeTruthy()
    expect(screen.getByText('Present from a different laptop')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeTruthy()
  })

  it('Add song opens the add song dialog', async () => {
    render(<TestHarness />)

    fireEvent.click(await screen.findByRole('button', { name: 'Add song' }))

    const heading = screen.getByRole('heading', { name: 'Add song' })
    expect(heading).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Search' })).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Paste links' })).toBeTruthy()
    expect(screen.queryByRole('tab', { name: 'Upload sheet' })).toBeNull()

    const dialog = heading.closest('[role="dialog"]') as HTMLElement
    expect(dialog).toBeTruthy()
    expect(within(dialog).queryByRole('button', { name: 'Arrange setlist' })).toBeNull()
  })

  it('does not show Arrange setlist with a single song', async () => {
    render(<TestHarness />)

    await screen.findByRole('button', { name: 'Add song' })

    expect(screen.queryByRole('button', { name: 'Arrange setlist' })).toBeNull()
  })

  it('asks before removing a song from the song tabs', async () => {
    const twoSongSession = {
      ...fixtures.session,
      songs: [
        { ...fixtures.session.songs[0], entryId: 'entry-a' },
        { ...fixtures.session.songs[0], entryId: 'entry-b', url: 'https://example.test/second' },
      ],
    }
    vi.mocked(sessionStore.getSession).mockResolvedValue(twoSongSession as never)
    vi.mocked(sessionStore.updateSession).mockClear()

    try {
      render(<TestHarness />)

      const removeButtons = await screen.findAllByRole('button', {
        name: 'Remove Great Are You Lord',
      })
      fireEvent.click(removeButtons[0])

      expect(await screen.findByRole('heading', { name: 'Remove this song?' })).toBeTruthy()
      expect(
        screen.getByText('"Great Are You Lord" will be removed from this setlist.'),
      ).toBeTruthy()
      expect(sessionStore.updateSession).not.toHaveBeenCalled()

      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      await waitFor(() => {
        expect(screen.queryByRole('heading', { name: 'Remove this song?' })).toBeNull()
      })
      expect(sessionStore.updateSession).not.toHaveBeenCalled()
    } finally {
      vi.mocked(sessionStore.getSession).mockImplementation(async () => fixtures.session as never)
    }
  })

  it('asks before removing a section instead of using the browser prompt', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm')
    vi.mocked(sessionStore.updateSession).mockClear()

    try {
      render(<TestHarness />)

      fireEvent.click(await screen.findByTitle('Delete Verse 1'))

      expect(await screen.findByRole('heading', { name: 'Remove this section?' })).toBeTruthy()
      expect(screen.getByText('"Verse 1" will be removed from this song.')).toBeTruthy()
      expect(confirmSpy).not.toHaveBeenCalled()

      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      await waitFor(() => {
        expect(screen.queryByRole('heading', { name: 'Remove this section?' })).toBeNull()
      })
      expect(sessionStore.updateSession).not.toHaveBeenCalled()
    } finally {
      confirmSpy.mockRestore()
    }
  })

  it('Arrange setlist on the song-tab row opens the drawer', async () => {
    const twoSongSession = {
      ...fixtures.session,
      songs: [
        {
          entryId: 'entry-a',
          url: 'https://example.test/broken',
        },
        { ...fixtures.session.songs[0], entryId: 'entry-b' },
      ],
    }
    vi.mocked(sessionStore.getSession).mockResolvedValue(twoSongSession as never)

    try {
      render(<TestHarness />)

      fireEvent.click(await screen.findByRole('button', { name: 'Arrange setlist' }))

      const arrangeHeading = await screen.findByRole('heading', { name: 'Arrange Setlist' })
      const arrangeDialog = arrangeHeading.closest('[role="dialog"]') as HTMLElement
      expect(arrangeDialog).toBeTruthy()

      fireEvent.click(within(arrangeDialog).getAllByRole('button', { name: 'Close' }).at(-1)!)

      await waitFor(() => {
        expect(screen.queryByRole('heading', { name: 'Arrange Setlist' })).toBeNull()
      })
    } finally {
      vi.mocked(sessionStore.getSession).mockImplementation(async () => fixtures.session as never)
    }
  })

  it('hides Arrange setlist in full screen', async () => {
    const twoSongSession = {
      ...fixtures.session,
      songs: [
        {
          entryId: 'entry-a',
          url: 'https://example.test/broken',
        },
        { ...fixtures.session.songs[0], entryId: 'entry-b' },
      ],
    }
    vi.mocked(sessionStore.getSession).mockResolvedValue(twoSongSession as never)

    try {
      render(<TestHarness />)

      await screen.findByRole('button', { name: 'Arrange setlist' })

      fireEvent.click(screen.getByRole('button', { name: /full screen/i }))

      await waitFor(() => {
        expect(screen.queryByRole('button', { name: 'Arrange setlist' })).toBeNull()
      })
    } finally {
      vi.mocked(sessionStore.getSession).mockImplementation(async () => fixtures.session as never)
    }
  })

  it('exits full screen with Escape', async () => {
    render(<TestHarness />)

    fireEvent.click(await screen.findByRole('button', { name: /full screen/i }))
    expect(screen.getByTestId('chrome-hidden').textContent).toBe('true')

    fireEvent.keyDown(window, { key: 'Escape' })

    await waitFor(() => {
      expect(screen.getByTestId('chrome-hidden').textContent).toBe('false')
    })
  })

  it('closes chord editing when entering full screen', async () => {
    render(<TestHarness />)

    expect(await screen.findByRole('button', { name: 'Edit chords' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Restore' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Edit chords' }))
    expect(screen.getByText(/Chord editing active/i)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Save edits' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Restore' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /full screen/i }))

    expect(screen.queryByText(/Chord editing active/i)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Edit chords' })).toBeNull()
  })

  it('saves two edits fired back-to-back in one save', async () => {
    vi.mocked(sessionStore.updateSession).mockClear()

    render(<TestHarness />)

    await screen.findAllByRole('button', { name: 'Transpose song' })
    const simplifyButton = screen.getByRole('button', { name: 'Simplify' })
    fireEvent.click(screen.getAllByRole('button', { name: 'Transpose song' })[0])
    act(() => {
      fireEvent.click(screen.getByRole('option', { name: /^A \(/ }))
      fireEvent.click(simplifyButton)
    })

    await waitFor(() => {
      expect(sessionStore.updateSession).toHaveBeenCalledTimes(2)
    })
    const saved = vi.mocked(sessionStore.updateSession).mock.calls.at(-1)![0]
    expect(saved.songs[0].targetKey).toBe('A')
    expect(saved.songs[0].simplified).toBe(true)
  })

  it('does not restart the simplify request when the song is edited', async () => {
    const pendingSong = {
      ...fixtures.song,
      simplifiedSections: undefined,
      simplifiedSource: undefined,
      simplificationPending: true,
      sourceSite: 'ultimate-guitar',
    }
    vi.mocked(songCache.getSong).mockResolvedValue(pendingSong as never)
    vi.mocked(simplifyApi).mockReset()
    vi.mocked(simplifyApi).mockReturnValue(new Promise(() => {}))

    try {
      render(<TestHarness />)

      await waitFor(() => {
        expect(simplifyApi).toHaveBeenCalledTimes(1)
      })
      fireEvent.click((await screen.findAllByRole('button', { name: 'Transpose song' }))[0])
      fireEvent.click(screen.getByRole('option', { name: /^A \(/ }))
      await waitFor(() => {
        expect(sessionStore.updateSession).toHaveBeenCalledTimes(1)
      })
      fireEvent.click((await screen.findAllByRole('button', { name: 'Transpose song' }))[0])
      fireEvent.click(screen.getByRole('option', { name: /^B \(/ }))
      await waitFor(() => {
        expect(sessionStore.updateSession).toHaveBeenCalledTimes(2)
      })

      expect(simplifyApi).toHaveBeenCalledTimes(1)
    } finally {
      vi.mocked(songCache.getSong).mockImplementation(async () => fixtures.song as never)
    }
  })
})

describe('SessionPage floating full screen button', () => {
  const originalGetBoundingClientRect = HTMLElement.prototype.getBoundingClientRect
  let header: HTMLElement

  function rect(bottom: number): DOMRect {
    return {
      top: bottom - 32,
      bottom,
      left: 0,
      right: 100,
      width: 100,
      height: 32,
      x: 0,
      y: bottom - 32,
    } as DOMRect
  }

  function setTriggerBottom(bottom: number) {
    const trigger = document.querySelector<HTMLElement>('[data-fullscreen-trigger]')
    expect(trigger).toBeTruthy()
    trigger!.getBoundingClientRect = () => rect(bottom)
  }

  async function scroll() {
    await act(async () => {
      window.dispatchEvent(new Event('scroll'))
      await new Promise((resolve) => window.requestAnimationFrame(() => resolve(null)))
    })
  }

  let originalScrollTo: typeof window.scrollTo
  let originalScrollY: number | undefined

  beforeEach(() => {
    HTMLElement.prototype.getBoundingClientRect = function () {
      return rect(200)
    }
    header = document.createElement('header')
    header.dataset.appHeader = ''
    header.getBoundingClientRect = () => rect(63)
    document.body.prepend(header)
    originalScrollTo = window.scrollTo
    originalScrollY = window.scrollY
    window.scrollTo = vi.fn()
  })

  afterEach(() => {
    HTMLElement.prototype.getBoundingClientRect = originalGetBoundingClientRect
    header.remove()
    window.scrollTo = originalScrollTo
    if (originalScrollY !== undefined) {
      Object.defineProperty(window, 'scrollY', { configurable: true, value: originalScrollY })
    } else {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      delete (window as any).scrollY
    }
    cleanup()
    localStorage.clear()
    vi.clearAllMocks()
  })

  it('hides while full screen', async () => {
    render(<TestHarness />)
    await screen.findByRole('button', { name: 'Go full screen' })
    expect(document.querySelector('[data-floating-fullscreen-trigger]')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Go full screen' }))
    expect(screen.getByTestId('chrome-hidden').textContent).toBe('true')
    expect(document.querySelector('[data-floating-fullscreen-trigger]')).toBeNull()
  })

  it('shows once the in-page button is under the header and hides when it returns', async () => {
    render(<TestHarness />)
    await screen.findByRole('button', { name: 'Go full screen' })
    expect(document.querySelector('[data-floating-fullscreen-trigger]')).toBeNull()

    setTriggerBottom(40)
    await scroll()
    await waitFor(() => {
      expect(document.querySelector('[data-floating-fullscreen-trigger]')).toBeTruthy()
    })

    setTriggerBottom(200)
    await scroll()
    await waitFor(() => {
      expect(document.querySelector('[data-floating-fullscreen-trigger]')).toBeNull()
    })
  })

  it('does not show when the button is below the viewport', async () => {
    render(<TestHarness />)
    await screen.findByRole('button', { name: 'Go full screen' })

    setTriggerBottom(900)
    await scroll()
    expect(document.querySelector('[data-floating-fullscreen-trigger]')).toBeNull()
  })

  it('enters full screen from the floating button', async () => {
    render(<TestHarness />)
    await screen.findByRole('button', { name: 'Go full screen' })

    setTriggerBottom(40)
    await scroll()
    await waitFor(() => {
      expect(document.querySelector('[data-floating-fullscreen-trigger]')).toBeTruthy()
    })

    fireEvent.click(document.querySelector('[data-floating-fullscreen-trigger]') as HTMLElement)
    expect(screen.getByTestId('chrome-hidden').textContent).toBe('true')
    expect(screen.getByRole('button', { name: /exit full screen/i })).toBeTruthy()
    expect(document.querySelector('[data-floating-fullscreen-trigger]')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /exit full screen/i }))
    expect(screen.getByTestId('chrome-hidden').textContent).toBe('false')
    expect(document.querySelector('[data-floating-fullscreen-trigger]')).toBeNull()
    await waitFor(() =>
      expect(document.activeElement).toBe(document.querySelector('[data-fullscreen-trigger]')),
    )
  })

  it('restores scroll position on exit and focuses trigger with preventScroll', async () => {
    // Track scrollTo calls
    const scrollToCalls: [number, number][] = []
    const scrollToImpl = vi.fn()
    scrollToImpl.mockImplementation((x: number, y: number) => {
      scrollToCalls.push([x, y])
    })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ;(window.scrollTo as any) = scrollToImpl

    // Spy on focus to verify preventScroll option
    const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus')

    render(<TestHarness />)
    await screen.findByRole('button', { name: 'Go full screen' })

    setTriggerBottom(40)
    await scroll()
    await waitFor(() => {
      expect(document.querySelector('[data-floating-fullscreen-trigger]')).toBeTruthy()
    })

    // Mock window.scrollY to return 800
    Object.defineProperty(window, 'scrollY', {
      configurable: true,
      get: () => 800,
    })

    // Enter full screen - this should save window.scrollY (800)
    fireEvent.click(document.querySelector('[data-floating-fullscreen-trigger]') as HTMLElement)
    expect(screen.getByTestId('chrome-hidden').textContent).toBe('true')

    // Exit full screen - this should call scrollTo
    fireEvent.click(screen.getByRole('button', { name: /exit full screen/i }))
    expect(screen.getByTestId('chrome-hidden').textContent).toBe('false')

    // Wait for the window.setTimeout to complete
    await waitFor(() => {
      expect(scrollToCalls).toEqual([[0, 800]])
    })

    // Verify scrollTo was called with correct arguments
    expect(scrollToCalls).toEqual([[0, 800]])

    // Verify focus was called with preventScroll: true
    const exitTrigger = document.querySelector<HTMLElement>('[data-fullscreen-trigger]')
    expect(exitTrigger?.focus).toHaveBeenCalledWith({ preventScroll: true })

    // Cleanup spies
    scrollToImpl.mockRestore()
    focusSpy.mockRestore()
  })

  it('uses the app header specifically and ignores a decorative header above it', async () => {
    render(<TestHarness />)
    await screen.findByRole('button', { name: 'Go full screen' })

    // Add a decorative header above the app header with different bottom
    const decorativeHeader = document.createElement('header')
    decorativeHeader.getBoundingClientRect = () => rect(200)
    document.body.prepend(decorativeHeader)

    // Set trigger bottom to 100 (between app header 63 and decorative header 200)
    try {
      setTriggerBottom(100)
      await scroll()

      // The floating button should NOT appear because app header bottom is 63
      // (trigger bottom 100 > 63 means trigger is visible)
      expect(document.querySelector('[data-floating-fullscreen-trigger]')).toBeNull()
    } finally {
      decorativeHeader.remove()
    }
  })
})

const PUBLIC_ID = 'abcdefghijklmnopqrstuv'

function renderAt(entry: string | { pathname: string; state: unknown }) {
  return render(
    <ChromeVisibilityContext.Provider value={{ hidden: false, setHidden: vi.fn() }}>
      <MemoryRouter initialEntries={[entry]}>
        <LocationProbe />
        <Routes>
          <Route path="/session/:sessionId" element={<SessionPage />} />
        </Routes>
      </MemoryRouter>
    </ChromeVisibilityContext.Provider>,
  )
}

describe('SessionPage set links', () => {
  const preview = {
    linkId: PUBLIC_ID,
    name: 'Shared Sunday',
    items: [
      {
        entryId: 'entry-1',
        url: fixtures.song.sourceUrl,
        title: fixtures.song.title,
        artist: fixtures.song.artist,
      },
    ],
    failures: [],
    snapshot: [{ entryId: 'entry-1' }],
  }
  const savedCopy = {
    ...fixtures.session,
    id: 'copy-1',
    publicId: 'copypublicidcopypublic1',
    importedFromLinkId: PUBLIC_ID,
  }

  beforeEach(() => {
    vi.mocked(sessionStore.getSession).mockReset()
    vi.mocked(sessionStore.getSession).mockImplementation(async () => fixtures.session as never)
    vi.mocked(sessionStore.updateSession).mockClear()
    vi.mocked(sessionStore.createSession).mockClear()
    vi.mocked(sessionStore.dismissImportFailures).mockClear()
    vi.mocked(loadSetLinkPreview).mockReset()
    vi.mocked(sessionStore.findByImportedLinkId).mockReset()
    vi.mocked(sessionStore.findByImportedLinkId).mockResolvedValue(null)
    vi.mocked(savePreviewAsNew).mockReset()
    vi.mocked(sessionStore.replaceSongsFromLink).mockReset()
    vi.mocked(songCache.getSong).mockResolvedValue(fixtures.song as never)
  })

  function mockLinkSessions(byId: Record<string, unknown>) {
    vi.mocked(sessionStore.getSession).mockImplementation(
      async (id: string) => (id === PUBLIC_ID ? null : (byId[id] ?? null)) as never,
    )
  }

  it('shows Session not found for an unknown non-link id', async () => {
    vi.mocked(sessionStore.getSession).mockResolvedValueOnce(null)
    renderAt('/session/nope')
    expect(await screen.findByText(/Session not found/)).toBeTruthy()
    expect(loadSetLinkPreview).not.toHaveBeenCalled()
  })

  it('opens a link as a preview without saving it', async () => {
    mockLinkSessions({})
    vi.mocked(loadSetLinkPreview).mockResolvedValueOnce({ kind: 'preview', preview } as never)

    renderAt(`/session/${PUBLIC_ID}`)

    expect(
      await screen.findByText('This is a shared set. Save to keep it on your device.'),
    ).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Shared Sunday' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Great Are You Lord' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Start presentation' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Share chords/lyrics' })).toBeNull()
    expect(sessionStore.updateSession).not.toHaveBeenCalled()
    expect(sessionStore.createSession).not.toHaveBeenCalled()
  })

  it('saves a preview as a new set and opens it', async () => {
    const saved = {
      ...fixtures.session,
      id: 'saved-1',
      publicId: 'savedpublicidsavedpub',
      name: 'Shared Sunday',
    }
    mockLinkSessions({ [saved.publicId]: saved })
    vi.mocked(loadSetLinkPreview).mockResolvedValueOnce({ kind: 'preview', preview } as never)
    vi.mocked(savePreviewAsNew).mockResolvedValueOnce(saved as never)

    renderAt(`/session/${PUBLIC_ID}`)
    fireEvent.click(await screen.findByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(screen.getByTestId('loc').textContent).toBe('/session/savedpublicidsavedpub'),
    )
    expect(savePreviewAsNew).toHaveBeenCalledWith(preview, true)
    expect(await screen.findByText(/Saved to your sets as/)).toBeTruthy()
    expect(screen.getByText(/“Shared Sunday”/)).toBeTruthy()
  })

  it('asks to save the preview before an edit and does not save the edit', async () => {
    mockLinkSessions({})
    vi.mocked(loadSetLinkPreview).mockResolvedValueOnce({ kind: 'preview', preview } as never)

    renderAt(`/session/${PUBLIC_ID}`)
    await screen.findByText('This is a shared set. Save to keep it on your device.')
    fireEvent.click((await screen.findAllByRole('button', { name: 'Transpose song' }))[0])
    fireEvent.click(screen.getByRole('option', { name: /^A \(/ }))

    expect(await screen.findByText('Save to your sets?')).toBeTruthy()
    expect(sessionStore.updateSession).not.toHaveBeenCalled()
  })

  it('updates the saved copy from the preview after confirmation', async () => {
    const copy = {
      ...savedCopy,
      linkSnapshot: [{ entryId: 'entry-1', targetKey: 'G' }, { entryId: 'entry-2' }],
    }
    const changedPreview = {
      ...preview,
      items: [
        preview.items[0],
        { entryId: 'entry-2', url: 'https://example.test/second', title: 'Second Song' },
        { entryId: 'entry-3', url: 'https://example.test/third', title: 'Third Song' },
      ],
      snapshot: [
        { entryId: 'entry-1', targetKey: 'A' },
        { entryId: 'entry-2' },
        { entryId: 'entry-3' },
      ],
    }
    mockLinkSessions({ [copy.publicId]: copy })
    vi.mocked(loadSetLinkPreview).mockResolvedValueOnce({
      kind: 'preview',
      preview: changedPreview,
    } as never)
    vi.mocked(sessionStore.findByImportedLinkId).mockResolvedValueOnce(copy as never)
    vi.mocked(sessionStore.replaceSongsFromLink).mockResolvedValueOnce(copy as never)

    renderAt(`/session/${PUBLIC_ID}`)

    expect(await screen.findByText('You saved a copy of this set before.')).toBeTruthy()
    expect(screen.getByText('Since you saved it: 1 song added, 1 key changed.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Save as new' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Open my copy' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Update my copy' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Update' }))

    await waitFor(() =>
      expect(screen.getByTestId('loc').textContent).toBe(`/session/${copy.publicId}`),
    )
    expect(sessionStore.replaceSongsFromLink).toHaveBeenCalledWith(
      'copy-1',
      changedPreview.items,
      changedPreview.snapshot,
      changedPreview.failures,
    )
    expect(await screen.findByText(/Your copy now matches the shared set/)).toBeTruthy()
  })

  it('saves as a plain set when a copy is already saved', async () => {
    const saved = { ...fixtures.session, id: 'saved-2', publicId: 'savedpublicidsavedpu2' }
    mockLinkSessions({ [savedCopy.publicId]: savedCopy, [saved.publicId]: saved })
    vi.mocked(loadSetLinkPreview).mockResolvedValueOnce({ kind: 'preview', preview } as never)
    vi.mocked(sessionStore.findByImportedLinkId).mockResolvedValueOnce(savedCopy as never)
    vi.mocked(savePreviewAsNew).mockResolvedValueOnce(saved as never)

    renderAt(`/session/${PUBLIC_ID}`)
    fireEvent.click(await screen.findByRole('button', { name: 'Save as new' }))

    await waitFor(() => expect(savePreviewAsNew).toHaveBeenCalledWith(preview, false))
  })

  it('tells the person when saving the preview fails', async () => {
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockLinkSessions({})
    vi.mocked(loadSetLinkPreview).mockResolvedValueOnce({ kind: 'preview', preview } as never)
    vi.mocked(savePreviewAsNew).mockRejectedValueOnce(new Error('quota'))

    renderAt(`/session/${PUBLIC_ID}`)
    fireEvent.click(await screen.findByRole('button', { name: 'Save' }))

    expect(await screen.findAllByText('Couldn’t save the set. Try again.')).not.toHaveLength(0)
    expect(screen.getByTestId('loc').textContent).toBe(`/session/${PUBLIC_ID}`)
    logError.mockRestore()
  })

  it('tells the person when the saved copy is gone', async () => {
    mockLinkSessions({})
    vi.mocked(loadSetLinkPreview).mockResolvedValueOnce({ kind: 'preview', preview } as never)
    vi.mocked(sessionStore.findByImportedLinkId).mockResolvedValueOnce(savedCopy as never)
    vi.mocked(sessionStore.replaceSongsFromLink).mockResolvedValueOnce(null)

    renderAt(`/session/${PUBLIC_ID}`)
    fireEvent.click(await screen.findByRole('button', { name: 'Update my copy' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Update' }))

    expect(
      await screen.findAllByText('Couldn’t find your saved copy. Use Save as new instead.'),
    ).not.toHaveLength(0)
  })

  it('saves as new only once on a double tap', async () => {
    mockLinkSessions({ [savedCopy.publicId]: savedCopy })
    vi.mocked(loadSetLinkPreview).mockResolvedValueOnce({ kind: 'preview', preview } as never)
    vi.mocked(sessionStore.findByImportedLinkId).mockResolvedValueOnce(savedCopy as never)
    vi.mocked(savePreviewAsNew).mockReturnValueOnce(new Promise(() => {}))

    renderAt(`/session/${PUBLIC_ID}`)
    const button = await screen.findByRole('button', { name: 'Save as new' })
    fireEvent.click(button)
    fireEvent.click(await screen.findByRole('button', { name: 'Save as new', busy: true }))

    expect(savePreviewAsNew).toHaveBeenCalledTimes(1)
  })

  it('opens the saved copy from the preview banner', async () => {
    mockLinkSessions({ [savedCopy.publicId]: savedCopy })
    vi.mocked(loadSetLinkPreview).mockResolvedValueOnce({ kind: 'preview', preview } as never)
    vi.mocked(sessionStore.findByImportedLinkId).mockResolvedValueOnce(savedCopy as never)

    renderAt(`/session/${PUBLIC_ID}`)
    fireEvent.click(await screen.findByRole('button', { name: 'Open my copy' }))

    await waitFor(() =>
      expect(screen.getByTestId('loc').textContent).toBe(`/session/${savedCopy.publicId}`),
    )
  })

  it('names what it compared when nothing was added, removed or re-keyed', async () => {
    const copy = { ...savedCopy, linkSnapshot: preview.snapshot }
    mockLinkSessions({ [copy.publicId]: copy })
    vi.mocked(loadSetLinkPreview).mockResolvedValueOnce({ kind: 'preview', preview } as never)
    vi.mocked(sessionStore.findByImportedLinkId).mockResolvedValueOnce(copy as never)

    renderAt(`/session/${PUBLIC_ID}`)

    expect(await screen.findByText('No songs added, removed or re-keyed.')).toBeTruthy()
  })

  it('does not show a change line for a saved copy without a snapshot', async () => {
    mockLinkSessions({ [savedCopy.publicId]: savedCopy })
    vi.mocked(loadSetLinkPreview).mockResolvedValueOnce({ kind: 'preview', preview } as never)
    vi.mocked(sessionStore.findByImportedLinkId).mockResolvedValueOnce(savedCopy as never)

    renderAt(`/session/${PUBLIC_ID}`)

    expect(await screen.findByText('You saved a copy of this set before.')).toBeTruthy()
    expect(screen.queryByText(/Since you saved it/)).toBeNull()
    expect(screen.queryByText(/re-keyed/)).toBeNull()
  })

  it('shows preview failures and dismisses them without saving that', async () => {
    mockLinkSessions({})
    vi.mocked(loadSetLinkPreview).mockResolvedValueOnce({
      kind: 'preview',
      preview: {
        ...preview,
        failures: [{ url: 'https://example.test/gone', reason: 'Page not found' }],
      },
    } as never)
    vi.mocked(sessionStore.dismissImportFailures).mockResolvedValueOnce(fixtures.session as never)

    renderAt(`/session/${PUBLIC_ID}`)
    expect(await screen.findByText(/This link couldn.t be added/)).toBeTruthy()
    expect(screen.getByText('https://example.test/gone')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))

    await waitFor(() => expect(screen.queryByText(/This link couldn.t be added/)).toBeNull())
    expect(sessionStore.dismissImportFailures).not.toHaveBeenCalled()
  })

  it('dismisses the failed links banner on a saved set and saves that', async () => {
    const withFailures = {
      ...fixtures.session,
      importFailures: [{ url: 'https://example.test/gone', reason: 'Page not found' }],
    }
    vi.mocked(sessionStore.getSession).mockResolvedValue(withFailures as never)
    vi.mocked(sessionStore.dismissImportFailures).mockResolvedValueOnce(fixtures.session as never)
    renderAt('/session/session-1')
    expect(await screen.findByText(/This link couldn.t be added/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    await waitFor(() => expect(screen.queryByText(/This link couldn.t be added/)).toBeNull())
    expect(sessionStore.dismissImportFailures).toHaveBeenCalledWith('session-1')
    vi.mocked(sessionStore.getSession).mockImplementation(async () => fixtures.session as never)
  })

  it('shows the empty card when no song in the link loads', async () => {
    mockLinkSessions({})
    vi.mocked(loadSetLinkPreview).mockResolvedValueOnce({ kind: 'empty' } as never)
    renderAt(`/session/${PUBLIC_ID}`)
    expect(await screen.findByText('None of the songs could be loaded')).toBeTruthy()
  })

  it('shows the missing card when the link is unavailable', async () => {
    mockLinkSessions({})
    vi.mocked(loadSetLinkPreview).mockResolvedValueOnce({ kind: 'missing' } as never)
    renderAt(`/session/${PUBLIC_ID}`)
    expect(await screen.findByText(/hasn.t synced yet/)).toBeTruthy()
  })

  it('falls back to a saved copy when the link cannot load', async () => {
    mockLinkSessions({ [savedCopy.publicId]: savedCopy })
    vi.spyOn(console, 'error').mockImplementationOnce(() => {})
    vi.mocked(loadSetLinkPreview).mockRejectedValueOnce(new Error('offline'))
    vi.mocked(sessionStore.findByImportedLinkId).mockResolvedValueOnce(savedCopy as never)

    renderAt(`/session/${PUBLIC_ID}`)

    await waitFor(() =>
      expect(screen.getByTestId('loc').textContent).toBe(`/session/${savedCopy.publicId}`),
    )
    expect(await screen.findByText('Couldn’t load the latest version')).toBeTruthy()
    expect(screen.getByText('Showing your saved copy of the shared set.')).toBeTruthy()
  })

  it('says the link expired when its saved copy opens instead', async () => {
    renderAt({
      pathname: '/session/session-1',
      state: { fromSetLink: { kind: 'expired', name: 'Sunday Set' } },
    })
    expect(await screen.findByText('This set link has expired')).toBeTruthy()
    expect(screen.getByText('Showing your saved copy of the shared set.')).toBeTruthy()
  })

  it('shows the banner from navigation state and dismisses it', async () => {
    renderAt({
      pathname: '/session/session-1',
      state: { fromSetLink: { kind: 'saved', name: 'Sunday Set' } },
    })
    expect(await screen.findByText(/Saved to your sets as “Sunday Set”/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    await waitFor(() => expect(screen.queryByText(/Saved to your sets as/)).toBeNull())
  })

  it('replaces a legacy id URL with the public id', async () => {
    vi.mocked(sessionStore.getSession).mockResolvedValue({
      ...fixtures.session,
      publicId: PUBLIC_ID,
    } as never)
    renderAt('/session/session-1')
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe(`/session/${PUBLIC_ID}`))
    vi.mocked(sessionStore.getSession).mockImplementation(async () => fixtures.session as never)
  })
})

describe('SessionPage following a live set', () => {
  const followed = { ...fixtures.session, liveSourceId: 'live-1' }
  const controller = { stop: vi.fn(), flushDeferred: vi.fn(), dropDeferred: vi.fn() }
  let handlers: FollowHandlers

  function setup(session: object = followed) {
    vi.mocked(sessionStore.getSession).mockResolvedValue(session as never)
    vi.mocked(sessionStore.updateSession).mockClear()
    vi.mocked(followLiveSet).mockImplementation((_session, h) => {
      handlers = h
      return controller
    })
    renderAt('/session/session-1')
  }

  afterEach(() => {
    vi.mocked(sessionStore.getSession).mockImplementation(async () => fixtures.session as never)
    vi.clearAllMocks()
  })

  it('shows the live banner with the live status and no switch', async () => {
    setup()
    expect(await screen.findByText(/Live set from host/)).toBeTruthy()
    expect(screen.getByText(/Editing makes your own copy/)).toBeTruthy()
    expect(screen.queryByText('Live')).toBeNull()
    expect(screen.getByRole('button', { name: 'Create a copy' })).toBeTruthy()
    expect(screen.queryByRole('switch')).toBeNull()
    await waitFor(() => expect(followLiveSet).toHaveBeenCalledTimes(1))
  })

  it('shows a Live set chip for a live set only', async () => {
    setup()
    expect(await screen.findByText('Live set')).toBeTruthy()
    cleanup()
    setup(fixtures.session)
    await screen.findByRole('button', { name: 'Add song' })
    expect(screen.queryByText('Live set')).toBeNull()
  })

  it('shows the status in words', async () => {
    setup()
    await waitFor(() => expect(followLiveSet).toHaveBeenCalled())
    act(() => handlers.onStatus('reconnecting'))
    expect(await screen.findByText(/^Reconnecting\u2026/)).toBeTruthy()
    expect(screen.getByText('Live set from host')).toBeTruthy()
    act(() => handlers.onStatus('expired'))
    expect(await screen.findByText('Live link expired')).toBeTruthy()
    expect(screen.getByText('Set no longer updating. Create your own copy to edit.')).toBeTruthy()
  })

  it('makes a copy from the banner button', async () => {
    setup()
    const copy = { ...fixtures.session, id: 'session-copy', name: 'Copy' }
    vi.mocked(sessionStore.createSetCopy).mockResolvedValue(copy as never)
    fireEvent.click(await screen.findByRole('button', { name: 'Create a copy' }))
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('/session/session-copy'))
    expect(sessionStore.createSetCopy).toHaveBeenCalledWith(followed)
  })

  it('does not show the banner for a set that is not live', async () => {
    setup(fixtures.session)
    await screen.findByRole('button', { name: 'Add song' })
    expect(screen.queryByText(/Live set from host/)).toBeNull()
  })

  it('announces the follow state in a live region without the button', async () => {
    setup()
    const title = await screen.findByText(/Live set from host/)
    const liveRegion = title.closest('[role="status"]')
    expect(liveRegion).toBeTruthy()
    expect(liveRegion?.contains(screen.getByRole('button', { name: 'Create a copy' }))).toBe(false)
  })

  it('asks before chord editing and makes a copy when confirmed', async () => {
    setup()
    const copy = { ...fixtures.session, id: 'session-copy', name: 'Copy' }
    vi.mocked(sessionStore.createSetCopy).mockResolvedValue(copy as never)
    fireEvent.click(await screen.findByRole('button', { name: 'Edit chords' }))
    expect(await screen.findByText('Make your own copy?')).toBeTruthy()
    expect(screen.queryByText(/Chord editing active/i)).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Make a copy' }))

    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('/session/session-copy'))
    expect(sessionStore.createSetCopy).toHaveBeenCalledWith(followed)
    expect(sessionStore.updateSession).not.toHaveBeenCalled()
    expect(controller.dropDeferred).toHaveBeenCalled()
  })

  it('leaves the host key in place when Cancel is chosen', async () => {
    setup()
    const trigger = (await screen.findAllByRole('button', { name: 'Transpose song' }))[0]
    const hostKey = trigger.textContent
    fireEvent.click(trigger)
    fireEvent.click(screen.getByRole('option', { name: /^A \(/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getAllByRole('button', { name: 'Transpose song' })[0].textContent).toBe(hostKey)
    expect(sessionStore.updateSession).not.toHaveBeenCalled()
    expect(sessionStore.createSetCopy).not.toHaveBeenCalled()
    expect(controller.flushDeferred).toHaveBeenCalled()
  })

  it('does not ask for columns or font size', async () => {
    setup()
    await screen.findByText(/Live set from host/)
    fireEvent.click(screen.getByRole('button', { name: '2' }))
    fireEvent.click(screen.getByRole('button', { name: 'Increase song font size' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('shows a set that already ended without connecting', async () => {
    setup({ ...followed, liveEnded: 'stopped' })
    expect(await screen.findByText('Live set ended by host')).toBeTruthy()
    expect(followLiveSet).not.toHaveBeenCalled()
  })

  it('still asks before edits when the host stops sharing', async () => {
    setup()
    await waitFor(() => expect(followLiveSet).toHaveBeenCalled())
    act(() => handlers.onStatus('stopped'))

    expect(await screen.findByText('Live set ended by host')).toBeTruthy()
    expect(screen.getByText('Live set ended')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Edit chords' }))
    expect(await screen.findByText('Make your own copy?')).toBeTruthy()
  })
})

describe('SessionPage removed-by-host songs', () => {
  const followed = { ...fixtures.session, liveSourceId: 'live-1' }
  const controller = { stop: vi.fn(), flushDeferred: vi.fn(), dropDeferred: vi.fn() }
  let handlers: FollowHandlers

  function renderNavigable() {
    return render(
      <ChromeVisibilityContext.Provider value={{ hidden: false, setHidden: vi.fn() }}>
        <MemoryRouter initialEntries={['/session/session-1']}>
          <NavProbe />
          <Routes>
            <Route path="/session/:sessionId" element={<SessionPage />} />
          </Routes>
        </MemoryRouter>
      </ChromeVisibilityContext.Provider>,
    )
  }

  function mockFollow(session: object) {
    vi.mocked(sessionStore.getSession).mockResolvedValue(session as never)
    vi.mocked(followLiveSet).mockImplementation((_session, h) => {
      handlers = h
      return controller
    })
  }

  afterEach(() => {
    vi.mocked(sessionStore.getSession).mockImplementation(async () => fixtures.session as never)
    vi.clearAllMocks()
  })

  it('clears a removed-by-host song when the set id changes', async () => {
    const second = {
      ...fixtures.session,
      id: 'session-2',
      name: 'Second Set',
      songs: [
        {
          entryId: 'entry-s2',
          url: 'https://example.test/second',
          title: 'Second Song',
        },
      ],
    }
    vi.mocked(sessionStore.getSession).mockImplementation(async (id: string) => {
      if (id === 'session-1') return followed as never
      if (id === 'session-2') return second as never
      return fixtures.session as never
    })
    vi.mocked(followLiveSet).mockImplementation((_session, h) => {
      handlers = h
      return controller
    })

    renderNavigable()
    await screen.findByText(/Live set from host/)
    await waitFor(() => expect(followLiveSet).toHaveBeenCalled())

    await act(async () => {
      handlers.onUpdate({ ...followed, songs: [] } as never)
    })
    await waitFor(() => expect(screen.getByText(/Removed by the host/)).toBeTruthy())

    fireEvent.click(screen.getByRole('button', { name: 'Open second set' }))
    await waitFor(() => expect(screen.queryByText(/Removed by the host/)).toBeNull())
    expect(screen.queryByText(/\(removed\)/)).toBeNull()
  })

  it('wraps tab arrow keys around the tabs actually shown', async () => {
    const threeSongs = {
      ...followed,
      songs: [
        { entryId: 'entry-a', url: 'https://example.test/a', title: 'Alpha' },
        { entryId: 'entry-b', url: 'https://example.test/b', title: 'Bravo' },
        { entryId: 'entry-c', url: 'https://example.test/c', title: 'Charlie' },
      ],
    }
    mockFollow(threeSongs)

    renderAt('/session/session-1')
    await screen.findByText(/Live set from host/)
    await waitFor(() => expect(followLiveSet).toHaveBeenCalled())

    await act(async () => {
      handlers.onUpdate({ ...threeSongs, songs: threeSongs.songs.slice(1) } as never)
    })
    await waitFor(() => expect(screen.getByText(/Removed by the host/)).toBeTruthy())

    const tabs = screen.getAllByRole('tab')
    expect(tabs).toHaveLength(3)
    fireEvent.keyDown(tabs[2], { key: 'ArrowRight' })

    await waitFor(() =>
      expect(screen.getAllByRole('tab')[0].getAttribute('aria-selected')).toBe('true'),
    )
    expect(screen.getAllByRole('tab')[0].textContent).toContain('(removed)')
    expect(screen.queryByText(/Removed by the host/)).toBeTruthy()
  })
})

describe('SessionPage host change notice', () => {
  const twoSongs = {
    ...fixtures.session,
    liveSourceId: 'live-1',
    songs: [
      { entryId: 'entry-a', url: 'https://example.test/a', title: 'Alpha' },
      { entryId: 'entry-b', url: 'https://example.test/b', title: 'Bravo' },
    ],
  }
  const controller = { stop: vi.fn(), flushDeferred: vi.fn(), dropDeferred: vi.fn() }
  let handlers: FollowHandlers

  const announced = (text: string) =>
    screen.getAllByRole('status').some((el) => el.textContent === `Host: ${text}`)

  async function open() {
    vi.mocked(sessionStore.getSession).mockResolvedValue(twoSongs as never)
    vi.mocked(followLiveSet).mockImplementation((_session, h) => {
      handlers = h
      return controller
    })
    renderAt('/session/session-1')
    await screen.findByText(/Live set from host/)
    await waitFor(() => expect(followLiveSet).toHaveBeenCalled())
  }

  afterEach(() => {
    vi.mocked(sessionStore.getSession).mockImplementation(async () => fixtures.session as never)
    vi.clearAllMocks()
  })

  it('says nothing when the set opens', async () => {
    await open()
    expect(screen.queryByText(/^Host:/)).toBeNull()
  })

  it('says what the host changed and opens that song on Show', async () => {
    await open()
    const songs = [twoSongs.songs[0], { ...twoSongs.songs[1], targetKey: 'A' }]
    await act(async () => handlers.onUpdate({ ...twoSongs, songs } as never))

    await waitFor(() => expect(announced('“Bravo” is now in A')).toBe(true))
    fireEvent.click(screen.getByRole('button', { name: 'Show' }))

    await waitFor(() =>
      expect(screen.getAllByRole('tab')[1].getAttribute('aria-selected')).toBe('true'),
    )
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Show' })).toBeNull())
    expect(announced('“Bravo” is now in A')).toBe(false)
  })

  it('adds a quick second change to the same notice', async () => {
    await open()
    const keyed = [twoSongs.songs[0], { ...twoSongs.songs[1], targetKey: 'A' }]
    await act(async () => handlers.onUpdate({ ...twoSongs, songs: keyed } as never))
    await act(async () => handlers.onUpdate({ ...twoSongs, name: 'Youth', songs: keyed } as never))

    await waitFor(() =>
      expect(announced('“Bravo” is now in A. Renamed the set to “Youth”')).toBe(true),
    )
  })

  it('closes on Dismiss', async () => {
    await open()
    await act(async () => handlers.onUpdate({ ...twoSongs, songs: [twoSongs.songs[0]] } as never))
    await waitFor(() => expect(announced('Removed “Bravo”')).toBe(true))
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    await waitFor(() => expect(announced('Removed “Bravo”')).toBe(false))
  })
})

describe('SessionPage sheet swipe', () => {
  const twoSongs = {
    ...fixtures.session,
    songs: [
      { ...fixtures.session.songs[0], entryId: 'entry-a' },
      { ...fixtures.session.songs[0], entryId: 'entry-b', url: 'https://example.test/second' },
    ],
  }

  afterEach(() => {
    vi.restoreAllMocks()
    vi.mocked(sessionStore.getSession).mockImplementation(async () => fixtures.session as never)
  })

  const songTabs = () =>
    within(screen.getByRole('tablist', { name: 'Songs in setlist' })).getAllByRole('tab')
  const currentSheet = () =>
    [...document.querySelectorAll('[data-song-sheet]')].find(
      (sheet) => !sheet.closest('[data-neighbour-sheet]'),
    )!

  function swipe(dx: number) {
    const at = (x: number) => ({
      pointerId: 1,
      pointerType: 'touch',
      isPrimary: true,
      clientX: x,
      clientY: 300,
    })
    const target = currentSheet()
    fireEvent.pointerDown(target, at(500))
    fireEvent.pointerMove(target, at(500 + dx / 2))
    fireEvent.pointerUp(target, at(500 + dx))
  }

  async function openSet() {
    vi.mocked(sessionStore.getSession).mockResolvedValue(twoSongs as never)
    render(<TestHarness />)
    await screen.findByRole('button', { name: 'Add song' })
    await waitFor(() => expect(currentSheet()).toBeTruthy())
  }

  it('changes song with a sideways swipe and opens it at the top', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    await openSet()

    swipe(-900)
    await waitFor(() => expect(songTabs()[1].getAttribute('aria-selected')).toBe('true'), {
      timeout: 4000,
    })
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'instant' })

    swipe(900)
    await waitFor(() => expect(songTabs()[0].getAttribute('aria-selected')).toBe('true'), {
      timeout: 4000,
    })
  })

  it('changes song with a swipe while chords are being edited', async () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    await openSet()
    fireEvent.click(screen.getByRole('button', { name: 'Edit chords' }))
    // The neighbour carries the same editing banner, so it doesn't jump on arrival.
    expect(document.querySelector('[data-neighbour-sheet]')?.textContent).toContain(
      'Chord editing active',
    )

    swipe(-900)
    await waitFor(() => expect(songTabs()[1].getAttribute('aria-selected')).toBe('true'), {
      timeout: 4000,
    })
    expect(screen.getByRole('button', { name: 'Save edits' })).toBeTruthy()
  })
})

describe('SessionPage undoable removals', () => {
  const twoSongs = {
    ...fixtures.session,
    songs: [
      { ...fixtures.session.songs[0], entryId: 'entry-a' },
      { ...fixtures.session.songs[0], entryId: 'entry-b', url: 'https://example.test/second' },
    ],
  }

  const sectionSong = {
    ...fixtures.song,
    sections: [
      {
        type: 'Verse',
        label: 'Verse 1',
        lines: [{ kind: 'lyric', text: 'First line', chords: [{ chord: 'G', pos: 0 }] }],
      },
      {
        type: 'Chorus',
        label: 'Chorus',
        lines: [{ kind: 'lyric', text: 'Second line', chords: [] }],
      },
      {
        type: 'Verse',
        label: 'Verse 2',
        lines: [{ kind: 'lyric', text: 'Third line', chords: [] }],
      },
    ],
    flow: [0, 1, 2, 1],
    simplifiedSections: [
      {
        type: 'Verse',
        label: 'Verse 1',
        lines: [{ kind: 'lyric', text: 'First line', chords: [{ chord: 'G', pos: 0 }] }],
      },
      {
        type: 'Chorus',
        label: 'Chorus',
        lines: [{ kind: 'lyric', text: 'Second line', chords: [] }],
      },
      {
        type: 'Verse',
        label: 'Verse 2',
        lines: [{ kind: 'lyric', text: 'Third line', chords: [] }],
      },
    ],
    simplifiedFlow: [0, 1, 2, 1],
  }

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.mocked(sessionStore.getSession).mockImplementation(async () => fixtures.session as never)
    vi.mocked(songCache.getSong).mockImplementation(async () => fixtures.song as never)
  })

  async function openTwoSongs() {
    vi.mocked(sessionStore.getSession).mockResolvedValue(twoSongs as never)
    vi.mocked(sessionStore.updateSession).mockClear()
    render(<TestHarness />)
    return screen.findAllByRole('button', { name: 'Remove Great Are You Lord' })
  }

  function songTabs() {
    return within(screen.getByRole('tablist', { name: 'Songs in setlist' })).getAllByRole('tab')
  }

  it('hides the song but writes nothing for 5 seconds', async () => {
    const removeButtons = await openTwoSongs()
    fireEvent.click(removeButtons[0])
    await screen.findByRole('heading', { name: 'Remove this song?' })

    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await act(async () => {})

    expect(songTabs()).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy()
    expect(sessionStore.updateSession).not.toHaveBeenCalled()
  })

  it('Undo brings the song back and never writes', async () => {
    const removeButtons = await openTwoSongs()
    fireEvent.click(removeButtons[0])
    await screen.findByRole('heading', { name: 'Remove this song?' })

    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await act(async () => {})
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await act(async () => {})

    expect(songTabs()).toHaveLength(2)

    await act(async () => {
      vi.advanceTimersByTime(10000)
    })
    expect(sessionStore.updateSession).not.toHaveBeenCalled()
  })

  it('commits after 5 seconds', async () => {
    const removeButtons = await openTwoSongs()
    fireEvent.click(removeButtons[0])
    await screen.findByRole('heading', { name: 'Remove this song?' })

    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await act(async () => {})
    expect(sessionStore.updateSession).not.toHaveBeenCalled()

    await act(async () => {
      vi.advanceTimersByTime(5000)
    })

    expect(sessionStore.updateSession).toHaveBeenCalled()
    const saved = vi.mocked(sessionStore.updateSession).mock.calls.at(-1)![0]
    expect(saved.songs.map((song) => song.entryId)).toEqual(['entry-b'])
  })

  it('keeps only one removal pending', async () => {
    const threeSongs = {
      ...twoSongs,
      songs: [
        ...twoSongs.songs,
        { ...twoSongs.songs[1], entryId: 'entry-c', url: 'https://example.test/third' },
      ],
    }
    vi.mocked(sessionStore.getSession).mockResolvedValue(threeSongs as never)
    vi.mocked(sessionStore.updateSession).mockClear()
    render(<TestHarness />)

    const removeButtons = await screen.findAllByRole('button', {
      name: 'Remove Great Are You Lord',
    })
    fireEvent.click(removeButtons[0])
    await screen.findByRole('heading', { name: 'Remove this song?' })

    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await act(async () => {})

    fireEvent.click(screen.getAllByRole('button', { name: 'Remove Great Are You Lord' })[0])
    await act(async () => {})
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await act(async () => {})

    // The first removal settles at once, the second owns the single undo window.
    expect(sessionStore.updateSession).toHaveBeenCalledTimes(1)
    expect(screen.getAllByRole('button', { name: 'Undo' })).toHaveLength(1)
    expect(songTabs()).toHaveLength(1)

    await act(async () => {
      vi.advanceTimersByTime(5000)
    })
    const saved = vi.mocked(sessionStore.updateSession).mock.calls.at(-1)![0]
    expect(saved.songs.map((song) => song.entryId)).toEqual(['entry-c'])
  })

  it('asks before removing a song from the Arrange drawer', async () => {
    await openTwoSongs()
    fireEvent.click(await screen.findByRole('button', { name: 'Arrange setlist' }))

    const arrangeHeading = await screen.findByRole('heading', { name: 'Arrange Setlist' })
    const drawer = arrangeHeading.closest('[role="dialog"]') as HTMLElement
    fireEvent.click(within(drawer).getAllByRole('button', { name: 'Remove Great Are You Lord' })[0])

    expect(await screen.findByRole('heading', { name: 'Remove this song?' })).toBeTruthy()
    expect(sessionStore.updateSession).not.toHaveBeenCalled()
  })

  async function openSections() {
    vi.mocked(songCache.getSong).mockResolvedValue(sectionSong as never)
    vi.mocked(sessionStore.updateSession).mockClear()
    render(<TestHarness />)
    return screen.findAllByTitle('Delete Chorus')
  }

  it('hides the section but writes nothing for 5 seconds', async () => {
    const deleteButtons = await openSections()
    fireEvent.click(deleteButtons[0])
    await screen.findByRole('heading', { name: 'Remove this section?' })

    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await act(async () => {})

    expect(screen.queryAllByTitle('Delete Chorus')).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy()
    expect(sessionStore.updateSession).not.toHaveBeenCalled()
  })

  it('Undo restores the section and its repeated choruses without writing', async () => {
    const deleteButtons = await openSections()
    fireEvent.click(deleteButtons[0])
    await screen.findByRole('heading', { name: 'Remove this section?' })

    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await act(async () => {})
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await act(async () => {})

    expect(screen.getAllByTitle('Delete Chorus').length).toBeGreaterThan(0)

    await act(async () => {
      vi.advanceTimersByTime(10000)
    })
    expect(sessionStore.updateSession).not.toHaveBeenCalled()
  })

  it('commits after 5 seconds, removing every flow occurrence', async () => {
    const deleteButtons = await openSections()
    fireEvent.click(deleteButtons[0])
    await screen.findByRole('heading', { name: 'Remove this section?' })

    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await act(async () => {})
    expect(sessionStore.updateSession).not.toHaveBeenCalled()

    await act(async () => {
      vi.advanceTimersByTime(5000)
    })

    expect(sessionStore.updateSession).toHaveBeenCalled()
    expect(screen.queryAllByTitle('Delete Chorus')).toHaveLength(0)
    const saved = vi.mocked(sessionStore.updateSession).mock.calls.at(-1)![0]
    expect(saved.songs[0].customSections?.map((section) => section.label)).toEqual([
      'Verse 1',
      'Verse 2',
    ])
    expect(saved.songs[0].customFlow).toEqual([0, 1])
  })

  it('preserves edits made to another section during the 5-second section deletion window', async () => {
    const deleteVerse1Buttons = await (async () => {
      vi.mocked(songCache.getSong).mockResolvedValue(sectionSong as never)
      vi.mocked(sessionStore.updateSession).mockClear()
      render(<TestHarness />)
      return screen.findAllByTitle('Delete Verse 1')
    })()

    fireEvent.click(deleteVerse1Buttons[0])
    await screen.findByRole('heading', { name: 'Remove this section?' })

    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await act(async () => {})

    // Rename Verse 2 (displayed at index 1 while Verse 1 is pending deletion)
    fireEvent.click(screen.getByRole('heading', { name: 'Verse 2' }))
    const input = screen.getByDisplayValue('Verse 2')
    fireEvent.change(input, { target: { value: 'Bridge' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await act(async () => {})

    await act(async () => {
      vi.advanceTimersByTime(5000)
    })

    const saved = vi.mocked(sessionStore.updateSession).mock.calls.at(-1)![0]
    expect(saved.songs[0].customSections?.map((s) => s.label)).toEqual(['Chorus', 'Bridge'])
  })

  it('edits the right chord in a later section while an earlier section deletion is pending', async () => {
    const song = {
      ...sectionSong,
      sections: sectionSong.sections.map((sec, i) =>
        i === 2
          ? {
              ...sec,
              lines: [{ kind: 'lyric', text: 'Third line', chords: [{ chord: 'D', pos: 0 }] }],
            }
          : sec,
      ),
    }
    vi.mocked(songCache.getSong).mockResolvedValue(song as never)
    vi.mocked(sessionStore.updateSession).mockClear()
    render(<TestHarness />)
    fireEvent.click((await screen.findAllByTitle('Delete Verse 1'))[0])
    await screen.findByRole('heading', { name: 'Remove this section?' })

    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await act(async () => {})

    fireEvent.click(screen.getByRole('button', { name: 'Edit chords' }))
    fireEvent.click(screen.getByText('D'))
    fireEvent.click(screen.getByTitle('Cancel out / remove this chord'))
    await act(async () => {})
    await act(async () => {
      vi.advanceTimersByTime(5000)
    })

    const saved = vi.mocked(sessionStore.updateSession).mock.calls.at(-1)![0]
    const sections = saved.songs[0].customSections!
    expect(sections.map((s) => s.label)).toEqual(['Chorus', 'Verse 2'])
    expect(sections[1].lines[0]).toMatchObject({ chords: [] })
  })

  it('removes the intended second section when deleted during the undo window of an earlier section', async () => {
    vi.mocked(songCache.getSong).mockResolvedValue(sectionSong as never)
    vi.mocked(sessionStore.updateSession).mockClear()
    render(<TestHarness />)
    fireEvent.click((await screen.findAllByTitle('Delete Verse 1'))[0])
    await screen.findByRole('heading', { name: 'Remove this section?' })

    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await act(async () => {})

    expect(screen.queryByRole('heading', { name: 'Verse 1' })).toBeNull()
    expect(screen.getAllByRole('heading', { name: 'Chorus' }).length).toBeGreaterThan(0)
    expect(screen.getByRole('heading', { name: 'Verse 2' })).toBeTruthy()

    // Immediately delete Chorus while Verse 1 is still in its 5-second undo window
    fireEvent.click(screen.getAllByTitle('Delete Chorus')[0])
    await act(async () => {})
    expect(screen.getByRole('heading', { name: 'Remove this section?' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await act(async () => {})

    // Verse 2 must remain visible, not Chorus
    expect(screen.queryAllByRole('heading', { name: 'Chorus' })).toHaveLength(0)
    expect(screen.getByRole('heading', { name: 'Verse 2' })).toBeTruthy()

    await act(async () => {
      vi.advanceTimersByTime(5000)
    })

    const saved = vi.mocked(sessionStore.updateSession).mock.calls.at(-1)![0]
    expect(saved.songs[0].customSections?.map((s) => s.label)).toEqual(['Verse 2'])
    expect(saved.songs[0].customFlow).toEqual([0])
  })

  it('removes the intended second section if the first removal commits while the confirmation modal is open', async () => {
    vi.mocked(songCache.getSong).mockResolvedValue(sectionSong as never)
    vi.mocked(sessionStore.updateSession).mockClear()
    render(<TestHarness />)
    fireEvent.click((await screen.findAllByTitle('Delete Verse 1'))[0])
    await screen.findByRole('heading', { name: 'Remove this section?' })

    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await act(async () => {})

    // Open delete confirmation for Chorus while Verse 1 is pending, then let Verse 1 commit
    fireEvent.click(screen.getAllByTitle('Delete Chorus')[0])
    await act(async () => {})
    await act(async () => {
      vi.advanceTimersByTime(5000)
    })

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await act(async () => {})
    await act(async () => {
      vi.advanceTimersByTime(5000)
    })

    const saved = vi.mocked(sessionStore.updateSession).mock.calls.at(-1)![0]
    expect(saved.songs[0].customSections?.map((s) => s.label)).toEqual(['Verse 2'])
    expect(saved.songs[0].customFlow).toEqual([0])
  })

  it('disables tab dragging while a song removal is pending undo', async () => {
    const threeSongs = {
      ...twoSongs,
      songs: [
        ...twoSongs.songs,
        { ...twoSongs.songs[1], entryId: 'entry-c', url: 'https://example.test/third' },
      ],
    }
    vi.mocked(sessionStore.getSession).mockResolvedValue(threeSongs as never)
    render(<TestHarness />)
    const removeButtons = await screen.findAllByRole('button', {
      name: 'Remove Great Are You Lord',
    })

    fireEvent.click(removeButtons[0])
    await screen.findByRole('heading', { name: 'Remove this song?' })

    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await act(async () => {})

    const tabs = songTabs()
    expect(tabs).toHaveLength(2)
    expect(tabs[0].getAttribute('draggable')).toBe('false')
    expect(tabs[1].getAttribute('draggable')).toBe('false')
  })

  it('clamps out-of-bounds ?song= query parameter to the last song', async () => {
    vi.mocked(sessionStore.getSession).mockResolvedValue(twoSongs as never)
    render(
      <ChromeVisibilityContext.Provider value={{ hidden: false, setHidden: vi.fn() }}>
        <MemoryRouter initialEntries={['/session/session-1?song=99']}>
          <Routes>
            <Route path="/session/:sessionId" element={<SessionPage />} />
          </Routes>
        </MemoryRouter>
      </ChromeVisibilityContext.Provider>,
    )

    expect((await screen.findAllByText('You give life, You are love')).length).toBeGreaterThan(0)
    expect(songTabs()[1].getAttribute('aria-selected')).toBe('true')
  })

  it('shows a clear unavailable message instead of loading forever when songCache misses', async () => {
    vi.mocked(songCache.getSong).mockResolvedValue(null)
    render(<TestHarness />)

    expect(
      await screen.findByText(/isn.?t saved in this browser|not available in this browser/i),
    ).toBeTruthy()
    expect(screen.queryByText(/Loading song sheet\.\.\./i)).toBeNull()
  })
})

describe('SessionPage song arrow keys', () => {
  const twoSongs = {
    ...fixtures.session,
    songs: [
      { ...fixtures.session.songs[0], entryId: 'entry-a' },
      { ...fixtures.session.songs[0], entryId: 'entry-b', url: 'https://example.test/second' },
    ],
  }

  function songTabs() {
    return within(screen.getByRole('tablist', { name: 'Songs in setlist' })).getAllByRole('tab')
  }

  afterEach(() => {
    vi.mocked(sessionStore.getSession).mockImplementation(async () => fixtures.session as never)
  })

  it('moves through the set without wrapping at either end', async () => {
    vi.mocked(sessionStore.getSession).mockResolvedValue(twoSongs as never)
    render(<TestHarness />)
    await screen.findByRole('button', { name: 'Add song' })
    expect(songTabs()[0].getAttribute('aria-selected')).toBe('true')

    fireEvent.keyDown(window, { key: 'ArrowRight' })
    await waitFor(() => expect(songTabs()[1].getAttribute('aria-selected')).toBe('true'))

    fireEvent.keyDown(window, { key: 'ArrowRight' })
    await act(async () => {})
    expect(songTabs()[1].getAttribute('aria-selected')).toBe('true')

    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    await waitFor(() => expect(songTabs()[0].getAttribute('aria-selected')).toBe('true'))

    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    await act(async () => {})
    expect(songTabs()[0].getAttribute('aria-selected')).toBe('true')
  })

  it('focuses the sheet scroll box in full screen so page keys still scroll it', async () => {
    render(<TestHarness />)
    fireEvent.click(await screen.findByRole('button', { name: 'Go full screen' }))

    await waitFor(() => {
      expect(document.activeElement?.getAttribute('tabindex')).toBe('-1')
      expect(document.activeElement?.textContent).toContain('You give life, You are love')
    })
  })
})

describe('SessionPage full screen neighbour pages', () => {
  const secondSong = {
    ...fixtures.song,
    id: 'song-2',
    title: 'Lantern Song',
    sourceUrl: 'https://example.test/lantern-song',
    sections: [
      {
        type: 'Verse',
        label: 'Verse 1',
        lines: [
          {
            kind: 'lyric',
            text: 'Carry the lantern home',
            chords: [{ chord: 'C', pos: 0 }],
          },
        ],
      },
    ],
    simplifiedSections: undefined,
  }
  const twoSongs = {
    ...fixtures.session,
    songs: [
      { entryId: 'entry-a', url: fixtures.song.sourceUrl, title: fixtures.song.title },
      { entryId: 'entry-b', url: secondSong.sourceUrl, title: secondSong.title },
    ],
  }

  afterEach(() => {
    vi.mocked(sessionStore.getSession).mockImplementation(async () => fixtures.session as never)
    vi.mocked(songCache.getSong).mockImplementation(async () => fixtures.song as never)
  })

  it('pre-renders the next song and reuses its page when it becomes active', async () => {
    vi.mocked(sessionStore.getSession).mockResolvedValue(twoSongs as never)
    vi.mocked(songCache.getSong).mockImplementation(async (url) =>
      url === secondSong.sourceUrl ? (secondSong as never) : (fixtures.song as never),
    )
    render(<TestHarness />)

    fireEvent.click(await screen.findByRole('button', { name: 'Go full screen' }))

    const nextLyric = await screen.findByText('Carry the lantern home')
    const nextPage = nextLyric.closest<HTMLElement>('[data-sheet-page]')
    expect(nextPage).toBeTruthy()
    expect(nextPage!.getAttribute('aria-hidden')).toBe('true')
    expect(nextPage!.contains(screen.getByText('You give life, You are love'))).toBe(false)

    fireEvent.keyDown(window, { key: 'ArrowRight' })
    await waitFor(() =>
      expect(
        within(screen.getByRole('tablist', { name: 'Songs in setlist' }))
          .getAllByRole('tab')[1]
          .getAttribute('aria-selected'),
      ).toBe('true'),
    )

    expect(nextPage!.isConnected).toBe(true)
    expect(nextPage!.getAttribute('aria-hidden')).toBeNull()
    expect(nextPage!.contains(screen.getByText('Carry the lantern home'))).toBe(true)
  })
})

describe('SessionPage document title', () => {
  it('uses the set name in the page title once loaded', async () => {
    render(<TestHarness />)
    await screen.findByText('Sunday Set')
    expect(document.title).toBe('Session · Sunday Set')
  })
})

describe('SessionPage restore original confirmation', () => {
  it('opens ConfirmDialog before restoring custom edits', async () => {
    const editedSession = {
      id: 'test-session',
      name: 'Sunday Set',
      createdAt: 1,
      songs: [
        {
          entryId: 'entry-1',
          sourceUrl: 'https://pnwchords.com/amazing-grace',
          title: 'Amazing Grace',
          artist: 'Demo Artist',
          customSections: [
            {
              label: 'Verse 1',
              lines: [{ kind: 'lyric' as const, text: 'Edited lyric', chords: [] }],
            },
          ],
        },
      ],
    }
    vi.mocked(sessionStore.getSession).mockResolvedValue(editedSession as never)
    vi.mocked(sessionStore.updateSession).mockClear()

    render(<TestHarness />)
    await screen.findByText('Edited lyric')

    fireEvent.click(screen.getByTitle('Restore original chords and sections'))
    expect(screen.getByRole('dialog', { name: 'Restore original chord sheet?' })).toBeTruthy()
    expect(sessionStore.updateSession).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Restore original' }))
    await waitFor(() => {
      expect(sessionStore.updateSession).toHaveBeenCalled()
    })
    const saved = vi.mocked(sessionStore.updateSession).mock.calls.at(-1)![0]
    expect(saved.songs[0].customSections).toBeUndefined()
  })
})

describe('SessionPage with several songs', () => {
  const makeSong = (n: number) => ({
    ...fixtures.song,
    id: `song-${n}`,
    title: `Song ${n}`,
    sourceUrl: `https://example.test/${n}`,
    simplifiedSections: undefined,
    sections: ['A', 'B', 'C'].map((name, i) => ({
      type: 'Verse',
      label: `${name}${n}`,
      lines: [
        {
          kind: 'lyric',
          text: 'alpha beta gamma delta',
          chords: [{ chord: ['C', 'D', 'E'][n] + (i || ''), pos: 0 }],
        },
      ],
    })),
  })
  const songs = [0, 1, 2].map(makeSong)
  let saved: Session

  beforeEach(() => {
    window.scrollTo = vi.fn()
    saved = {
      id: 'session-1',
      createdAt: 0,
      name: 'Set',
      songs: songs.map((s, i) => ({ entryId: `e${i}`, url: s.sourceUrl, title: s.title })),
    }
    vi.mocked(sessionStore.getSession).mockImplementation(async () => structuredClone(saved))
    vi.mocked(sessionStore.updateSession).mockImplementation(async (session, change) => {
      saved = structuredClone(change ? change(saved) : session)
      return structuredClone(saved)
    })
    vi.mocked(songCache.getSong).mockImplementation(
      async (url) => structuredClone(songs.find((s) => s.sourceUrl === url)) as never,
    )
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.mocked(sessionStore.getSession).mockImplementation(async () => fixtures.session)
    vi.mocked(sessionStore.updateSession).mockReset()
    vi.mocked(songCache.getSong).mockImplementation(async () => fixtures.song as never)
  })

  function BackButton() {
    const navigate = useNavigate()
    return (
      <button type="button" onClick={() => navigate(-1)}>
        Browser back
      </button>
    )
  }

  async function open(song = 0) {
    render(
      <MemoryRouter initialEntries={[`/session/session-1?song=${song}`]}>
        <BackButton />
        <Routes>
          <Route path="/session/:sessionId" element={<SessionPage />} />
        </Routes>
      </MemoryRouter>,
    )
    await screen.findByRole('heading', { name: `Song ${song}` })
  }
  const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
  const selectedTab = () =>
    screen.getAllByRole('tab').find((tab) => tab.getAttribute('aria-selected') === 'true')!
      .textContent
  const labels = (entry: number) => saved.songs[entry].customSections?.map((s) => s.label)

  it('stays on the open song when a removed song comes back', async () => {
    await open(2)
    press('Remove Song 0')
    press('Remove')
    expect(selectedTab()).toContain('Song 2')
    press('Undo')
    expect(selectedTab()).toContain('Song 2')
  })

  it('drops an unsaved chord move when its song is removed', async () => {
    await open()
    press(/edit chords/i)
    fireEvent.click(screen.getByText('C'))
    press('Edit position')
    expect(screen.getByRole('region', { name: 'Chord position adjustment' })).toBeTruthy()
    press('Remove Song 0')
    press('Remove')
    expect(selectedTab()).toContain('Song 1')
    expect(screen.queryByRole('region', { name: 'Chord position adjustment' })).toBeNull()
  })

  it('closes the chord editor when the browser goes back to another song', async () => {
    await open()
    fireEvent.click(screen.getAllByRole('tab')[1])
    press(/edit chords/i)
    fireEvent.click(screen.getByText('D'))
    expect(screen.getByRole('dialog', { name: 'Edit chord' })).toBeTruthy()
    fireEvent.click(screen.getByText('Browser back'))
    await waitFor(() => expect(selectedTab()).toContain('Song 0'))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit chord' })).toBeNull())
  })

  it('removes one section when Remove is pressed twice', async () => {
    await open()
    press(/edit chords/i)
    vi.useFakeTimers()
    fireEvent.click(screen.getByTitle('Delete A0'))
    const remove = screen.getByRole('button', { name: 'Remove' })
    fireEvent.click(remove)
    fireEvent.click(remove)
    await act(() => vi.advanceTimersByTimeAsync(6000))
    expect(labels(0)).toEqual(['B0', 'C0'])
  })

  it('keeps every section after Restore, even one waiting to be removed', async () => {
    await open()
    press(/edit chords/i)
    vi.useFakeTimers()
    fireEvent.click(screen.getByTitle('Delete B0'))
    press('Remove')
    press(/^restore$/i)
    press('Restore original')
    await act(() => vi.advanceTimersByTimeAsync(6000))
    expect(labels(0) ?? ['A0', 'B0', 'C0']).toEqual(['A0', 'B0', 'C0'])
  })

  it('starts in the chord field and saves nothing when the chord is unchanged', async () => {
    await open()
    press(/edit chords/i)
    fireEvent.click(screen.getByText('C'))
    const field = screen.getByPlaceholderText(/Chord \(e\.g/)
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(document.activeElement).toBe(field)
    press('Save')
    await act(async () => {})
    expect(sessionStore.updateSession).not.toHaveBeenCalled()
  })

  it('leaves Enter on a remove button to that button', async () => {
    await open()
    fireEvent.keyDown(screen.getByRole('button', { name: 'Remove Song 1' }), { key: 'Enter' })
    expect(selectedTab()).toContain('Song 0')
  })

  it('shows a song another tab added when saving an edit', async () => {
    await open()
    saved.songs.push({ entryId: 'e3', url: songs[0].sourceUrl, title: 'Added elsewhere' })
    press(/edit chords/i)
    vi.useFakeTimers()
    fireEvent.click(screen.getByTitle('Delete A0'))
    press('Remove')
    await act(() => vi.advanceTimersByTimeAsync(6000))
    expect(screen.getAllByRole('tab')).toHaveLength(4)
    expect(saved.songs).toHaveLength(4)
    expect(labels(0)).toEqual(['B0', 'C0'])
  })
})
