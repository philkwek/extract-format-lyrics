import { lazy, Suspense, useEffect, useState } from 'react'
import {
  BrowserRouter,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
  useMatch,
} from 'react-router-dom'
import { BookOpen, Search } from 'lucide-react'
import HomePage from './pages/HomePage'
import SearchPage from './pages/SearchPage'
import SessionPage from './pages/SessionPage'
import PrintSetPage from './pages/PrintSetPage'
import ShareImportPage from './pages/ShareImportPage'
import LiveFollowPage from './pages/LiveFollowPage'
import LyricsViewerPage from './pages/LyricsViewerPage'
import { useThemeMode } from './lib/useThemeMode'

import PrivacyPage from './pages/PrivacyPage'
import SignInPage from './pages/SignInPage'
import NotFoundPage from './pages/NotFoundPage'
import { trackPage, setTrackingEnabled } from './lib/analytics'

import { AppErrorBoundary } from './components/AppErrorBoundary'
import AccountMenu from './components/AccountMenu'
import BrandMark from './components/BrandMark'
import LinkLocalSetsDialog from './components/LinkLocalSetsDialog'
import ThemeToggle from './components/ThemeToggle'
import UpdateBanner from './components/UpdateBanner'
import OfflineNotice from './components/OfflineNotice'
import { ChromeVisibilityContext } from './lib/chromeVisibility'
import { useAppUpdate } from './lib/useAppUpdate'
import { useOnlineStatus } from './lib/useOnlineStatus'
import { hasSeenWelcome } from './lib/welcomeSeen'

const PresenterPage = lazy(() => import('./pages/PresenterPage'))
const PresenterOutputPage = lazy(() => import('./pages/PresenterOutputPage'))
const WelcomePage = lazy(() => import('./pages/WelcomePage'))

const welcomeNavLinks = [
  { label: 'How it works', href: '#journey' },
  { label: 'Questions', href: '#questions' },
]

function HomeRoute() {
  return hasSeenWelcome() ? <HomePage /> : <Navigate to="/welcome" replace />
}

