// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { NavigationRoute } from 'workbox-routing'
import type { CacheFirst } from 'workbox-strategies'

const registered = vi.hoisted(
  () => [] as Array<{ capture: unknown; handler: unknown }>,
)

vi.mock('workbox-precaching', () => ({
  precacheAndRoute: vi.fn(),
  cleanupOutdatedCaches: vi.fn(),
  createHandlerBoundToURL: vi.fn(() => vi.fn()),
}))

vi.mock('workbox-routing', async () => {
  const actual = await vi.importActual<typeof import('workbox-routing')>('workbox-routing')
  return {
    ...actual,
    registerRoute: vi.fn((capture: unknown, handler?: unknown) => {
      registered.push({ capture, handler })
    }),
  }
})

beforeAll(async () => {
  ;(globalThis as Record<string, unknown>).__WB_MANIFEST = []
  await import('../src/sw')
})

const APP_ORIGIN = 'https://setsandsheets.com'

interface MatchContext {
  url: URL
  sameOrigin: boolean
  request: Request
}

function routesMatching(urlString: string, destination: RequestDestination) {
  const url = new URL(urlString)
  const context: MatchContext = {
    url,
    sameOrigin: url.origin === APP_ORIGIN,
    request: { destination } as Request,
  }
  return registered.filter(
    (entry) =>
      typeof entry.capture === 'function' &&
      (entry.capture as (context: MatchContext) => boolean)(context),
  )
}

function navigationMatch(urlString: string) {
  const entry = registered.find((item) => item.handler === undefined)
  if (!entry) throw new Error('NavigationRoute was not registered')
  const route = entry.capture as NavigationRoute
  return route.match({
    url: new URL(urlString),
    sameOrigin: true,
    request: { mode: 'navigate' } as Request,
    event: {} as Parameters<NavigationRoute['match']>[0]['event'],
  })
}

function networkOnlyMatches(urlString: string) {
  const entry = registered.find((item) => typeof item.capture === 'function')
  if (!entry) throw new Error('NetworkOnly route was not registered')
  const matcher = entry.capture as (context: { url: URL }) => boolean
  return matcher({ url: new URL(urlString) })
}

describe('service worker routing', () => {
  it('serves the app shell for normal navigations', () => {
    expect(navigationMatch('https://setsandsheets.com/sets/123')).toBeTruthy()
  })

  it('does not intercept Firebase Auth, API, or OG image navigations with the app shell', () => {
    expect(navigationMatch('https://setsandsheets.com/__/auth/handler?apiKey=demo')).toBeFalsy()
    expect(navigationMatch('https://setsandsheets.com/__/auth/iframe')).toBeFalsy()
    expect(navigationMatch('https://setsandsheets.com/api/search')).toBeFalsy()
    expect(navigationMatch('https://setsandsheets.com/og/session/abc.png')).toBeFalsy()
  })

  it('routes Firebase Auth, API, and OG image requests as NetworkOnly', () => {
    expect(networkOnlyMatches('https://setsandsheets.com/__/auth/handler?apiKey=demo')).toBe(true)
    expect(networkOnlyMatches('https://setsandsheets.com/__/auth/iframe')).toBe(true)
    expect(networkOnlyMatches('https://setsandsheets.com/api/search')).toBe(true)
    expect(networkOnlyMatches('https://setsandsheets.com/og/session/abc.png')).toBe(true)
    expect(networkOnlyMatches('https://setsandsheets.com/sets/123')).toBe(false)
  })

  it('caches same-origin font files', () => {
    const matches = routesMatching(
      'https://setsandsheets.com/assets/jetbrains-mono-latin-wght-normal-abc.woff2',
      'font',
    )

    expect(matches).toHaveLength(1)
    expect((matches[0].handler as CacheFirst).cacheName).toBe('fonts-v2')
  })

  it('does not treat a normal script as a font', () => {
    expect(routesMatching('https://setsandsheets.com/assets/app-abc.js', 'script')).toHaveLength(0)
  })

  it('no longer routes Google Fonts', () => {
    expect(
      routesMatching('https://fonts.googleapis.com/css2?family=DM+Sans', 'style'),
    ).toHaveLength(0)
    expect(routesMatching('https://fonts.gstatic.com/s/dmsans/abc.woff2', 'font')).toHaveLength(0)
  })
})
