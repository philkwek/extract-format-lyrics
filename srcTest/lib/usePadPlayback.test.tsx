// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { usePadPlayback } from '../../src/lib/usePadPlayback'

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
    listenerCount: () => listeners.size,
  }

  return fake
})

vi.mock('../../src/lib/ambientPadPlayer', () => ({ ambientPadPlayer: player }))

const playing = { isPlaying: true, isLoading: false, activeKey: 'C' }

beforeEach(() => {
  player.reset()
})

afterEach(cleanup)

describe('usePadPlayback', () => {
  it('returns the player’s current state', () => {
    player.emit({ isPlaying: true, isLoading: false, activeKey: 'G' })

    const { result } = renderHook(() => usePadPlayback('C'))

    expect(result.current.padState).toEqual({
      isPlaying: true,
      isLoading: false,
      activeKey: 'G',
    })
  })

  it('updates when the player emits a new state', () => {
    const { result } = renderHook(() => usePadPlayback('C'))

    act(() => player.emit({ isPlaying: true, isLoading: true, activeKey: 'C' }))

    expect(result.current.padState).toEqual({
      isPlaying: true,
      isLoading: true,
      activeKey: 'C',
    })
  })

  it('starts the pad with the current key when stopped', () => {
    const { result } = renderHook(() => usePadPlayback('D'))

    act(() => result.current.togglePad())

    expect(player.play).toHaveBeenCalledWith('D')
    expect(player.stop).not.toHaveBeenCalled()
  })

  it('stops the pad when playing', () => {
    const { result } = renderHook(() => usePadPlayback('C'))
    act(() => player.emit(playing))

    act(() => result.current.togglePad())

    expect(player.stop).toHaveBeenCalledTimes(1)
    expect(player.play).not.toHaveBeenCalled()
  })

  it('does not start the pad without a key', () => {
    const { result } = renderHook(() => usePadPlayback(null))

    act(() => result.current.togglePad())

    expect(player.play).not.toHaveBeenCalled()
  })

  it('changes the key while playing', () => {
    const { rerender } = renderHook(({ key }) => usePadPlayback(key), {
      initialProps: { key: 'C' },
    })
    act(() => player.emit(playing))
    player.setKey.mockClear()

    rerender({ key: 'D' })

    expect(player.setKey).toHaveBeenCalledWith('D')
  })

  it('does not change the key while stopped', () => {
    const { rerender } = renderHook(({ key }) => usePadPlayback(key), {
      initialProps: { key: 'C' },
    })

    rerender({ key: 'D' })

    expect(player.setKey).not.toHaveBeenCalled()
  })

  it('stops the pad and unsubscribes on unmount', () => {
    const { unmount } = renderHook(() => usePadPlayback('C'))
    expect(player.listenerCount()).toBe(1)

    unmount()

    expect(player.stop).toHaveBeenCalledTimes(1)
    expect(player.listenerCount()).toBe(0)
  })

  it('swallows a rejected play promise', async () => {
    player.play.mockRejectedValueOnce(new Error('audio failed'))
    const { result } = renderHook(() => usePadPlayback('C'))

    act(() => result.current.togglePad())
    await act(async () => {
      await Promise.resolve()
    })

    expect(player.play).toHaveBeenCalledWith('C')
  })

  it('swallows a rejected setKey promise', async () => {
    player.setKey.mockRejectedValueOnce(new Error('audio failed'))
    renderHook(() => usePadPlayback('C'))

    act(() => player.emit(playing))
    await act(async () => {
      await Promise.resolve()
    })

    expect(player.setKey).toHaveBeenCalledWith('C')
  })
})
