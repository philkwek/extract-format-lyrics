import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from 'motion/react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { reducedMotionTransition, uiSpring } from '../lib/uiMotion'
import { IconButton } from './ui'

export type SwipeDecision = 'prev' | 'next' | 'cancel'

const MAX_SWIPE_PX = 150

/** Commit a swipe past a third of the sheet (150px at most), or a quick flick in the same direction. */
// eslint-disable-next-line react-refresh/only-export-components
export function decideSwipe(
  offsetX: number,
  velocityX: number,
  width: number,
  canPrev: boolean,
  canNext: boolean,
): SwipeDecision {
  if (width <= 0) return 'cancel'
  const distance = Math.min(width / 3, MAX_SWIPE_PX)
  if (offsetX < 0 && canNext && (Math.abs(offsetX) > distance || velocityX < -500)) return 'next'
  if (offsetX > 0 && canPrev && (offsetX > distance || velocityX > 500)) return 'prev'
  return 'cancel'
}

interface SongSwipeProps {
  /** Changes when the shown song changes; the new page is already at offset 0. */
  contentKey: string | number
  enabled: boolean
  canPrev: boolean
  canNext: boolean
  prevTitle: string
  nextTitle: string
  onPrev: () => void
  onNext: () => void
  /** No arrows or hint, and pinch zoom stays on: for pages with their own song tabs. */
  swipeOnly?: boolean
  /** The track: pages absolutely positioned at -100%, 0 and +100%. */
  children: ReactNode
}

interface SwipeGesture {
  pointerId: number
  startX: number
  startY: number
  baseX: number
  horizontal: boolean
  samples: Array<{ x: number; time: number }>
}

const HINT_KEY = 'sets_swipe_hint_count'
const HINT_LIMIT = 3
const HINT_VISIBLE_MS = 2500
const DIRECTION_LOCK_PX = 10
// A thumb often starts downward, so only give up once the drag is clearly vertical.
const VERTICAL_GIVE_UP_PX = 24
const EDGE_RESISTANCE = 0.3
const SAMPLE_LIMIT = 6

// Time-based springs drop inherited velocity, so the release handoff uses physics springs.
// Critically damped with a loose rest test: the incoming page is already at offset 0, so
// the commit can happen at the end of the slide without waiting for a sub-pixel settle.
const slideSpring = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 41,
  mass: 1,
  restDelta: 2,
  restSpeed: 40,
}
const settleSpring = { type: 'spring' as const, stiffness: 380, damping: 39, mass: 1 }

function isHorizontalScroller(element: Element): boolean {
  if (!(element instanceof HTMLElement)) return false
  if (element.scrollWidth <= element.clientWidth) return false
  const overflowX = window.getComputedStyle(element).overflowX
  return overflowX === 'auto' || overflowX === 'scroll'
}

function startsInHorizontalScroller(target: EventTarget | null, boundary: HTMLElement): boolean {
  let node = target instanceof Element ? target : null
  while (node) {
    if (isHorizontalScroller(node)) return true
    if (node === boundary) return false
    node = node.parentElement
  }
  return false
}

function releaseVelocity(samples: SwipeGesture['samples']): number {
  if (samples.length < 2) return 0
  const last = samples[samples.length - 1]
  const first = samples[Math.max(0, samples.length - 5)]
  const elapsed = last.time - first.time
  if (elapsed <= 0) return 0
  return ((last.x - first.x) / elapsed) * 1000
}

/** Adds resistance when there is no song in the swipe direction. */
function resisted(offset: number, canPrev: boolean, canNext: boolean): number {
  if (offset > 0 && !canPrev) return offset * EDGE_RESISTANCE
  if (offset < 0 && !canNext) return offset * EDGE_RESISTANCE
  return offset
}

