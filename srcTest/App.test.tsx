// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest'
import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { AppShell } from '../src/App'
import { markWelcomeSeen } from '../src/lib/welcomeSeen'

const mockState = vi.hoisted(() => ({ throwOnSession: false }))
const syncStateMock = vi.hoisted(() => ({
  value: {
    signedIn: false,
    unlinkedSets: [] as Array<{ id: string; name: string }>,
    pendingRemote: new Set<string>(),
    deletedElsewhere: new Set<string>(),
    conflicts: new Map<
      string,
      { diffs: Array<{ label: string; local: string; remote: string }> }
    >(),
  },
}))

vi.mock('../src/lib/useSyncState', () => ({
  useSyncState: () => syncStateMock.value,
}))

vi.mock('firebase/app', () => ({
  getApps: () => [{}],
  initializeApp: () => ({}),
}))

vi.mock('firebase/auth', () => {
  return {
    GoogleAuthProvider: class {},
    getAuth: () => ({}),
    connectAuthEmulator: vi.fn(),
    getRedirectResult: async () => null,
    onAuthStateChanged: () => () => {},
    signInWithPopup: vi.fn(),
    signInWithRedirect: vi.fn(),
    sendSignInLinkToEmail: vi.fn(),
    isSignInWithEmailLink: () => false,
    signInWithEmailLink: vi.fn(),
    signOut: vi.fn(),
  }
})

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  mockState.throwOnSession = false
  syncStateMock.value = {
    signedIn: false,
    unlinkedSets: [],
    pendingRemote: new Set(),
    deletedElsewhere: new Set(),
    conflicts: new Map(),
  }
  localStorage.clear()
})

vi.mock('../src/pages/HomePage', () => ({
  default: () => <div>Home Page Content</div>,
}))
vi.mock('../src/pages/SearchPage', () => ({
  default: () => <div>Search Page Content</div>,
}))
vi.mock('../src/pages/SessionPage', async () => {
  const { useChromeVisibility } = await import('../src/lib/chromeVisibility')
  return {
    default: function MockSessionPage() {
      const { setHidden } = useChromeVisibility()
      if (mockState.throwOnSession) throw new Error('session render failed')
      return (
        <div>
          <div>Session Page Content</div>
          <button type="button" onClick={() => setHidden(true)}>
            Hide chrome
          </button>
          <button type="button" onClick={() => setHidden(false)}>
            Show chrome
          </button>
        </div>
      )
    },
  }
})
vi.mock('../src/pages/ShareImportPage', () => ({
  default: () => <div>Share Import Page Content</div>,
}))
vi.mock('../src/pages/LyricsViewerPage', () => ({
  default: () => <div>Lyrics Viewer Page Content</div>,
}))
vi.mock('../src/pages/SignInPage', () => ({
  default: () => <div>Sign In Page Content</div>,
}))
vi.mock('../src/pages/WelcomePage', () => ({
  default: () => <div>Welcome Page Content</div>,
}))

