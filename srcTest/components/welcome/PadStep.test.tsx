// @vitest-environment jsdom
import type { ReactNode } from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import PadStep from '../../../src/components/welcome/PadStep'
import { WelcomePadProvider } from '../../../src/components/welcome/WelcomePadContext'

const player = vi.hoisted(() => {
  type PadState = { isPlaying: boolean; isLoading: boolean; activeKey: string | null }
  const initial: PadState = { isPlaying: false, isLoading: false, activeKey: null }
  let state: PadState = { ...initial }
  const listeners = new Set<(next: PadState) => void>()

  const fake = {
    getState: () => state,
    subscribe: vi.fn((listener: (next: PadState) => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    }),
    play: vi.fn(async () => {}),
    setKey: vi.fn(async () => {}),
    stop: vi.fn(),
    reset() {
      state = { ...initial }
      listeners.clear()
      fake.subscribe.mockClear()
      fake.play.mockReset()
      fake.play.mockImplementation(async () => {})
      fake.setKey.mockReset()
      fake.setKey.mockImplementation(async () => {})
      fake.stop.mockClear()
    },
  }

  return fake
})

vi.mock('../../../src/lib/ambientPadPlayer', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/lib/ambientPadPlayer')>()
  return { ...actual, ambientPadPlayer: player }
})

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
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

beforeEach(() => {
  player.reset()
})

afterEach(cleanup)

function wrapper({ children }: { children: ReactNode }) {
  return <WelcomePadProvider>{children}</WelcomePadProvider>
}

describe('PadStep', () => {
  it('renders the real pad control starting in A custom', async () => {
    const user = userEvent.setup()
    render(<PadStep />, { wrapper })

    const playButton = screen.getByTitle('Play ambient pad in A')
    expect(playButton).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Change pad key' }))
    const dialog = screen.getByRole('dialog', { name: 'Pad key settings' })

    expect(within(dialog).getByRole('tab', { name: 'Custom' }).getAttribute('aria-selected')).toBe(
      'true',
    )
    expect(within(dialog).getByRole('button', { name: 'A' }).getAttribute('aria-pressed')).toBe(
      'true',
    )
  })

  it('plays A when the control is pressed', async () => {
    const user = userEvent.setup()
    render(<PadStep />, { wrapper })

    await user.click(screen.getByTitle('Play ambient pad in A'))

    expect(player.play).toHaveBeenCalledWith('A')
  })
})
