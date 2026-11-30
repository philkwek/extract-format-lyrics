// @vitest-environment jsdom
import type { ReactNode } from 'react'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import WelcomeHero from '../../../src/components/welcome/WelcomeHero'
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
    emit(next: PadState) {
      state = next
      for (const listener of listeners) listener(next)
    },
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

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function wrapper({ children }: { children: ReactNode }) {
  return (
    <MemoryRouter>
      <WelcomePadProvider>{children}</WelcomePadProvider>
    </MemoryRouter>
  )
}

function sheetOf(container: HTMLElement): HTMLElement {
  const sheet = container.querySelector<HTMLElement>('[data-song-sheet]')
  if (!sheet) throw new Error('song sheet not rendered')
  return sheet
}

describe('WelcomeHero', () => {
  it('starts with the original key and shows the real song view', () => {
    const { container } = render(<WelcomeHero />, { wrapper })
    const sheet = sheetOf(container)

    expect(screen.getByRole('heading', { name: 'Lorem Ipsum' })).toBeTruthy()
    expect(within(sheet).getAllByText('G').length).toBeGreaterThan(0)
    expect(sheet.style.fontSize).toBe('16px')
  })

  it('sizes both hero buttons so they are tall enough to tap', () => {
    render(<WelcomeHero />, { wrapper })

    expect(screen.getByRole('link', { name: /Open the site/ }).className).toContain('ui-button--md')
    expect(screen.getByRole('link', { name: 'See how it works' }).className).toContain(
      'ui-button--md',
    )
  })

  it('changes the chords when the key menu picks A', async () => {
    const user = userEvent.setup()
    const { container } = render(<WelcomeHero />, { wrapper })
    const sheet = sheetOf(container)
    expect(within(sheet).getAllByText('G').length).toBeGreaterThan(0)

    await user.click(screen.getByRole('button', { name: 'Transpose song' }))
    await user.click(screen.getByRole('option', { name: /^A \(/ }))

    expect(within(sheet).getAllByText('A').length).toBeGreaterThan(0)
    expect(within(sheet).queryByText('G')).toBeNull()
  })

  it('swaps to the simplified chords when Simplify is pressed', async () => {
    const user = userEvent.setup()
    const { container } = render(<WelcomeHero />, { wrapper })
    const sheet = sheetOf(container)
    expect(within(sheet).getAllByText('C2').length).toBeGreaterThan(0)

    await user.click(screen.getByRole('button', { name: 'Simplify' }))

    expect(within(sheet).queryByText('C2')).toBeNull()
    expect(within(sheet).queryByText('Dsus')).toBeNull()
    expect(within(sheet).getAllByText('C').length).toBeGreaterThan(0)
  })

  it('changes the sheet font size with the real controls', async () => {
    const user = userEvent.setup()
    const { container } = render(<WelcomeHero />, { wrapper })
    const sheet = sheetOf(container)

    await user.click(screen.getByRole('button', { name: 'Increase song font size' }))

    expect(sheet.style.fontSize).toBe('17px')
  })

  it('starts the hero pad in the effective key', async () => {
    const user = userEvent.setup()
    render(<WelcomeHero />, { wrapper })

    await user.click(screen.getByRole('button', { name: 'Play ambient pad' }))

    expect(player.play).toHaveBeenCalledWith('G')
  })

  it('keeps demo choices out of saved preferences', async () => {
    const user = userEvent.setup()
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    render(<WelcomeHero />, { wrapper })

    await user.click(screen.getByRole('button', { name: 'Increase song font size' }))
    await user.click(screen.getByRole('button', { name: 'Simplify' }))

    const savedSongPrefs = setItem.mock.calls.some(([key]) => String(key).startsWith('song_pref:'))
    expect(savedSongPrefs).toBe(false)
  })

  it('shows one Pads playing label when the hero and step pads share a provider', async () => {
    const user = userEvent.setup()
    render(
      <>
        <WelcomeHero />
        <PadStep />
      </>,
      { wrapper },
    )

    await user.click(screen.getByTitle('Play ambient pad in G'))
    act(() => player.emit({ isPlaying: true, isLoading: false, activeKey: 'G' }))
    expect(screen.getAllByText(/Pads playing/)).toHaveLength(1)

    await user.click(screen.getByTitle('Play ambient pad in A'))
    act(() => player.emit({ isPlaying: true, isLoading: false, activeKey: 'A' }))

    expect(screen.getAllByText(/Pads playing/)).toHaveLength(1)
    expect(screen.getByText('Pads playing in A')).toBeTruthy()
  })
})
