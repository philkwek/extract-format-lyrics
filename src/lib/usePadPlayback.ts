import { useEffect, useState } from 'react'
import { ambientPadPlayer, type AmbientPadState } from './ambientPadPlayer'

export function usePadPlayback(effectivePadKey: string | null | undefined) {
  const [padState, setPadState] = useState<AmbientPadState>(() => ambientPadPlayer.getState())

  useEffect(() => {
    const unsubscribe = ambientPadPlayer.subscribe(setPadState)
    return () => {
      unsubscribe()
      ambientPadPlayer.stop()
    }
  }, [])

  useEffect(() => {
    if (padState.isPlaying && effectivePadKey) {
      void ambientPadPlayer.setKey(effectivePadKey).catch(() => {
        // Ignore audio transition errors
      })
    }
  }, [effectivePadKey, padState.isPlaying])

  const togglePad = () => {
    if (padState.isPlaying) {
      ambientPadPlayer.stop()
    } else if (effectivePadKey) {
      void ambientPadPlayer.play(effectivePadKey).catch(() => {
        // Ignore audio start errors
      })
    }
  }

  return { padState, togglePad }
}