export default function SongSwipe({
  contentKey,
  enabled,
  canPrev,
  canNext,
  prevTitle,
  nextTitle,
  onPrev,
  onNext,
  swipeOnly = false,
  children,
}: SongSwipeProps) {
  const reduceMotion = Boolean(useReducedMotion())
  const rootRef = useRef<HTMLDivElement>(null)
  const gestureRef = useRef<SwipeGesture | null>(null)
  const widthRef = useRef(0)
  const generationRef = useRef(0)
  // The song change a running slide or fade has yet to make.
  const pendingRef = useRef<Exclude<SwipeDecision, 'cancel'> | null>(null)
  const keepGestureRef = useRef(false)
  const latestRef = useRef({ canPrev, canNext, onPrev, onNext })
  const x = useMotionValue(0)
  const opacity = useMotionValue(1)
  const [dragging, setDragging] = useState(false)
  const [showHint, setShowHint] = useState(false)

  useEffect(() => {
    latestRef.current = { canPrev, canNext, onPrev, onNext }
  })

  // Stop a half-finished slide when the page leaves full screen.
  useEffect(() => {
    if (enabled) return
    gestureRef.current = null
    pendingRef.current = null
    x.stop()
    opacity.stop()
    x.set(0)
    opacity.set(1)
    const reset = window.setTimeout(() => {
      setDragging(false)
      setShowHint(false)
    }, 0)
    return () => window.clearTimeout(reset)
  }, [enabled, opacity, x])

  useEffect(() => {
    if (!enabled || swipeOnly) return
    let count = 0
    try {
      count = Number(localStorage.getItem(HINT_KEY) ?? '0') || 0
    } catch {
      // Ignore storage failures; the hint is optional.
    }
    try {
      localStorage.setItem(HINT_KEY, String(count + 1))
    } catch {
      // Ignore storage failures; the hint is optional.
    }
    if (count >= HINT_LIMIT || !latestRef.current.canNext) return
    setShowHint(true)
    const timer = window.setTimeout(() => setShowHint(false), HINT_VISIBLE_MS)
    return () => window.clearTimeout(timer)
  }, [enabled, swipeOnly])

  useEffect(
    () => () => {
      x.stop()
      opacity.stop()
    },
    [opacity, x],
  )

  // The offsets shifted in this same commit, so putting the track back at 0
  // swaps the incoming page into place before the browser paints.
  useLayoutEffect(() => {
    generationRef.current += 1
    x.stop()
    x.set(0)
    pendingRef.current = null
    // A touch that finished the slide early is already dragging the new song.
    if (!keepGestureRef.current) gestureRef.current = null
    keepGestureRef.current = false
    if (opacity.get() < 1) {
      opacity.stop()
      animate(opacity, 1, reduceMotion ? reducedMotionTransition : uiSpring)
    }
  }, [contentKey, opacity, reduceMotion, x])

  const commitPending = () => {
    const direction = pendingRef.current
    if (!direction) return false
    pendingRef.current = null
    generationRef.current += 1
    if (direction === 'next') latestRef.current.onNext()
    else latestRef.current.onPrev()
    return true
  }

  const settle = (velocity: number) => {
    generationRef.current += 1
    x.stop()
    opacity.stop()
    if (x.get() !== 0) animate(x, 0, { ...settleSpring, velocity })
    if (opacity.get() < 1) animate(opacity, 1, uiSpring)
  }

  const crossFade = (direction: Exclude<SwipeDecision, 'cancel'>) => {
    generationRef.current += 1
    const generation = generationRef.current
    pendingRef.current = direction
    opacity.stop()
    animate(opacity, 0, reducedMotionTransition).then(() => {
      if (generationRef.current !== generation) return
      commitPending()
      animate(opacity, 1, reducedMotionTransition)
    })
  }

  const slide = (direction: Exclude<SwipeDecision, 'cancel'>, width: number, velocity: number) => {
    generationRef.current += 1
    const generation = generationRef.current
    pendingRef.current = direction
    x.stop()
    opacity.stop()
    const outX = direction === 'next' ? -width : width
    animate(x, outX, { ...slideSpring, velocity }).then(() => {
      if (generationRef.current !== generation) return
      // The neighbour is already laid out and fills the viewport at this offset.
      commitPending()
    })
  }

  const runDecision = (direction: SwipeDecision, width: number, velocity: number) => {
    if (direction === 'cancel') {
      if (!reduceMotion) settle(velocity)
      return
    }
    if (reduceMotion) crossFade(direction)
    else slide(direction, width, velocity)
  }

  const goTo = (direction: Exclude<SwipeDecision, 'cancel'>) => {
    if (direction === 'prev' && !latestRef.current.canPrev) return
    if (direction === 'next' && !latestRef.current.canNext) return
    const width = widthRef.current || rootRef.current?.clientWidth || window.innerWidth || 1
    runDecision(direction, width, 0)
  }

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!enabled || event.pointerType !== 'touch' || event.isPrimary === false) return
    if (gestureRef.current) return
    // Dialogs portalled out of the sheet still bubble here, and text fields need their drags.
    const target = event.target as Element
    if (!event.currentTarget.contains(target) || target.closest('input, textarea')) return
    if (startsInHorizontalScroller(event.target, event.currentTarget)) return
    widthRef.current = rootRef.current?.clientWidth ?? 0
    // A touch during a slide finishes that song change; during a settle it grabs the track.
    x.stop()
    opacity.stop()
    const committed = commitPending()
    keepGestureRef.current = committed
    // The track returns to 0 with the new song, so don't move it here.
    if (committed && opacity.get() < 1) animate(opacity, 1, reducedMotionTransition)
    // Neighbour pages drop by this much, to where they sit once the page is back at the top.
    event.currentTarget.style.setProperty('--swipe-scroll', `${window.scrollY}px`)
    gestureRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      baseX: committed ? 0 : x.get(),
      horizontal: false,
      samples: [{ x: event.clientX, time: event.timeStamp || performance.now() }],
    }
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = gestureRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    const dx = event.clientX - gesture.startX
    const dy = event.clientY - gesture.startY

    if (!gesture.horizontal) {
      if (Math.abs(dx) < DIRECTION_LOCK_PX || Math.abs(dx) <= Math.abs(dy)) {
        if (Math.abs(dy) < VERTICAL_GIVE_UP_PX || Math.abs(dy) < Math.abs(dx)) return
        gestureRef.current = null
        if (!reduceMotion) settle(0)
        return
      }
      gesture.horizontal = true
      try {
        event.currentTarget.setPointerCapture(event.pointerId)
      } catch {
        // Older browsers without pointer capture still get the pointer events.
      }
      setDragging(true)
    }

    if (!reduceMotion) {
      const target = gesture.baseX + dx
      const next =
        gesture.baseX +
        resisted(target, latestRef.current.canPrev, latestRef.current.canNext) -
        resisted(gesture.baseX, latestRef.current.canPrev, latestRef.current.canNext)
      x.set(next)
    }
    gesture.samples.push({ x: event.clientX, time: event.timeStamp || performance.now() })
    if (gesture.samples.length > SAMPLE_LIMIT) gesture.samples.shift()
  }

  const finishGesture = (event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = gestureRef.current
    if (!gesture) {
      // A commit may have cleared the gesture mid-drag; the finger can still lift.
      setDragging(false)
      return
    }
    if (gesture.pointerId !== event.pointerId) return
    gestureRef.current = null
    setDragging(false)
    if (!gesture.horizontal) {
      if (!reduceMotion) settle(0)
      return
    }
    gesture.samples.push({ x: event.clientX, time: event.timeStamp || performance.now() })
    if (gesture.samples.length > SAMPLE_LIMIT) gesture.samples.shift()
    const velocity = releaseVelocity(gesture.samples)
    const width = widthRef.current || rootRef.current?.clientWidth || window.innerWidth || 1
    const offset = reduceMotion ? event.clientX - gesture.startX : x.get()
    const direction = decideSwipe(
      offset,
      velocity,
      width,
      latestRef.current.canPrev,
      latestRef.current.canNext,
    )
    runDecision(direction, width, velocity)
  }

  const handlePointerCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = gestureRef.current
    if (!gesture) {
      setDragging(false)
      return
    }
    if (gesture.pointerId !== event.pointerId) return
    gestureRef.current = null
    setDragging(false)
    if (!reduceMotion) settle(0)
  }

  // Keep the same wrapper when switched off so the sheet inside never remounts.
  if (!enabled) {
    return (
      <div ref={rootRef} className="contents">
        <motion.div className="contents">{children}</motion.div>
      </div>
    )
  }

  return (
    <div
      ref={rootRef}
      className={`relative flex min-h-0 flex-1 touch-pan-y flex-col overflow-hidden ${
        swipeOnly ? 'touch-pinch-zoom' : ''
      }`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishGesture}
      onPointerCancel={handlePointerCancel}
    >
      <motion.div
        data-song-track
        className="relative min-h-0 flex-1 will-change-transform"
        style={{ x, opacity }}
      >
        {children}
      </motion.div>

      <AnimatePresence>
        {showHint && canNext && !dragging && (
          <motion.div
            key="swipe-hint"
            initial={{ opacity: 0, x: 6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 6 }}
            transition={reduceMotion ? reducedMotionTransition : uiSpring}
            style={{ y: '-50%' }}
            className="border-ui-border bg-ui-surface-raised text-ui-text pointer-events-none fixed top-1/2 right-14 z-20 max-w-[11rem] truncate rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-sm"
          >
            {nextTitle}
          </motion.div>
        )}
      </AnimatePresence>

      {!swipeOnly && canPrev && (
        <div className="fixed top-1/2 left-1 z-20 -mt-[1.375rem]">
          <IconButton
            label={`Previous song: ${prevTitle}`}
            variant="ghost"
            style={{ width: 44, height: 44 }}
            className="text-ui-text-muted opacity-60 hover:opacity-100 focus-visible:opacity-100"
            onClick={() => goTo('prev')}
          >
            <ChevronLeft size={22} aria-hidden="true" />
          </IconButton>
        </div>
      )}

      {!swipeOnly && canNext && (
        <div className="fixed top-1/2 right-1 z-20 -mt-[1.375rem]">
          <IconButton
            label={`Next song: ${nextTitle}`}
            variant="ghost"
            style={{ width: 44, height: 44 }}
            className="text-ui-text-muted opacity-60 hover:opacity-100 focus-visible:opacity-100"
            onClick={() => goTo('next')}
          >
            <ChevronRight size={22} aria-hidden="true" />
          </IconButton>
        </div>
      )}
    </div>
  )
}
