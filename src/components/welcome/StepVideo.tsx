import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { useThemeMode } from '../../lib/useThemeMode'

interface StepVideoProps {
  base: string
  label: string
  className?: string
}

const FRAME_CLASS =
  'relative overflow-hidden bg-ui-canvas md:rounded-xl md:border md:border-ui-border'

function startPlayback(video: HTMLVideoElement) {
  const started: Promise<void> | undefined = video.play()
  started?.catch(() => {})
}

export function StepVideo({ base, label, className }: StepVideoProps) {
  const { isDark } = useThemeMode()
  const reduceMotion = useReducedMotion()
  const theme = isDark ? 'dark' : 'light'
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const progressRef = useRef<HTMLDivElement | null>(null)
  const visibleRef = useRef(false)
  const previousThemeRef = useRef(theme)
  const [near, setNear] = useState(false)

  useEffect(() => {
    if (reduceMotion) return
    const video = videoRef.current
    if (!video) return

    const nearObserver = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        setNear(true)
        nearObserver.disconnect()
      },
      { rootMargin: '300px' },
    )
    nearObserver.observe(video)

    const visibilityObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1]
        if (!entry) return
        visibleRef.current = entry.isIntersecting
        if (entry.isIntersecting) {
          if (!document.hidden) startPlayback(video)
        } else {
          video.pause()
        }
      },
      { threshold: 0.4 },
    )
    visibilityObserver.observe(video)

    const handleVisibilityChange = () => {
      if (document.hidden) {
        video.pause()
      } else if (visibleRef.current) {
        startPlayback(video)
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      nearObserver.disconnect()
      visibilityObserver.disconnect()
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [reduceMotion])

  useEffect(() => {
    if (!near || reduceMotion) return
    const video = videoRef.current
    if (!video) return
    if (visibleRef.current && !document.hidden) startPlayback(video)
  }, [near, reduceMotion])

  useEffect(() => {
    if (previousThemeRef.current === theme) return
    previousThemeRef.current = theme
    if (reduceMotion) return

    const video = videoRef.current
    if (!video || !video.querySelector('source')) return
    video.load()
    if (visibleRef.current && !document.hidden) startPlayback(video)
  }, [theme, reduceMotion])

  const handleTimeUpdate = () => {
    const video = videoRef.current
    const bar = progressRef.current
    if (!video || !bar) return

    const { currentTime, duration } = video
    const fraction = Number.isFinite(duration) && duration > 0 ? currentTime / duration : 0
    bar.style.transform = `scaleX(${Math.min(1, Math.max(0, fraction))})`
  }

  const frameClassName = className ? `${FRAME_CLASS} ${className}` : FRAME_CLASS

  if (reduceMotion) {
    return (
      <div className={frameClassName} style={{ aspectRatio: '16 / 10' }}>
        <img
          src={`/welcome/${base}-${theme}.webp`}
          alt={label}
          className="block h-full w-full object-cover"
        />
      </div>
    )
  }

  return (
    <div className={frameClassName} style={{ aspectRatio: '16 / 10' }}>
      <video
        ref={videoRef}
        aria-label={label}
        poster={`/welcome/${base}-${theme}.webp`}
        preload="none"
        muted
        loop
        playsInline
        width={1280}
        height={800}
        onTimeUpdate={handleTimeUpdate}
        className="block h-full w-full object-cover"
      >
        {near ? (
          <>
            <source src={`/welcome/${base}-${theme}.webm`} type="video/webm" />
            <source src={`/welcome/${base}-${theme}.mp4`} type="video/mp4" />
          </>
        ) : null}
      </video>
      <div
        aria-hidden="true"
        className="bg-ui-text/15 absolute inset-x-0 bottom-0 h-1 overflow-hidden"
      >
        <div
          ref={progressRef}
          data-step-progress=""
          className="bg-ui-accent h-full w-full origin-left transition-transform duration-250 ease-linear motion-reduce:transition-none"
          style={{ transform: 'scaleX(0)' }}
        />
      </div>
    </div>
  )
}
