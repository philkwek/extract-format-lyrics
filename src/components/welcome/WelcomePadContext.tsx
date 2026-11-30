import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { flushSync } from 'react-dom'
import { usePadPlayback } from '../../lib/usePadPlayback'

export type PadSource = 'hero' | 'step'

export interface WelcomePad {
  isPlayingFor(source: PadSource): boolean
  isLoadingFor(source: PadSource): boolean
  toggle(source: PadSource, key: string | null): void
  setKey(source: PadSource, key: string | null): void
}

const WelcomePadContext = createContext<WelcomePad | null>(null)

interface PadTarget {
  source: PadSource
  keys: Record<PadSource, string | null>
}

export function WelcomePadProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<PadTarget>({
    source: 'hero',
    keys: { hero: null, step: null },
  })
  const effectiveKey = target.keys[target.source]
  const { padState, togglePad } = usePadPlayback(effectiveKey)

  // The hook's togglePad closes over the key from the previous render, so after a
  // synchronous state update we always call the version from the latest render.
  const togglePadRef = useRef(togglePad)
  useLayoutEffect(() => {
    togglePadRef.current = togglePad
  })

  const setKey = useCallback((source: PadSource, key: string | null) => {
    setTarget((prev) =>
      prev.keys[source] === key ? prev : { ...prev, keys: { ...prev.keys, [source]: key } },
    )
  }, [])

  const toggle = (source: PadSource, key: string | null) => {
    if (padState.isPlaying && target.source === source) {
      togglePadRef.current()
      return
    }

    flushSync(() => {
      setTarget((prev) =>
        prev.source === source && prev.keys[source] === key
          ? prev
          : { source, keys: { ...prev.keys, [source]: key } },
      )
    })

    // When the other source was playing, the hook's key-change effect crossfades.
    if (!padState.isPlaying) {
      togglePadRef.current()
    }
  }

  const value: WelcomePad = {
    isPlayingFor: (source) => padState.isPlaying && target.source === source,
    isLoadingFor: (source) => padState.isLoading && target.source === source,
    toggle,
    setKey,
  }

  return <WelcomePadContext.Provider value={value}>{children}</WelcomePadContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useWelcomePad(): WelcomePad {
  const pad = useContext(WelcomePadContext)
  if (!pad) throw new Error('useWelcomePad must be used inside WelcomePadProvider')
  return pad
}
