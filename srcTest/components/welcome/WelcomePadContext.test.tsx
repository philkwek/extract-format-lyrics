// @vitest-environment jsdom
import type { ReactNode } from 'react'
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  WelcomePadProvider,
  useWelcomePad,
} from '../../../src/components/welcome/WelcomePadContext'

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

vi.mock('../../../src/lib/ambientPadPlayer', () => ({ ambientPadPlayer: player }))

function wrapper({ children }: { children: ReactNode }) {
  return <WelcomePadProvider>{children}</WelcomePadProvider>
}

const playing = (key: string) => ({ isPlaying: true, isLoading: false, activeKey: key })
const stopped = { isPlaying: false, isLoading: false, activeKey: null }

beforeEach(() => {
  player.reset()
})

afterEach(cleanup)

describe('WelcomePadProvider', () => {
  it('plays the pressed source’s key when the pad is stopped', () => {
    const { result } = renderHook(() => useWelcomePad(), { wrapper })

    act(() => result.current.toggle('hero', 'G'))

    expect(player.play).toHaveBeenCalledWith('G')
    expect(player.stop).not.toHaveBeenCalled()
  })

  it('reports only the active source as playing', () => {
    const { result } = renderHook(() => useWelcomePad(), { wrapper })

    act(() => result.current.toggle('hero', 'G'))
    act(() => player.emit(playing('G')))

    expect(result.current.isPlayingFor('hero')).toBe(true)
    expect(result.current.isPlayingFor('step')).toBe(false)
  })

  it('switches to the other source’s key without stopping the pad', () => {
    const { result } = renderHook(() => useWelcomePad(), { wrapper })
    act(() => result.current.toggle('hero', 'G'))
    act(() => player.emit(playing('G')))
    player.play.mockClear()
    player.stop.mockClear()
    player.setKey.mockClear()

    act(() => result.current.toggle('step', 'A'))

    expect(player.play).not.toHaveBeenCalled()
    expect(player.stop).not.toHaveBeenCalled()
    expect(player.setKey).toHaveBeenCalledWith('A')

    act(() => player.emit(playing('A')))
    expect(result.current.isPlayingFor('step')).toBe(true)
    expect(result.current.isPlayingFor('hero')).toBe(false)
  })

  it('stops when the active source is pressed again', () => {
    const { result } = renderHook(() => useWelcomePad(), { wrapper })
    act(() => result.current.toggle('step', 'A'))
    act(() => player.emit(playing('A')))
    player.stop.mockClear()

    act(() => result.current.toggle('step', 'A'))

    expect(player.stop).toHaveBeenCalledTimes(1)

    act(() => player.emit(stopped))
    expect(result.current.isPlayingFor('step')).toBe(false)
  })

  it('retargets the playing pad when setKey changes its key', () => {
    const { result } = renderHook(() => useWelcomePad(), { wrapper })
    act(() => result.current.toggle('hero', 'G'))
    act(() => player.emit(playing('G')))
    player.setKey.mockClear()
    player.play.mockClear()

    act(() => result.current.setKey('hero', 'D'))

    expect(player.setKey).toHaveBeenCalledWith('D')
    expect(player.play).not.toHaveBeenCalled()
  })

  it('remembers a key set for a source without starting playback', () => {
    const { result } = renderHook(() => useWelcomePad(), { wrapper })

    act(() => result.current.setKey('step', 'B'))

    expect(player.play).not.toHaveBeenCalled()
  })

  it('throws a clear error outside the provider', () => {
    expect(() => renderHook(() => useWelcomePad())).toThrow(/WelcomePadProvider/)
  })
})