describe('App navigation visibility', () => {
  it('redirects first-time visitors from / to /welcome', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppShell />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Welcome Page Content')).toBeTruthy()
    const nav = screen.getByRole('navigation', { name: 'Primary navigation' })
    expect(within(nav).getByRole('link', { name: 'Open the site' })).toBeTruthy()
  })

  it('keeps returning visitors on / when welcome has been seen', () => {
    markWelcomeSeen()

    render(
      <MemoryRouter initialEntries={['/']}>
        <AppShell />
      </MemoryRouter>,
    )

    expect(screen.getByText('Home Page Content')).toBeTruthy()
  })

  it('does not redirect first-time visitors on shared or deep routes', () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/search']}>
        <AppShell />
      </MemoryRouter>,
    )
    expect(screen.getByText('Search Page Content')).toBeTruthy()
    unmount()

    render(
      <MemoryRouter initialEntries={['/s/demo-set']}>
        <AppShell />
      </MemoryRouter>,
    )
    expect(screen.getByText('Share Import Page Content')).toBeTruthy()
  })

  it('renders navbar on home and search routes', () => {
    markWelcomeSeen()
    const { unmount } = render(
      <MemoryRouter initialEntries={['/']}>
        <AppShell />
      </MemoryRouter>,
    )

    expect(screen.getByRole('navigation', { name: 'Primary navigation' })).toBeTruthy()
    expect(screen.getByText('Sets & Sheets')).toBeTruthy()
    unmount()

    render(
      <MemoryRouter initialEntries={['/search']}>
        <AppShell />
      </MemoryRouter>,
    )

    expect(screen.getByRole('navigation', { name: 'Primary navigation' })).toBeTruthy()
  })

  it('hides the site name on phones but keeps the logo link named', () => {
    markWelcomeSeen()
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppShell />
      </MemoryRouter>,
    )

    const link = screen.getByRole('link', { name: 'Sets & Sheets' })
    expect(link.getAttribute('href')).toBe('/')
    const wordmark = screen.getByText('Sets & Sheets').parentElement as HTMLElement
    expect(wordmark.className).toContain('hidden')
    expect(wordmark.className).toContain('sm:block')
  })

  it('links the navbar to the welcome page', () => {
    markWelcomeSeen()
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppShell />
      </MemoryRouter>,
    )

    const nav = screen.getByRole('navigation', { name: 'Primary navigation' })
    const link = within(nav).getByRole('link', { name: 'How it works' })
    expect(link.getAttribute('href')).toBe('/welcome')
  })

  it('shows only the design navbar items on the welcome page', async () => {
    render(
      <MemoryRouter initialEntries={['/welcome']}>
        <AppShell />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Welcome Page Content')).toBeTruthy()
    const nav = screen.getByRole('navigation', { name: 'Primary navigation' })
    expect(within(nav).getByRole('link', { name: 'How it works' }).getAttribute('href')).toBe(
      '#journey',
    )
    expect(within(nav).getByRole('link', { name: 'Questions' }).getAttribute('href')).toBe(
      '#questions',
    )
    expect(within(nav).getByRole('link', { name: 'Open the site' }).getAttribute('href')).toBe('/')
    expect(within(nav).queryByRole('link', { name: 'Find a song' })).toBeNull()
    expect(within(nav).queryByRole('button', { name: /Sign in|Account/ })).toBeNull()
    expect(screen.queryByText('Privacy and usage tracking')).toBeNull()
  })

  it('uses the welcome chrome when /welcome has a trailing slash', async () => {
    render(
      <MemoryRouter initialEntries={['/welcome/']}>
        <AppShell />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Welcome Page Content')).toBeTruthy()
    const nav = screen.getByRole('navigation', { name: 'Primary navigation' })
    expect(within(nav).getByRole('link', { name: 'Open the site' })).toBeTruthy()
    expect(screen.queryByText('Privacy and usage tracking')).toBeNull()
  })

  it('leaves the welcome-only links out of the navbar on other pages', () => {
    markWelcomeSeen()
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppShell />
      </MemoryRouter>,
    )

    const nav = screen.getByRole('navigation', { name: 'Primary navigation' })
    expect(within(nav).getByRole('link', { name: 'Find a song' })).toBeTruthy()
    expect(within(nav).queryByRole('link', { name: 'Questions' })).toBeNull()
    expect(within(nav).queryByRole('link', { name: 'Open the site' })).toBeNull()
  })

  it('hides navbar on /lyrics/:shortId route', () => {
    render(
      <MemoryRouter initialEntries={['/lyrics/test-short-id']}>
        <AppShell />
      </MemoryRouter>,
    )

    expect(screen.queryByRole('navigation', { name: 'Primary navigation' })).toBeNull()
    expect(screen.queryByText('Sets & Sheets')).toBeNull()
    expect(screen.getByText('Lyrics Viewer Page Content')).toBeTruthy()
  })

  it('hides the header and footer while a session requests immersive chrome', async () => {
    render(
      <MemoryRouter initialEntries={['/session/demo']}>
        <AppShell />
      </MemoryRouter>,
    )

    expect(screen.getByRole('navigation', { name: 'Primary navigation' })).toBeTruthy()
    expect(screen.getByText('Privacy and usage tracking')).toBeTruthy()

    await userEvent.click(screen.getByRole('button', { name: 'Hide chrome' }))

    expect(screen.queryByRole('navigation', { name: 'Primary navigation' })).toBeNull()
    expect(screen.queryByText('Privacy and usage tracking')).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Show chrome' }))

    expect(screen.getByRole('navigation', { name: 'Primary navigation' })).toBeTruthy()
    expect(screen.getByText('Privacy and usage tracking')).toBeTruthy()
  })

  it('recovers when navigating from a crashed route to a healthy route', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mockState.throwOnSession = true

    render(
      <MemoryRouter initialEntries={['/session/broken']}>
        <AppShell />
      </MemoryRouter>,
    )

    expect(screen.getByText('This page could not be displayed')).toBeTruthy()

    await userEvent.click(screen.getByRole('link', { name: /find a song/i }))

    expect(screen.getByText('Search Page Content')).toBeTruthy()
    expect(screen.queryByText('This page could not be displayed')).toBeNull()
  })
})

describe('Account entry', () => {
  it('shows the sign in button and dialog', async () => {
    markWelcomeSeen()
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppShell />
      </MemoryRouter>,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Send sign-in link' })).toBeTruthy()
    expect(screen.getByLabelText('Email address')).toBeTruthy()
  })

  it('opens the sign in route', () => {
    render(
      <MemoryRouter initialEntries={['/sign-in']}>
        <AppShell />
      </MemoryRouter>,
    )
    expect(screen.getByText('Sign In Page Content')).toBeTruthy()
  })

  it('keeps the dismissed link-local-sets prompt closed when toggling full screen', async () => {
    syncStateMock.value = {
      signedIn: true,
      unlinkedSets: [{ id: 's1', name: 'Demo Set' }],
      pendingRemote: new Set(),
      deletedElsewhere: new Set(),
      conflicts: new Map(),
    }

    render(
      <MemoryRouter initialEntries={['/session/test-id']}>
        <AppShell />
      </MemoryRouter>,
    )

    expect(screen.getByRole('dialog')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    await userEvent.click(screen.getByRole('button', { name: 'Hide chrome' }))
    await userEvent.click(screen.getByRole('button', { name: 'Show chrome' }))

    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
