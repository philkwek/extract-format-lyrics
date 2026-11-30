// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Profiler } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StepVideo } from '../../../src/components/welcome/StepVideo'

const motion = vi.hoisted(() => ({ reduceMotion: false }))
const theme = vi.hoisted(() => ({ isDark: false }))
const media = vi.hoisted(() => ({
  play: vi.fn<() => Promise<void>>(),
  pause: vi.fn<() => void>(),
  load: vi.fn<() => void>(),
}))

vi.mock('motion/react', () => ({ useReducedMotion: () => motion.reduceMotion }))

vi.mock('../../../src/lib/useThemeMode', () => ({
  useThemeMode: () => ({
    mode: theme.isDark ? 'dark' : 'light',
    isDark: theme.isDark,
    setMode: vi.fn(),
    cycleMode: vi.fn(),
  }),
}))

interface FakeObserverRecord {
  callback: IntersectionObserverCallback
  options: IntersectionObserverInit
  targets: Element[]
  disconnected: boolean
}

let observers: FakeObserverRecord[] = []

class FakeIntersectionObserver {
  private record: FakeObserverRecord

  constructor(callback: IntersectionObserverCallback, options: IntersectionObserverInit = {}) {
    this.record = { callback, options, targets: [], disconnected: false }
    observers.push(this.record)
  }

  observe(target: Element) {
    this.record.targets.push(target)
  }

  unobserve() {}

  disconnect() {
    this.record.disconnected = true
  }

  takeRecords() {
    return []
  }
}

const base = 'welcome-step-1-pick-songs'
const label = 'Pick songs in Sets & Sheets'

function renderVideo() {
  return render(<StepVideo base={base} label={label} />)
}

function observerFor(predicate: (record: FakeObserverRecord) => boolean) {
  const record = observers.find(predicate)
  if (!record) throw new Error('Missing IntersectionObserver')
  return record
}

function nearObserver() {
  return observerFor((record) => record.options.rootMargin === '300px')
}

function visibilityObserver() {
  return observerFor((record) => record.options.threshold === 0.4)
}

function trigger(record: FakeObserverRecord, isIntersecting: boolean, intersectionRatio: number) {
  const target = record.targets[0]
  if (!target) throw new Error('Observer has no target')
  record.callback(
    [{ target, isIntersecting, intersectionRatio } as unknown as IntersectionObserverEntry],
    record as unknown as IntersectionObserver,
  )
}