export function AppShell() {
  const location = useLocation()
  const [chromeHidden, setChromeHidden] = useState(false)
  const { updateAvailable, reload, dismiss } = useAppUpdate()
  const online = useOnlineStatus()
  useEffect(() => {
    trackPage(location.pathname)
  }, [location.pathname])
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === 'usage-tracking-disabled' || event.key === null) {
        setTrackingEnabled(event.newValue !== 'true')
      }
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  const isLyricsView = location.pathname.startsWith('/lyrics/')
  const isSessionView = location.pathname.startsWith('/session/')
  const isPrintView = /^\/session\/[^/]+\/print$/.test(location.pathname)
  const isPresentView = location.pathname.startsWith('/present/')
  const isWelcomeView = Boolean(useMatch('/welcome'))
  const isSharedLinkView = /^\/(s|live|lyrics)\//.test(location.pathname)

  return (
    <ChromeVisibilityContext.Provider value={{ hidden: chromeHidden, setHidden: setChromeHidden }}>
      <div className="app-canvas text-ui-text flex min-h-screen flex-col">
        {!isLyricsView && !isPresentView && !isPrintView && !chromeHidden && (
          <header
            data-app-header
            className="bg-ui-canvas/78 sticky top-0 z-30 border-b border-black/5 py-2.5 backdrop-blur-xl backdrop-saturate-150 dark:border-white/7"
          >
            <div className="relative mx-auto flex w-[96%] max-w-[92rem] items-center justify-between">
              <NavLink
                to="/"
                aria-label="Sets & Sheets"
                className="group text-ui-text focus-visible:ring-ui-focus flex min-h-10 min-w-10 items-center justify-center gap-2.5 rounded-xl transition outline-none focus-visible:ring-3 active:scale-[0.98]"
              >
                <span className="text-ui-accent flex h-8 w-8 shrink-0 items-center justify-center transition-transform group-hover:scale-[1.04]">
                  <BrandMark className="h-8 w-8 fill-current drop-shadow-[0_1px_2px_rgba(27,25,22,0.12)]" />
                </span>
                <span className="hidden sm:block">
                  <span className="block text-sm leading-none font-bold tracking-[-0.02em]">
                    Sets &amp; Sheets
                  </span>
                </span>
              </NavLink>
              {isWelcomeView ? (
                <nav className="flex items-center gap-1.5" aria-label="Primary navigation">
                  <div className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-1 md:flex">
                    {welcomeNavLinks.map((link) => (
                      <a
                        key={link.href}
                        href={link.href}
                        className="text-ui-text-muted hover:text-ui-text focus-visible:ring-ui-focus rounded-md px-3 py-2.5 text-[15px] font-medium outline-none focus-visible:ring-3"
                      >
                        {link.label}
                      </a>
                    ))}
                  </div>
                  <ThemeToggle compact />
                  <NavLink to="/" className="ui-button ui-button--sm ui-button--primary">
                    Open the site
                  </NavLink>
                </nav>
              ) : (
                <nav className="flex items-center gap-1.5" aria-label="Primary navigation">
                  <NavLink
                    to="/search"
                    className={({ isActive }) =>
                      `ui-button ui-button--sm ${isActive ? 'ui-button--secondary' : 'ui-button--ghost'}`
                    }
                  >
                    <Search size={15} />
                    <span className="hidden sm:inline">Find a song</span>
                  </NavLink>
                  <NavLink
                    to="/welcome"
                    aria-label="How it works"
                    className="ui-button ui-button--sm ui-button--ghost"
                  >
                    <BookOpen size={15} />
                    <span className="hidden sm:inline">How it works</span>
                  </NavLink>
                  <ThemeToggle compact />
                  <AccountMenu />
                </nav>
              )}
            </div>
          </header>
        )}
        {!online && isSharedLinkView && !isPresentView && (
          <div className="mx-auto w-[96%] max-w-lg pt-4">
            <OfflineNotice online={online} />
          </div>
        )}
        <main
          className={
            chromeHidden || isPresentView || isWelcomeView || isPrintView
              ? 'w-full max-w-none flex-1 p-0'
              : `mx-auto w-[96%] max-w-[92rem] flex-1 pb-10 ${
                  isLyricsView ? 'pt-2 sm:pt-3' : isSessionView ? 'pt-2.5' : 'pt-4 sm:pt-5'
                }`
          }
        >
          <AppErrorBoundary key={location.pathname}>
            <Routes>
              <Route path="/" element={<HomeRoute />} />
              <Route path="/session/:sessionId/print" element={<PrintSetPage />} />
              <Route path="/session/:sessionId" element={<SessionPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route
                path="/welcome"
                element={
                  <Suspense fallback={null}>
                    <WelcomePage />
                  </Suspense>
                }
              />
              <Route path="/sign-in" element={<SignInPage />} />
              <Route path="/search" element={<SearchPage />} />
              <Route path="/s/:shortId" element={<ShareImportPage />} />
              <Route path="/live/:liveId" element={<LiveFollowPage />} />
              <Route path="/lyrics/:shortId" element={<LyricsViewerPage />} />
              <Route
                path="/present/:id"
                element={
                  <Suspense fallback={null}>
                    <PresenterPage />
                  </Suspense>
                }
              />
              <Route
                path="/present/:id/output"
                element={
                  <Suspense fallback={null}>
                    <PresenterOutputPage />
                  </Suspense>
                }
              />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </AppErrorBoundary>
        </main>
        {!chromeHidden && !isPresentView && !isWelcomeView && !isPrintView && (
          <footer
            data-app-footer
            className="mx-auto w-full max-w-[92rem] px-[2%] pb-4 text-center text-xs text-[var(--ui-text-muted)]"
          >
            <NavLink to="/privacy" className="underline">
              Privacy and usage tracking
            </NavLink>
            {(location.pathname === '/' || location.pathname === '/privacy') && (
              <span>
                {' '}
                · We use Google Analytics to understand how this site is used. You can turn it off.
              </span>
            )}
          </footer>
        )}
        {!isPrintView && (
          <UpdateBanner open={updateAvailable} onReload={reload} onDismiss={dismiss} />
        )}
        {!isLyricsView && !isPresentView && !isWelcomeView && !isPrintView && (
          <LinkLocalSetsDialog />
        )}
      </div>
    </ChromeVisibilityContext.Provider>
  )
}

function App() {
  useThemeMode()

  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  )
}

export default App
