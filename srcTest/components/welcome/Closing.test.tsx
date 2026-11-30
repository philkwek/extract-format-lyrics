// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import Closing from '../../../src/components/welcome/Closing'
import {
  createInstallPromptStore,
  type BeforeInstallPromptEvent,
} from '../../../src/lib/installPrompt'

function storeFor(userAgent: string, standalone = false) {
  const target = new EventTarget()
  const win = {
    navigator: { userAgent, platform: 'Win32', maxTouchPoints: 0 },
    matchMedia: (query: string) =>
      ({ matches: standalone && query.includes('standalone') }) as MediaQueryList,
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    dispatchEvent: target.dispatchEvent.bind(target),
  } as unknown as Window
  const store = createInstallPromptStore({ window: win, storage: null })
  store.start()
  return { store, target }
}

const CHROME = 'Mozilla/5.0 (Windows) Chrome/120'
const FIREFOX = 'Mozilla/5.0 (X11) Firefox/120'

afterEach(cleanup)

describe('Closing', () => {
  it('links both calls to action to the app', () => {
    render(
      <MemoryRouter>
        <Closing install={storeFor(FIREFOX).store} />
      </MemoryRouter>,
    )

    expect(
      screen.getByRole('heading', { name: 'Open the site and make your first set.' }),
    ).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open the site' }).getAttribute('href')).toBe('/')
  })

  it('installs in one tap when the browser has offered an install prompt', async () => {
    const user = userEvent.setup()
    const { store, target } = storeFor(CHROME)
    const event = new Event('beforeinstallprompt') as BeforeInstallPromptEvent
    Object.assign(event, {
      prompt: vi.fn(async () => undefined),
      userChoice: Promise.resolve({ outcome: 'accepted' as const }),
    })
    target.dispatchEvent(event)
    render(
      <MemoryRouter>
        <Closing install={store} />
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('button', { name: 'Install as a web app' }))

    expect(event.prompt).toHaveBeenCalledOnce()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('shows install steps when the browser cannot start an install', async () => {
    const user = userEvent.setup()
    const { store } = storeFor(FIREFOX)
    render(
      <MemoryRouter>
        <Closing install={store} />
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('button', { name: 'Install as a web app' }))

    const dialog = screen.getByRole('dialog', { name: 'Install Sets & Sheets' })
    expect(dialog.textContent).toContain('Add to Dock')
  })

  it('hides the install button inside the installed app', () => {
    const { store } = storeFor(CHROME, true)
    render(
      <MemoryRouter>
        <Closing install={store} />
      </MemoryRouter>,
    )

    expect(screen.queryByRole('button', { name: 'Install as a web app' })).toBeNull()
  })

  it('sizes the main button so it is tall enough to tap', () => {
    render(
      <MemoryRouter>
        <Closing install={storeFor(FIREFOX).store} />
      </MemoryRouter>,
    )

    expect(screen.getByRole('link', { name: 'Open the site' }).className).toContain('ui-button--md')
  })
})