beforeEach(() => {
  observers = []
  motion.reduceMotion = false
  theme.isDark = false
  media.play.mockReset().mockImplementation(() => Promise.resolve())
  media.pause.mockReset()
  media.load.mockReset()
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(media.play)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(media.pause)
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(media.load)
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('StepVideo frame', () => {
  it('has no border or rounded corners until md, so it can run edge to edge on phones', () => {
    const { container } = renderVideo()

    const classes = (container.firstElementChild as HTMLElement).className.split(/\s+/)
    expect(classes).not.toContain('border')
    expect(classes).not.toContain('rounded-xl')
    expect(classes).toContain('md:border')
    expect(classes).toContain('md:rounded-xl')
  })
})

describe('StepVideo', () => {
  it('shows only the poster before it is seen', () => {
    const { container } = renderVideo()
    const video = container.querySelector('video')

    expect(video).not.toBeNull()
    expect(video?.getAttribute('poster')).toBe(`/welcome/${base}-light.webp`)
    expect(video?.getAttribute('preload')).toBe('none')
    expect(video?.hasAttribute('autoplay')).toBe(false)
    expect(video?.muted).toBe(true)
    expect(video?.loop).toBe(true)
    expect(video?.getAttribute('width')).toBe('1280')
    expect(video?.getAttribute('height')).toBe('800')
    expect(video?.getAttribute('aria-label')).toBe(label)
    expect(video?.querySelector('source')).toBeNull()
    expect(media.play).not.toHaveBeenCalled()

    const frame = container.firstElementChild as HTMLElement
    expect(frame.style.aspectRatio).toBe('16 / 10')
  })

  it('loads the sources near the viewport without playing yet', () => {
    const { container } = renderVideo()
    const near = nearObserver()

    act(() => trigger(near, true, 0))

    const sources = Array.from(container.querySelectorAll('source'))
    expect(sources.map((source) => source.getAttribute('src'))).toEqual([
      `/welcome/${base}-light.webm`,
      `/welcome/${base}-light.mp4`,
    ])
    expect(media.play).not.toHaveBeenCalled()
    expect(near.disconnected).toBe(true)
  })

  it('plays while visible and pauses when it leaves', () => {
    renderVideo()

    act(() => trigger(visibilityObserver(), true, 0.4))
    expect(media.play).toHaveBeenCalledTimes(1)

    act(() => trigger(visibilityObserver(), false, 0))
    expect(media.pause).toHaveBeenCalledTimes(1)

    act(() => trigger(visibilityObserver(), true, 0.6))
    expect(media.play).toHaveBeenCalledTimes(2)
  })

  it('starts playing once sources mount when the video was already visible', () => {
    const { container } = renderVideo()

    act(() => trigger(visibilityObserver(), true, 0.5))
    expect(container.querySelectorAll('source')).toHaveLength(0)

    media.play.mockClear()
    act(() => trigger(nearObserver(), true, 0))

    expect(container.querySelectorAll('source')).toHaveLength(2)
    expect(media.play).toHaveBeenCalledTimes(1)
  })

  it('swallows a rejected play()', async () => {
    const caught = vi.fn()
    renderVideo()
    media.play.mockImplementation(() => {
      const rejected = Promise.reject(new Error('autoplay blocked'))
      const handled = rejected.catch(() => {})
      const tracked = {
        catch: (onRejected: (reason: unknown) => void) => {
          caught()
          return handled.catch(onRejected)
        },
      } as unknown as Promise<void>
      return tracked
    })

    expect(() => {
      act(() => trigger(visibilityObserver(), true, 0.5))
    }).not.toThrow()

    await act(async () => {
      await Promise.resolve()
    })

    expect(caught).toHaveBeenCalledOnce()
  })

  it('pauses when the tab is hidden and resumes when still visible', () => {
    let hidden = false
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
    renderVideo()

    act(() => trigger(visibilityObserver(), true, 0.5))
    expect(media.play).toHaveBeenCalledTimes(1)

    hidden = true
    act(() => document.dispatchEvent(new Event('visibilitychange')))
    expect(media.pause).toHaveBeenCalledTimes(1)

    hidden = false
    act(() => document.dispatchEvent(new Event('visibilitychange')))
    expect(media.play).toHaveBeenCalledTimes(2)
  })

  it('renders a poster image instead of video under reduced motion', () => {
    motion.reduceMotion = true
    const { container } = renderVideo()

    expect(screen.getByRole('img', { name: label }).getAttribute('src')).toBe(
      `/welcome/${base}-light.webp`,
    )
    expect(container.querySelector('video')).toBeNull()
    expect(container.querySelector('source')).toBeNull()
    expect(container.querySelector('[data-step-progress]')).toBeNull()
    expect(observers).toHaveLength(0)
    expect(media.play).not.toHaveBeenCalled()
  })

  it('switches to the dark files when the theme changes and resumes if visible', () => {
    const { container, rerender } = renderVideo()
    act(() => trigger(nearObserver(), true, 0))
    act(() => trigger(visibilityObserver(), true, 0.5))
    expect(media.play).toHaveBeenCalledTimes(1)

    theme.isDark = true
    rerender(<StepVideo base={base} label={label} />)

    const video = container.querySelector('video')
    expect(video?.getAttribute('poster')).toBe(`/welcome/${base}-dark.webp`)
    expect(
      Array.from(video?.querySelectorAll('source') ?? []).map((source) =>
        source.getAttribute('src'),
      ),
    ).toEqual([`/welcome/${base}-dark.webm`, `/welcome/${base}-dark.mp4`])
    expect(media.load).toHaveBeenCalledOnce()
    expect(media.play).toHaveBeenCalledTimes(2)
  })

  it('updates the progress bar on timeupdate without re-rendering', () => {
    let renders = 0
    const { container } = render(
      <Profiler
        id="step-video"
        onRender={() => {
          renders += 1
        }}
      >
        <StepVideo base={base} label={label} />
      </Profiler>,
    )
    const video = container.querySelector('video')
    const bar = container.querySelector<HTMLElement>('[data-step-progress]')
    if (!video || !bar) throw new Error('Missing video or progress bar')

    expect(bar.style.transform).toBe('scaleX(0)')
    Object.defineProperty(video, 'duration', { configurable: true, value: 8 })
    video.currentTime = 2
    const rendersBefore = renders

    fireEvent.timeUpdate(video)

    expect(bar.style.transform).toBe('scaleX(0.25)')
    expect(renders).toBe(rendersBefore)
  })
})
